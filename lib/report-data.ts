/**
 * Sanitized client-report data (Phase 4).
 *
 * Builds the aggregate view served at /r/<token>. Privacy contract:
 * - leads are read with `select: { isPreorder, depositAmount }` only —
 *   no emails, names, companies, or event blobs ever enter this module.
 * - only the requested project is loaded.
 * Tests (tests/lib/report-data.test.ts) assert the serialized output has no
 * PII-shaped fields and that unrelated projects are never touched.
 */
import { prisma } from "@/lib/prisma";
import { computePodScore, verdictFromScore, type PodScoreInputs } from "@/lib/scoring";

export interface ReportExperimentRow {
  id: string;
  name: string;
  status: string;
  traffic: number;
  conversions: number;
  conversionRate: number;
  highIntent: number;
  leads: number;
  preorders: number;
  depositTotal: number;
  score: number;
  verdict: string;
  variantCount: number;
}

export interface ClientReportData {
  projectName: string;
  generatedAt: string;
  totals: {
    experiments: number;
    traffic: number;
    conversions: number;
    conversionRate: number;
    leads: number;
    preorders: number;
    depositTotal: number;
    /** Project ad spend in dollars (0 when not recorded). */
    adSpend: number;
    /** Ad spend / leads in dollars; null when either is zero. */
    costPerLead: number | null;
    /** Ad spend / visitors in dollars; null when either is zero. */
    costPerVisitor: number | null;
    score: number;
    verdict: string;
    verdictDescription: string;
  };
  experiments: ReportExperimentRow[];
}

export async function buildClientReport(
  projectId: string,
  tokenVersion: number = 0
): Promise<ClientReportData | null> {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: {
      id: true,
      name: true,
      reportTokenVersion: true,
      adSpendCents: true,
      experiments: {
        select: {
          id: true,
          name: true,
          status: true,
          traffic: true,
          conversions: true,
          conversionRate: true,
          highIntentActions: true,
          _count: { select: { variants: true } },
          leads: { select: { isPreorder: true, depositAmount: true } },
        },
      },
    },
  });
  if (!project) return null;
  if ((project.reportTokenVersion ?? 0) !== tokenVersion) return null;

  const rows: ReportExperimentRow[] = project.experiments.map((e) => {
    const leads = e.leads.length;
    const preorders = e.leads.filter((l) => l.isPreorder).length;
    const depositTotal = e.leads.reduce((sum, l) => sum + (l.depositAmount || 0), 0) / 100;
    const inputs: PodScoreInputs = {
      traffic: e.traffic,
      conversions: e.conversions,
      highIntentActions: e.highIntentActions,
      totalLeads: leads,
      preorders,
    };
    const score = computePodScore(inputs);
    return {
      id: e.id,
      name: e.name,
      status: e.status,
      traffic: e.traffic,
      conversions: e.conversions,
      conversionRate: e.conversionRate,
      highIntent: e.highIntentActions,
      leads,
      preorders,
      depositTotal,
      score,
      verdict: verdictFromScore(score, { traffic: e.traffic, totalLeads: leads }).label,
      variantCount: e._count.variants,
    };
  });

  const totals = rows.reduce(
    (acc, r) => ({
      experiments: acc.experiments + 1,
      traffic: acc.traffic + r.traffic,
      conversions: acc.conversions + r.conversions,
      leads: acc.leads + r.leads,
      preorders: acc.preorders + r.preorders,
      depositTotal: acc.depositTotal + r.depositTotal,
    }),
    { experiments: 0, traffic: 0, conversions: 0, leads: 0, preorders: 0, depositTotal: 0 }
  );

  const overallInputs: PodScoreInputs = {
    traffic: totals.traffic,
    conversions: totals.conversions,
    highIntentActions: rows.reduce((s, r) => s + r.highIntent, 0),
    totalLeads: totals.leads,
    preorders: totals.preorders,
  };
  const score = computePodScore(overallInputs);
  const verdict = verdictFromScore(score, { traffic: totals.traffic, totalLeads: totals.leads });
  const adSpend = (project.adSpendCents || 0) / 100;

  return {
    projectName: project.name,
    generatedAt: new Date().toISOString(),
    totals: {
      ...totals,
      conversionRate:
        totals.traffic > 0 ? Number(((totals.conversions / totals.traffic) * 100).toFixed(1)) : 0,
      adSpend,
      costPerLead:
        adSpend > 0 && totals.leads > 0 ? Number((adSpend / totals.leads).toFixed(2)) : null,
      costPerVisitor:
        adSpend > 0 && totals.traffic > 0 ? Number((adSpend / totals.traffic).toFixed(2)) : null,
      score,
      verdict: verdict.label,
      verdictDescription: verdict.description,
    },
    experiments: rows,
  };
}
