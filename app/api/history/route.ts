import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedWorkspace } from "@/lib/workspace";
import { computePodScore, verdictFromScore } from "@/lib/scoring";

const VERDICT_STATUS_COLOR: Record<string, "green" | "blue" | "amber" | "red"> = {
  strong: "green",
  promising: "blue",
  needs_iteration: "amber",
  weak: "red",
  insufficient_data: "blue",
};

/** GET /api/history - validation history computed from real experiment aggregates (shared scoring). */
export async function GET(request?: NextRequest) {
  const ctx = await getAuthenticatedWorkspace(request);
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const projects = await prisma.project.findMany({
      where: { workspaceId: ctx.workspace.id },
      include: {
        experiments: {
          include: {
            variants: true,
            insights: { take: 1, orderBy: { confidence: "desc" } },
            _count: { select: { leads: true } },
          },
          orderBy: { createdAt: "desc" },
        },
      },
      orderBy: { updatedAt: "desc" },
    });

    const historyItems = projects.map((proj) => {
      const totalTraffic = proj.experiments.reduce((sum, e) => sum + e.traffic, 0);
      const totalConversions = proj.experiments.reduce((sum, e) => sum + e.conversions, 0);
      const totalHighIntent = proj.experiments.reduce((sum, e) => sum + e.highIntentActions, 0);
      const totalLeads = proj.experiments.reduce((sum, e) => sum + (e._count?.leads ?? 0), 0);

      const score = computePodScore({
        traffic: totalTraffic,
        conversions: totalConversions,
        highIntentActions: totalHighIntent,
        totalLeads,
      });
      const sharedVerdict = verdictFromScore(score, { traffic: totalTraffic, totalLeads });

      const topExp = proj.experiments.reduce(
        (best, curr) => (curr.conversionRate > (best?.conversionRate || 0) ? curr : best),
        proj.experiments[0]
      );
      const topInsight = proj.experiments.flatMap((e) => e.insights)[0];

      const monthYear = new Date(proj.updatedAt).toLocaleDateString("en-US", {
        month: "short",
        year: "numeric",
      });

      const description =
        totalTraffic > 0
          ? `Evaluated across ${totalTraffic.toLocaleString()} visitors with ${totalHighIntent} high-intent demand signals.${topExp ? ` Top performing test: "${topExp.name}".` : ""}`
          : `Validation sprint for ${proj.name}. No active experiment traffic recorded yet.`;

      return {
        id: `hist-${proj.id}`,
        date: monthYear,
        project: proj.name,
        verdict: sharedVerdict.label,
        score,
        experiments: proj.experiments.length,
        status: VERDICT_STATUS_COLOR[sharedVerdict.status] ?? "blue",
        description,
        topExperiment: topExp?.name || "Initial Test",
        keyInsight: topInsight?.content || "Gathering more visitor interactions to confirm hypothesis.",
      };
    });

    return NextResponse.json({ data: historyItems, total: historyItems.length });
  } catch (e) {
    console.error("Failed to fetch history:", e);
    return NextResponse.json({ data: [], total: 0 });
  }
}
