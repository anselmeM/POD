/**
 * Engagement deliverables checklist (FirstMileDev stage-gate).
 *
 * Five things must be true before an engagement counts as "done" (see
 * docs/engagement-conventions.md §4). Three are derived from evidence in the
 * database; two are manual confirmations stored on Project.
 *
 * Keep this the single source for the checklist so the portfolio UI, API and
 * any future weekly digest agree.
 */

export const FOLLOW_UP_OUTCOMES = ["", "mvp", "iterate", "kill"] as const;
export type FollowUpOutcome = (typeof FOLLOW_UP_OUTCOMES)[number];

export interface DeliverableInput {
  clientName: string;
  livePages: number;
  traffic: number;
  leads: number;
  reportSentAt: Date | null;
  followUpOutcome: string;
}

export interface DeliverableStatus {
  /** Client + concept identified (clientName set from intake or editor). */
  intake: boolean;
  /** At least one landing page is published and collecting signals. */
  pageLive: boolean;
  /** ≥1 lead OR ≥100 visitors — the minimum evidence bar in lib/scoring.ts. */
  evidence: boolean;
  /** Manual: client report link shared. */
  reportSent: boolean;
  /** Manual: follow-up decided (MVP proposal / iterate / kill). */
  followUpDecided: boolean;
  completed: number;
  total: number;
}

export function computeDeliverables(input: DeliverableInput): DeliverableStatus {
  const intake = input.clientName.trim().length > 0;
  const pageLive = input.livePages > 0;
  const evidence = input.leads > 0 || input.traffic >= 100;
  const reportSent = Boolean(input.reportSentAt);
  const followUpDecided = input.followUpOutcome.trim().length > 0;

  const flags = [intake, pageLive, evidence, reportSent, followUpDecided];
  return {
    intake,
    pageLive,
    evidence,
    reportSent,
    followUpDecided,
    completed: flags.filter(Boolean).length,
    total: flags.length,
  };
}
