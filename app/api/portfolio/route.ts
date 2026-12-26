/**
 * GET /api/portfolio — stage-gate portfolio rows for the caller's workspace.
 *
 * One row per Project with aggregate traffic/leads and the shared
 * PoD score/verdict (lib/scoring.ts) so the portfolio always agrees with the
 * Overview and AI Analyst screens. Leads are only counted (no PII leaves this
 * endpoint).
 */
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedWorkspace } from "@/lib/workspace";
import { computePodScore, verdictFromScore } from "@/lib/scoring";
import { computeDeliverables, type DeliverableStatus } from "@/lib/engagement";

interface PortfolioRow {
  projectId: string;
  name: string;
  description: string;
  status: string;
  stage: string;
  clientName: string;
  clientEmail: string;
  contractRef: string;
  amountCents: number;
  paidAt: string | null;
  sprintStart: string | null;
  sprintEnd: string | null;
  adSpendCents: number;
  /** Ad spend / leads, in cents (null when there is no spend or no leads). */
  costPerLeadCents: number | null;
  /** Ad spend / visitors, in cents (null when there is no spend or traffic). */
  costPerVisitorCents: number | null;
  retentionDeleteAfter: string | null;
  reportSentAt: string | null;
  reportViewCount: number;
  reportLastViewedAt: string | null;
  followUpOutcome: string;
  deliverables: DeliverableStatus;
  experiments: number;
  traffic: number;
  conversions: number;
  leads: number;
  score: number;
  verdict: string;
  verdictStatus: string;
  latestExperimentId: string | null;
  lastActivity: string;
}

export async function GET(request: NextRequest) {
  const ctx = await getAuthenticatedWorkspace(request);
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const projects = await prisma.project.findMany({
      where: { workspaceId: ctx.workspace.id },
      orderBy: { updatedAt: "desc" },
      select: {
        id: true,
        name: true,
        description: true,
        status: true,
        stage: true,
        clientName: true,
        clientEmail: true,
        contractRef: true,
        amountCents: true,
        paidAt: true,
        sprintStart: true,
        sprintEnd: true,
        adSpendCents: true,
        retentionDeleteAfter: true,
        reportSentAt: true,
        reportViewCount: true,
        reportLastViewedAt: true,
        followUpOutcome: true,
        updatedAt: true,
        landingPages: { select: { status: true } },
        experiments: {
          select: {
            id: true,
            updatedAt: true,
            traffic: true,
            conversions: true,
            highIntentActions: true,
            _count: { select: { leads: true } },
          },
        },
      },
    });

    const rows: PortfolioRow[] = projects.map((p) => {
      const totals = p.experiments.reduce(
        (acc, e) => ({
          traffic: acc.traffic + e.traffic,
          conversions: acc.conversions + e.conversions,
          highIntent: acc.highIntent + e.highIntentActions,
          leads: acc.leads + e._count.leads,
        }),
        { traffic: 0, conversions: 0, highIntent: 0, leads: 0 }
      );

      const inputs = {
        traffic: totals.traffic,
        conversions: totals.conversions,
        highIntentActions: totals.highIntent,
        totalLeads: totals.leads,
      };
      const score = computePodScore(inputs);
      const verdict = verdictFromScore(score, { traffic: totals.traffic, totalLeads: totals.leads });

      const latest = [...p.experiments].sort(
        (a, b) => b.updatedAt.getTime() - a.updatedAt.getTime()
      )[0];
      const lastActivity =
        latest && latest.updatedAt > p.updatedAt ? latest.updatedAt : p.updatedAt;

      return {
        projectId: p.id,
        name: p.name,
        description: p.description,
        status: p.status,
        stage: p.stage,
        clientName: p.clientName,
        clientEmail: p.clientEmail,
        contractRef: p.contractRef,
        amountCents: p.amountCents,
        paidAt: p.paidAt ? p.paidAt.toISOString() : null,
        sprintStart: p.sprintStart ? p.sprintStart.toISOString() : null,
        sprintEnd: p.sprintEnd ? p.sprintEnd.toISOString() : null,
        adSpendCents: p.adSpendCents,
        costPerLeadCents:
          p.adSpendCents > 0 && totals.leads > 0
            ? Math.round(p.adSpendCents / totals.leads)
            : null,
        costPerVisitorCents:
          p.adSpendCents > 0 && totals.traffic > 0
            ? Math.round(p.adSpendCents / totals.traffic)
            : null,
        retentionDeleteAfter: p.retentionDeleteAfter ? p.retentionDeleteAfter.toISOString() : null,
        reportSentAt: p.reportSentAt ? p.reportSentAt.toISOString() : null,
        reportViewCount: p.reportViewCount,
        reportLastViewedAt: p.reportLastViewedAt ? p.reportLastViewedAt.toISOString() : null,
        followUpOutcome: p.followUpOutcome,
        deliverables: computeDeliverables({
          clientName: p.clientName,
          livePages: p.landingPages.filter((page) => page.status === "live").length,
          traffic: totals.traffic,
          leads: totals.leads,
          reportSentAt: p.reportSentAt,
          followUpOutcome: p.followUpOutcome,
        }),
        experiments: p.experiments.length,
        traffic: totals.traffic,
        conversions: totals.conversions,
        leads: totals.leads,
        score,
        verdict: verdict.label,
        verdictStatus: verdict.status,
        latestExperimentId: latest?.id ?? null,
        lastActivity: lastActivity.toISOString(),
      };
    });

    return NextResponse.json({ data: rows, total: rows.length });
  } catch (e) {
    console.error("Failed to build portfolio:", e);
    return NextResponse.json({ data: [], total: 0, error: "Failed to load portfolio" }, { status: 500 });
  }
}
