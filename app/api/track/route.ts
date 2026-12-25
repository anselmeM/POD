/**
 * ============================================================================
 * PUBLIC TELEMETRY & CONVERSION INTAKE ENGINE (BEACON API)
 * ============================================================================
 *
 * Route: POST /api/track
 *
 * This is the high-throughput, unauthenticated public telemetry intake endpoint
 * for Proof of Demand. It receives client-side tracking beacons emitted by
 * public smoke test landing pages (`/p/[slug]`).
 *
 * Lifecycle & Core Responsibilities:
 * -----------------------------------
 * 1. Distributed Rate Limiting:
 *    Guards against denial-of-service and synthetic traffic inflation via sliding-window
 *    IP rate limits (60 req/min per IP).
 *
 * 2. Attribution & Ad Tracking Enrichment:
 *    Extracts first-party UTM parameters (`utm_source`, `utm_medium`, `utm_campaign`)
 *    and platform click IDs (`gclid` for Google, `fbclid` for Meta, `li_fat_id` for LinkedIn)
 *    to preserve multi-touch marketing attribution without third-party cookies.
 *
 * 3. Behavioral Telemetry Routing (counters are updated with atomic increments):
 *    - `page_view`: Increments visitor counts on landing page & experiment, updates live CVR %.
 *    - `cta_click`: Records click intent + high-intent metrics; does NOT increment
 *      conversions (conversions are counted once, on lead capture).
 *    - `pricing_toggle` / `pricing_view`: Captures price elasticity interactions.
 *    - `scroll_...`: Records scroll depth milestones (25%, 50%, 75%, 100%).
 *
 * 4. High-Intent Lead Capture & Stripe Pre-Order Reservations:
 *    When a visitor submits their email or completes a refundable founding deposit hold:
 *    - Creates an enriched `Lead` record with intent scoring (98 for paid pre-orders, 90 for waitlist).
 *    - Dispatches a real-time in-app `Notification` to the founder's dashboard.
 *    - Asynchronously fans out outbound webhooks to active customer endpoints (Zapier, Slack, Make).
 *
 * Security Considerations:
 * ------------------------
 * - This endpoint is intentionally accessible without user authentication so external
 *   landing page visitors can record legitimate conversion telemetry.
 * - Multi-tenant isolation is guaranteed by resolving the `LandingPage` record by its unique `slug`
 *   and scoping all resulting events/leads strictly to that page's parent `workspaceId` / `experimentId`.
 */

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { serializeSignalEvent, serializeLead } from "@/lib/serialize";
import { getClientIp, checkRateLimit, createRateLimitResponse } from "@/lib/rate-limit";
import { dispatchAdWebhooks } from "@/lib/webhooks";

/**
 * Handles incoming tracking beacons from public landing pages.
 *
 * @param {NextRequest} request Incoming HTTP POST request containing tracking payload
 * @returns {Promise<NextResponse>} JSON response with updated counters and serialized records
 */
export async function POST(request: NextRequest) {
  // Step 1: Enforce IP rate limiting to prevent metric poisoning and brute force
  const clientIp = getClientIp(request);
  const rateLimitResult = await checkRateLimit(`track:${clientIp}`, {
    limit: 60,
    windowMs: 60000,
  });

  if (!rateLimitResult.success) {
    return createRateLimitResponse(rateLimitResult);
  }

  try {
    const body = await request.json().catch(() => ({}));
    const {
      slug,
      eventType = "page_view",
      visitorId = "vis-" + Math.random().toString(36).slice(2, 9),
      metadata = {},
      leadData,
      variantId: bodyVariantId,
    } = body;

    // Step 2: Extract and normalize attribution parameters (UTM & ad network click IDs)
    const utmSource = metadata?.utm_source || body.utm_source || "";
    const utmMedium = metadata?.utm_medium || body.utm_medium || "";
    const utmCampaign = metadata?.utm_campaign || body.utm_campaign || "";
    const gclid = metadata?.gclid || body.gclid || "";
    const fbclid = metadata?.fbclid || body.fbclid || "";
    const liFatId = metadata?.li_fat_id || body.li_fat_id || "";

    const enrichedMetadata = {
      slug,
      ...metadata,
      ...(utmSource ? { utm_source: utmSource } : {}),
      ...(utmMedium ? { utm_medium: utmMedium } : {}),
      ...(utmCampaign ? { utm_campaign: utmCampaign } : {}),
      ...(gclid ? { gclid } : {}),
      ...(fbclid ? { fbclid } : {}),
      ...(liFatId ? { li_fat_id: liFatId } : {}),
    };

    // Step 3: Verify target landing page exists
    if (!slug) {
      return NextResponse.json({ error: "Slug is required" }, { status: 400 });
    }

    const page = await prisma.landingPage.findUnique({
      where: { slug },
      include: {
        experiment: true,
        project: {
          select: {
            id: true,
            workspaceId: true,
          },
        },
      },
    });

    if (!page) {
      return NextResponse.json({ error: "Landing page not found" }, { status: 404 });
    }

    // Resolve variant attribution: explicit client/body variant wins, then
    // the page's linked variant. Only count it when it truly belongs to this
    // page's experiment — otherwise events stay unattributed ("") instead of
    // being polluted with the landing-page id in the variantId field.
    const requestedVariantId = String(
      bodyVariantId || metadata?.variantId || (page as { variantId?: string | null }).variantId || ""
    );
    let resolvedVariant: { id: string } | null = null;
    if (requestedVariantId && page.experimentId) {
      resolvedVariant = await prisma.variant.findFirst({
        where: { id: requestedVariantId, experimentId: page.experimentId },
        select: { id: true },
      });
    }
    const resolvedVariantId = resolvedVariant?.id ?? "";

    /** Percentage with 1 decimal; safe when the mock/row lacks counters. */
    const toRate = (numerator: number | undefined, denominator: number | undefined): number =>
      denominator && denominator > 0 && typeof numerator === "number"
        ? Number(((numerator / denominator) * 100).toFixed(1))
        : 0;

    // Bump the attributed Variant's counters atomically (read-modify-write
    // loses increments under concurrent visitors), then refresh its rate.
    const bumpVariant = async (patch: { visitors?: number; conversions?: number; highIntent?: number }) => {
      if (!resolvedVariant) return;
      const data: Record<string, { increment: number }> = {};
      if (patch.visitors) data.visitors = { increment: patch.visitors };
      if (patch.conversions) data.conversions = { increment: patch.conversions };
      if (patch.highIntent) data.highIntent = { increment: patch.highIntent };
      if (Object.keys(data).length === 0) return;

      const updated = await prisma.variant.update({
        where: { id: resolvedVariant.id },
        data,
        select: { visitors: true, conversions: true },
      });
      const conversionRate = toRate(updated?.conversions ?? 0, updated?.visitors ?? 0);
      await prisma.variant.update({
        where: { id: resolvedVariant.id },
        data: { conversionRate },
      });
    };

    let updatedVisitors = page.visitors;
    let updatedConversions = page.conversions;
    let createdLead = null;
    let createdEvent = null;

    // =========================================================================
    // BRANCH A: PAGE VIEW TELEMETRY
    // =========================================================================
    if (eventType === "page_view") {
      const updatedPage = await prisma.landingPage.update({
        where: { id: page.id },
        data: { visitors: { increment: 1 } },
        select: { visitors: true, conversions: true },
      });
      updatedVisitors = updatedPage?.visitors ?? page.visitors + 1;
      const pageConversions = updatedPage?.conversions ?? page.conversions;
      await prisma.landingPage.update({
        where: { id: page.id },
        data: { conversionRate: toRate(pageConversions, updatedVisitors) },
      });

      // Synchronize experiment-level traffic rollup
      if (page.experimentId) {
        const exp = page.experiment;
        if (exp) {
          const updatedExp = await prisma.experiment.update({
            where: { id: exp.id },
            data: { traffic: { increment: 1 } },
            select: { traffic: true, conversions: true },
          });
          const expTraffic = updatedExp?.traffic ?? exp.traffic + 1;
          const expConversions = updatedExp?.conversions ?? exp.conversions;
          await prisma.experiment.update({
            where: { id: exp.id },
            data: { conversionRate: toRate(expConversions, expTraffic) },
          });
        }

        await bumpVariant({ visitors: 1 });

        // Record granular signal event for time-series analytics
        createdEvent = await prisma.signalEvent.create({
          data: {
            id: "evt-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6),
            experimentId: page.experimentId,
            visitorId,
            eventType: "page_view",
            variantId: resolvedVariantId,
            metadata: JSON.stringify(enrichedMetadata),
          },
        });
      }
    }

    // =========================================================================
    // BRANCH B: CTA FAKE-DOOR CLICK TELEMETRY
    // =========================================================================
    // CTA clicks are an intent signal only: `conversions` is owned solely by
    // lead capture (Branch E) so one visitor clicking + submitting isn't
    // counted twice and conversion rates stay <= 100%.
    if (eventType === "cta_click") {
      if (page.experimentId) {
        const exp = page.experiment;
        if (exp) {
          const updatedExp = await prisma.experiment.update({
            where: { id: exp.id },
            data: { highIntentActions: { increment: 1 } },
            select: { traffic: true, conversions: true, highIntentActions: true },
          });
          const expTraffic = updatedExp?.traffic ?? exp.traffic;
          const expConversions = updatedExp?.conversions ?? exp.conversions;
          const expHighIntent = updatedExp?.highIntentActions ?? exp.highIntentActions + 1;
          await prisma.experiment.update({
            where: { id: exp.id },
            data: {
              conversionRate: toRate(expConversions, expTraffic),
              highIntentRate: toRate(expHighIntent, expTraffic),
            },
          });
        }

        await bumpVariant({ highIntent: 1 });

        createdEvent = await prisma.signalEvent.create({
          data: {
            id: "evt-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6),
            experimentId: page.experimentId,
            visitorId,
            eventType: "cta_click",
            variantId: resolvedVariantId,
            metadata: JSON.stringify(enrichedMetadata),
          },
        });
      }
    }

    // =========================================================================
    // BRANCH C: PRICING INTERACTION TELEMETRY
    // =========================================================================
    if (eventType.startsWith("pricing_")) {
      if (page.experimentId) {
        const exp = page.experiment;
        if (exp) {
          const updatedExp = await prisma.experiment.update({
            where: { id: exp.id },
            data: { highIntentActions: { increment: 1 } },
            select: { traffic: true, highIntentActions: true },
          });
          const expTraffic = updatedExp?.traffic ?? exp.traffic;
          const expHighIntent = updatedExp?.highIntentActions ?? exp.highIntentActions + 1;
          await prisma.experiment.update({
            where: { id: exp.id },
            data: { highIntentRate: toRate(expHighIntent, expTraffic) },
          });
        }

        await bumpVariant({ highIntent: 1 });

        createdEvent = await prisma.signalEvent.create({
          data: {
            id: "evt-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6),
            experimentId: page.experimentId,
            visitorId,
            eventType: "pricing_view",
            variantId: resolvedVariantId,
            metadata: JSON.stringify(enrichedMetadata),
          },
        });
      }
    }

    // =========================================================================
    // BRANCH D: SCROLL DEPTH TELEMETRY
    // =========================================================================
    if (eventType.startsWith("scroll_")) {
      if (page.experimentId) {
        createdEvent = await prisma.signalEvent.create({
          data: {
            id: "evt-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6),
            experimentId: page.experimentId,
            visitorId,
            eventType: "scroll",
            variantId: resolvedVariantId,
            metadata: JSON.stringify(enrichedMetadata),
          },
        });
      }
    }

    // =========================================================================
    // BRANCH E: LEAD SUBMISSION / STRIPE PRE-ORDER CARD HOLD
    // =========================================================================
    if (leadData && leadData.email) {
      // Fail closed BEFORE counting anything: a conversion must attribute to
      // the page's own experiment — never to an unrelated one.
      if (!page.experimentId) {
        return NextResponse.json(
          { error: "This page is not linked to an experiment" },
          { status: 400 }
        );
      }
      const expId = page.experimentId;

      const updatedPage = await prisma.landingPage.update({
        where: { id: page.id },
        data: { conversions: { increment: 1 } },
        select: { visitors: true, conversions: true },
      });
      updatedConversions = updatedPage?.conversions ?? page.conversions + 1;
      const pageVisitors = updatedPage?.visitors ?? page.visitors;
      await prisma.landingPage.update({
        where: { id: page.id },
        data: { conversionRate: toRate(updatedConversions, pageVisitors) },
      });

      const rawSource = leadData.source || utmSource;
      const effectiveSource = rawSource ? String(rawSource).trim() : "/p/" + slug;

      // Distinguish between regular waitlist lead vs verified Stripe card reservation
      const isPreorder = Boolean(
        leadData.isPreorder || eventType === "preorder_placed"
      );
      const depositAmount = isPreorder
        ? Number(leadData.depositAmount || page.depositAmount || 100)
        : 0;
      const stripeSessionId = leadData.stripeSessionId
        ? String(leadData.stripeSessionId)
        : null;

      // Weight intention: pre-orders receive near-perfect conviction score (98)
      const intentScore = isPreorder ? 98 : 90;

      const leadId =
        "lead-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6);

      createdLead = await prisma.lead.create({
        data: {
          id: leadId,
          experimentId: expId,
          // Resolved variant when attributed; legacy fallback attributes
          // unattributed leads to the landing page itself.
          variantId: resolvedVariantId || page.id,
          name:
            leadData.name || (isPreorder ? "Founding Backer" : "Anonymous Lead"),
          email: leadData.email,
          company: leadData.company || "",
          role: leadData.role || "",
          source: effectiveSource,
          intentScore,
          pricingInteraction: Boolean(leadData.pricingInteraction ?? true),
          isPreorder,
          depositAmount,
          stripeSessionId,
          status: "new",
          events: JSON.stringify([
            { type: "page_view", timestamp: new Date().toISOString() },
            { type: "cta_click", timestamp: new Date().toISOString() },
            {
              type: isPreorder ? "preorder_placed" : "lead_captured",
              timestamp: new Date().toISOString(),
              metadata: { ...enrichedMetadata, depositAmount, stripeSessionId },
            },
          ]),
        },
      });

      // Dispatch in-app notification to the dashboard notification drawer,
      // scoped to the page owner's workspace.
      await prisma.notification.create({
        data: {
          ...(page.project?.workspaceId ? { workspaceId: page.project.workspaceId } : {}),
          title: isPreorder
            ? "💳 Confirmed Pre-Order Reservation Captured!"
            : "🔥 New Validated Lead Captured",
          message: isPreorder
            ? `${leadData.name || leadData.email} reserved a founding slot ($${(
                depositAmount / 100
              ).toFixed(2)}) on "${page.name}" (${page.headline})`
            : `${leadData.name || leadData.email} validated demand on "${page.name}" (${page.headline})`,
          type: isPreorder ? "preorder" : "lead",
        },
      });

      // Asynchronously dispatch outbound conversion webhooks (Meta CAPI, Google Ads, LinkedIn Ads, Zapier, Make)
      try {
        const workspaceId = page.project?.workspaceId || null;
        const userAgent = request.headers.get("user-agent") || undefined;
        const origin = request.headers.get("origin") || request.nextUrl.origin || "https://pod.app";

        // Fans out formatted Meta CAPI, Google Ads, and LinkedIn conversion events to active webhooks
        dispatchAdWebhooks(workspaceId, {
          leadId,
          email: leadData.email,
          name: leadData.name,
          company: leadData.company || "",
          role: leadData.role || "",
          source: effectiveSource,
          intentScore,
          isPreorder,
          depositAmount,
          stripeSessionId,
          landingPageName: page.name,
          landingPageSlug: page.slug,
          landingPageUrl: `${origin}/p/${page.slug}`,
          experimentId: expId,
          utmSource,
          utmMedium,
          utmCampaign,
          utmContent: metadata?.utm_content,
          utmTerm: metadata?.utm_term,
          gclid,
          fbclid,
          liFatId,
          ipAddress: clientIp,
          userAgent,
          timestamp: Date.now(),
        }).catch((err) => {
          console.warn("Ad webhook dispatch error:", err);
        });
      } catch (whErr) {
        console.warn("Webhook dispatch error:", whErr);
      }

      // Update experiment conversions & high intent points atomically
      if (page.experimentId) {
        const exp = page.experiment;
        const highIntentDelta = isPreorder ? 3 : 2;
        if (exp) {
          const updatedExp = await prisma.experiment.update({
            where: { id: exp.id },
            data: {
              conversions: { increment: 1 },
              highIntentActions: { increment: highIntentDelta },
            },
            select: { traffic: true, conversions: true, highIntentActions: true },
          });
          const expTraffic = updatedExp?.traffic ?? exp.traffic;
          const expConversions = updatedExp?.conversions ?? exp.conversions + 1;
          const expHighIntent =
            updatedExp?.highIntentActions ?? exp.highIntentActions + highIntentDelta;
          await prisma.experiment.update({
            where: { id: exp.id },
            data: {
              conversionRate: toRate(expConversions, expTraffic),
              highIntentRate: toRate(expHighIntent, expTraffic),
            },
          });
        }

        await bumpVariant({ conversions: 1, highIntent: highIntentDelta });

        createdEvent = await prisma.signalEvent.create({
          data: {
            id: "evt-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6),
            experimentId: expId,
            visitorId,
            eventType: isPreorder ? "preorder_placed" : "checkout_initiate",
            variantId: resolvedVariantId,
            metadata: JSON.stringify({
              email: leadData.email,
              name: leadData.name,
              slug,
              isPreorder,
              depositAmount,
            }),
          },
        });
      }
    }

    return NextResponse.json(
      {
        success: true,
        data: {
          visitors: updatedVisitors,
          conversions: updatedConversions,
          lead: createdLead ? serializeLead(createdLead) : null,
          event: createdEvent ? serializeSignalEvent(createdEvent) : null,
        },
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("Error in tracking beacon:", error);
    return NextResponse.json({ error: "Failed to record event" }, { status: 500 });
  }
}
