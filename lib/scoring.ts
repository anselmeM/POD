/**
 * Single source of truth for Proof-of-Demand scoring + verdicts.
 *
 * Previously the Overview and AI Analyst screens each invented their own
 * numbers (Overview: 88/64/45 fallbacks; AI Analyst: hardcoded 78/84 and
 * demo traffic when data was missing), so the same workspace could show
 * "STRONG PAYING DEMAND" and "PoD Score 0 — Weak Demand" simultaneously.
 *
 * Design: the score is sample-weighted, so a single $1 preorder on 2
 * visitors cannot produce a "strong" verdict — evidence volume matters as
 * much as rates. Zero data scores 0 and yields an explicit
 * "insufficient_data" verdict instead of a fabricated one.
 */

export interface PodScoreInputs {
  /** Total page visitors across experiments */
  traffic: number;
  /** Total conversions (cta + lead/preorder conversions) across experiments */
  conversions: number;
  /** Total high-intent actions across experiments */
  highIntentActions: number;
  /** Total captured leads */
  totalLeads: number;
  /** Leads with a paid preorder deposit */
  preorders: number;
}

export type PodVerdictStatus =
  | "strong"
  | "promising"
  | "needs_iteration"
  | "weak"
  | "insufficient_data";

export interface PodVerdict {
  status: PodVerdictStatus;
  label: string;
  description: string;
  color: "green" | "blue" | "amber" | "red";
}

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

/**
 * Composite PoD Score (0–100):
 *  - Sample size (35): traffic toward 250 visitors — no sample, no score.
 *  - Conversion rate (20): conversions/traffic, capped at 10%.
 *  - High-intent rate (20): highIntent/traffic, capped at 8%.
 *  - Paid conviction (15): preorders/totalLeads ratio.
 *  - Lead volume (10): totalLeads toward 30.
 */
export function computePodScore(inputs: PodScoreInputs): number {
  const traffic = Math.max(0, inputs.traffic || 0);
  const conversions = Math.max(0, inputs.conversions || 0);
  const highIntent = Math.max(0, inputs.highIntentActions || 0);
  const totalLeads = Math.max(0, inputs.totalLeads || 0);
  const preorders = Math.max(0, inputs.preorders || 0);

  if (traffic === 0 && totalLeads === 0) return 0;

  const sample = clamp01(traffic / 250) * 35;
  const convRate = traffic > 0 ? clamp01((conversions / traffic) * 100 / 10) * 20 : 0;
  const intentRate = traffic > 0 ? clamp01((highIntent / traffic) * 100 / 8) * 20 : 0;
  const paid = totalLeads > 0 ? clamp01(preorders / totalLeads) * 15 : 0;
  const leadVolume = clamp01(totalLeads / 30) * 10;

  return Math.round(sample + convRate + intentRate + paid + leadVolume);
}

/**
 * Evidence confidence from sample size alone (0–95%). Replaces the old
 * hardcoded "84% Bayesian Confidence" — this honestly reflects how much
 * traffic backs the score.
 */
export function sampleConfidence(traffic: number): number {
  const t = Math.max(0, traffic || 0);
  if (t === 0) return 0;
  return Math.min(95, Math.round((t / (t + 60)) * 100));
}

export function verdictFromScore(
  score: number,
  inputs: Pick<PodScoreInputs, "traffic" | "totalLeads">
): PodVerdict {
  if ((inputs.traffic || 0) === 0 && (inputs.totalLeads || 0) === 0) {
    return {
      status: "insufficient_data",
      label: "Insufficient Data",
      description: "No traffic or leads recorded yet — share your smoke page to start measuring demand.",
      color: "blue",
    };
  }
  if (score >= 80) {
    return {
      status: "strong",
      label: "Strong Demand",
      description: "Evidence supports moving toward development.",
      color: "green",
    };
  }
  if (score >= 60) {
    return {
      status: "promising",
      label: "Promising",
      description: "Signals are encouraging, but one or two major assumptions remain untested.",
      color: "blue",
    };
  }
  if (score >= 40) {
    return {
      status: "needs_iteration",
      label: "Needs Iteration",
      description: "Some demand exists, but the current positioning or audience needs refinement.",
      color: "amber",
    };
  }
  return {
    status: "weak",
    label: "Weak Demand",
    description: "Current evidence does not justify significant development investment.",
    color: "red",
  };
}
