import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedWorkspace } from "@/lib/workspace";
import { getClientIp, checkRateLimit, createRateLimitResponse } from "@/lib/rate-limit";
import { isSafeWebhookUrlResolved } from "@/lib/webhooks";

export async function POST(request: NextRequest) {
  // Public intake (visitor micro-survey) — rate-limit per IP like /api/track.
  const clientIp = getClientIp(request);
  const rateLimitResult = await checkRateLimit(`survey:${clientIp}`, {
    limit: 30,
    windowMs: 60000,
  });
  if (!rateLimitResult.success) {
    return createRateLimitResponse(rateLimitResult);
  }

  try {
    const body = await request.json().catch(() => ({}));
    const {
      slug,
      visitorId = "vis-" + Math.random().toString(36).slice(2, 9),
      problem = "",
      willingPrice = "",
      customNotes = "",
      email = "",
      name = "",
    } = body;

    if (!slug) {
      return NextResponse.json({ error: "Slug is required" }, { status: 400 });
    }

    const page = await prisma.landingPage.findUnique({
      where: { slug },
      include: {
        experiment: true,
        project: { select: { workspaceId: true } },
      },
    });

    if (!page) {
      return NextResponse.json({ error: "Landing page not found" }, { status: 404 });
    }

    // Fail closed: never attribute a public response to an unrelated experiment.
    if (!page.experimentId) {
      return NextResponse.json(
        { error: "This page is not linked to an experiment" },
        { status: 400 }
      );
    }
    const expId = page.experimentId;
    // projectId is NOT NULL on LandingPage, so the workspace is always known
    // in production (the fallback only covers mocked unit tests).
    const pageWorkspaceId: string | null = (page as any).project?.workspaceId ?? null;
    const eventId = "evt-survey-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6);

    // Resolve variant attribution honestly: explicit client variant, else
    // the page's linked variant — validated against this experiment. Never
    // store the landing-page id in the variantId field.
    let resolvedVariantId = "";
    const requestedVariantId = String(body.variantId || (page as any).variantId || "");
    if (requestedVariantId) {
      const v = await prisma.variant.findFirst({
        where: { id: requestedVariantId, experimentId: expId },
        select: { id: true },
      });
      if (v) resolvedVariantId = v.id;
    }

    const surveyData = {
      slug,
      problem,
      willingPrice,
      customNotes,
      email,
      name,
      pageHeadline: page.headline,
      pagePositioning: page.positioning,
    };

    // 1. Record SignalEvent
    const signalEvent = await prisma.signalEvent.create({
      data: {
        id: eventId,
        experimentId: expId,
        visitorId,
        eventType: "survey_response",
        variantId: resolvedVariantId,
        metadata: JSON.stringify(surveyData),
      },
    });

    // 2. If an email is provided, update or create lead with survey insight
    if (email) {
      const existingLead = await prisma.lead.findFirst({
        where: { email, experimentId: expId },
      });

      if (existingLead) {
        let eventsArr: Array<Record<string, unknown>> = [];
        try {
          eventsArr = JSON.parse(existingLead.events || "[]");
        } catch {
          eventsArr = [];
        }
        eventsArr.push({
          type: "survey_response",
          timestamp: new Date().toISOString(),
          data: { problem, willingPrice, customNotes },
        });

        await prisma.lead.update({
          where: { id: existingLead.id },
          data: {
            pricingInteraction: true,
            intentScore: Math.min(100, existingLead.intentScore + 5),
            events: JSON.stringify(eventsArr),
          },
        });
      }
    }

    // 3. Notify the workspace only for responses that include an email —
    // every anonymous response creating a notification floods the bell.
    if (email) {
      await prisma.notification.create({
        data: {
          ...(pageWorkspaceId ? { workspaceId: pageWorkspaceId } : {}),
          title: "📋 New Micro-Survey Insight Captured",
          message: `Prospect feedback on "${page.name}": "${problem || 'Friction response'}" (WTP: ${willingPrice || 'N/A'})`,
          type: "signal",
        },
      });
    }

    // 4. Outbound Webhook dispatch scoped to the page owner's workspace so
    // respondent PII is never fanned out to other tenants' endpoints.
    try {
      const storedWebhooks = await prisma.webhook.findMany({
        where: { active: true, ...(pageWorkspaceId ? { workspaceId: pageWorkspaceId } : {}) },
      });
      const resolvedWebhooks = await Promise.all(
        storedWebhooks.map(async (wh) => ((await isSafeWebhookUrlResolved(wh.url)) ? wh : null))
      );
      const webhooks = resolvedWebhooks.filter(
        (wh): wh is (typeof storedWebhooks)[number] => wh !== null
      );
      if (webhooks.length > 0) {
        const webhookPayload = {
          event: "survey.completed",
          timestamp: new Date().toISOString(),
          data: {
            id: eventId,
            experimentId: expId,
            landingPage: { id: page.id, slug: page.slug, name: page.name },
            ...surveyData,
          },
        };

        await Promise.allSettled(
          webhooks.map((wh) =>
            fetch(wh.url, {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                "X-PoD-Event": "survey.completed",
                ...(wh.secret ? { "X-PoD-Signature": wh.secret } : {}),
              },
              body: JSON.stringify(webhookPayload),
              // SSRF guard: never follow redirects; bounded timeout.
              redirect: "manual",
              signal: AbortSignal.timeout(5000),
            }).catch(() => {})
          )
        );
      }
    } catch (whErr) {
      console.warn("Webhook dispatch error for survey:", whErr);
    }

    return NextResponse.json({
      success: true,
      data: {
        id: signalEvent.id,
        surveyData,
      },
    });
  } catch (error) {
    console.error("Error submitting micro-survey:", error);
    return NextResponse.json({ error: "Failed to record survey response" }, { status: 500 });
  }
}

export async function GET(request: NextRequest) {
  try {
    const ctx = await getAuthenticatedWorkspace(request);
    if (!ctx) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const { searchParams } = new URL(request.url);
    const experimentId = searchParams.get("experimentId");

    const where: Record<string, unknown> = {
      eventType: "survey_response",
      experiment: {
        project: {
          workspaceId: ctx.workspace.id,
        },
      },
    };

    if (experimentId) {
      // Verify the requested experiment belongs to the caller — an
      // experimentId must narrow the scope, never widen it.
      const owned = await prisma.experiment.findFirst({
        where: { id: experimentId, project: { workspaceId: ctx.workspace.id } },
        select: { id: true },
      });
      if (!owned) {
        return NextResponse.json(
          { error: "Experiment not found in your workspace" },
          { status: 403 }
        );
      }
      where.experimentId = experimentId;
    }

    const events = await prisma.signalEvent.findMany({
      where,
      orderBy: { timestamp: "desc" },
      take: 200,
    });

    // Parse metadata
    const parsed = events.map((e) => {
      let meta: Record<string, unknown> = {};
      try {
        meta = typeof e.metadata === "string" ? JSON.parse(e.metadata) : (e.metadata as Record<string, unknown>) || {};
      } catch {
        meta = {};
      }
      return {
        id: e.id,
        timestamp: e.timestamp,
        experimentId: e.experimentId,
        variantId: e.variantId,
        problem: String(meta.problem || "Unspecified"),
        willingPrice: String(meta.willingPrice || "Unspecified"),
        customNotes: String(meta.customNotes || ""),
        email: String(meta.email || ""),
        name: String(meta.name || ""),
      };
    });

    // Aggregate Problem Distribution (only observed responses)
    const problemCounts: Record<string, number> = {};
    const priceCounts: Record<string, number> = {};
    let numericPriceSum = 0;
    let numericPriceCount = 0;

    for (const item of parsed) {
      if (item.problem && item.problem !== "Unspecified") {
        problemCounts[item.problem] = (problemCounts[item.problem] || 0) + 1;
      }

      if (item.willingPrice && item.willingPrice !== "Unspecified") {
        const wp = item.willingPrice.trim();
        if (wp) priceCounts[wp] = (priceCounts[wp] || 0) + 1;

        const match = wp.match(/\d[\d,]*/);
        if (match) {
          const val = parseInt(match[0].replace(/,/g, ""), 10);
          if (val > 0 && val < 100000) {
            numericPriceSum += val;
            numericPriceCount++;
          }
        }
      }
    }

    const problemDistribution = Object.entries(problemCounts).map(([label, count]) => ({
      label,
      count,
      percentage: parsed.length > 0 ? Math.round((count / parsed.length) * 100) : 0,
    })).sort((a, b) => b.count - a.count);

    const numericValue = (tier: string): number => {
      const match = tier.match(/\d[\d,]*/);
      return match ? parseInt(match[0].replace(/,/g, ""), 10) : Number.POSITIVE_INFINITY;
    };

    const priceElasticity = Object.entries(priceCounts)
      .filter(([, count]) => count > 0)
      .map(([tier, count]) => ({
        tier,
        count,
        percentage: parsed.length > 0 ? Math.round((count / parsed.length) * 100) : 0,
      }))
      .sort((a, b) => numericValue(a.tier) - numericValue(b.tier) || a.tier.localeCompare(b.tier));

    // Honest empty state: no numeric price answers means no average (never a default price).
    const avgAcceptablePrice =
      numericPriceCount > 0 ? Math.round(numericPriceSum / numericPriceCount) : null;

    return NextResponse.json({
      success: true,
      data: {
        totalResponses: parsed.length,
        avgAcceptablePrice,
        problemDistribution,
        priceElasticity,
        recentResponses: parsed.slice(0, 15),
      },
    });
  } catch (error) {
    console.error("Error fetching survey analytics:", error);
    return NextResponse.json({ error: "Failed to fetch survey analytics" }, { status: 500 });
  }
}
