import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedWorkspace } from "@/lib/workspace";
import { checkRateLimit, createRateLimitResponse } from "@/lib/rate-limit";
import { generateDynamicDemandAnalysis } from "@/lib/ai-fallback";

export const runtime = "nodejs";

function buildContext(
  experiments: Array<{
    name: string;
    status: string;
    traffic: number;
    conversions: number;
    conversionRate: number;
    highIntentActions: number;
    variants: Array<{
      name: string;
      conversionRate: number;
      visitors: number;
      conversions: number;
      highIntent: number;
    }>;
  }>,
  insights: Array<{ title: string; content: string }>
) {
  if (experiments.length === 0) {
    return "No active experiments or visitor signal data recorded yet in this workspace.";
  }

  const expLines = experiments
    .map((e) => {
      const vars = e.variants || [];
      const sorted = vars.slice().sort((a, b) => b.conversionRate - a.conversionRate);
      const top = sorted[0];
      const variantDetails = vars
        .map((v) => `    * Variant "${v.name}": ${v.visitors} visitors, ${v.conversions} conv (${v.conversionRate}%), ${v.highIntent} high-intent signals`)
        .join("\n");

      return `- Experiment "${e.name}" [Status: ${e.status}]:
  * Aggregate: ${e.traffic} total visitors, ${e.conversions} conversions (${e.conversionRate}%), ${e.highIntentActions} high-intent signals.
${variantDetails}`;
    })
    .join("\n\n");

  const insightLines =
    insights.length > 0
      ? "\nRecent System Observations:\n" +
        insights.slice(0, 5).map((i) => `• ${i.title}: ${i.content}`).join("\n")
      : "";

  return expLines + insightLines;
}

export async function POST(req: NextRequest) {
  const ctx = await getAuthenticatedWorkspace(req);
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rateLimitResult = await checkRateLimit(`ai:${ctx.workspace.id}`, {
    limit: 20,
    windowMs: 60000,
  });

  if (!rateLimitResult.success) {
    return createRateLimitResponse(rateLimitResult);
  }

  try {
    const body = await req.json().catch(() => ({}));
    const messages: { role: string; content: string }[] = body.messages || [];
    const lastUser =
      [...messages].reverse().find((m) => m.role === "user")?.content ||
      body.prompt ||
      "Analyze my experiments and validation signals";
    const experimentId: string | undefined = body.experimentId;

    const where: Record<string, unknown> = {
      project: { workspaceId: ctx.workspace.id },
    };
    if (experimentId) where.id = experimentId;

    const experiments = await prisma.experiment.findMany({
      where,
      include: { variants: true },
      take: 10,
      orderBy: { updatedAt: "desc" },
    });

    const insights = await prisma.aIInsight.findMany({
      where: { experiment: { project: { workspaceId: ctx.workspace.id } } },
      orderBy: { createdAt: "desc" },
      take: 5,
    });

    const context = buildContext(experiments as any, insights as any);

    // Check for OpenAI / Compatible LLM Key
    const apiKey = process.env.OPENAI_API_KEY;
    if (apiKey) {
      const baseUrl = (process.env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, "");
      const systemPrompt = `You are FirstMileDev's demand-validation analyst supporting an internal agency team. Help interpret first-party smoke-test evidence for client concepts: experiment aggregates, variant performance, and recorded insights.

Use this real workspace data:
${context}

Guidelines:
- Cite specific numbers and percentages from the context only.
- Never invent metrics, benchmarks, testimonials, discounts, guarantees, or sources. If evidence is missing or sparse, say so.
- Be objective, rigorous, and actionable for a client validation sprint.
- Suggest concrete follow-up tests (positioning or price-anchor variants) and what needs to be measured next.`;

      const payload = {
        // Model is pinned server-side — never let clients select an
        // arbitrary (potentially premium-priced) model at our expense.
        model: process.env.OPENAI_MODEL || "gpt-4o-mini",
        stream: true,
        messages: [{ role: "system", content: systemPrompt }, ...messages],
      };

      let upstream: Response | null = null;
      try {
        upstream = await fetch(`${baseUrl}/chat/completions`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(25000),
        });
      } catch (upstreamErr) {
        console.warn("Upstream AI Gateway request failed/timed out, falling back to statistical analyst:", upstreamErr);
      }

      if (upstream?.ok && upstream.body) {
        return new Response(upstream.body, {
          headers: {
            "Content-Type": "text/event-stream",
            "Cache-Control": "no-cache",
            Connection: "keep-alive",
            "X-PoD-AI-Source": "llm",
          },
        });
      } else if (upstream) {
        console.warn(`Upstream AI Gateway returned status ${upstream.status}, falling back to statistical analyst.`);
      }
    }

    // Dynamic statistical response stream
    const reply = generateDynamicDemandAnalysis(lastUser, context, experiments.length);
    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        for (const chunk of reply.split(/(?<=\n)/)) {
          controller.enqueue(
            encoder.encode(
              `data: ${JSON.stringify({ choices: [{ delta: { content: chunk } }] })}\n\n`
            )
          );
          await new Promise((r) => setTimeout(r, 16));
        }
        controller.enqueue(encoder.encode(`data: [DONE]\n\n`));
        controller.close();
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
        "X-PoD-AI-Source": "heuristic",
      },
    });
  } catch (e: any) {
    console.error("AI route failed:", e);
    return NextResponse.json({ error: "AI request failed" }, { status: 500 });
  }
}
