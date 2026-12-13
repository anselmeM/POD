export interface DeliverableStatus {
  intake: boolean;
  pageLive: boolean;
  evidence: boolean;
  reportSent: boolean;
  followUpDecided: boolean;
  completed: number;
  total: number;
}

export interface PortfolioRow {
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
  costPerLeadCents: number | null;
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
  preorders: number;
  depositTotal: number;
  score: number;
  verdict: string;
  verdictStatus: "strong" | "promising" | "needs_iteration" | "weak" | "insufficient_data";
  latestExperimentId: string | null;
  lastActivity: string;
}

export const STAGES = [
  "intake",
  "proposal",
  "paid",
  "sprint",
  "report_due",
  "delivered",
  "archived",
] as const;

export type Stage = (typeof STAGES)[number];

export const stageLabels: Record<Stage, string> = {
  intake: "Intake",
  proposal: "Proposal",
  paid: "Paid",
  sprint: "Sprint live",
  report_due: "Report due",
  delivered: "Delivered",
  archived: "Archived",
};

export const verdictFilters = [
  { key: "all", label: "All" },
  { key: "strong", label: "GO" },
  { key: "promising", label: "Pivot" },
  { key: "needs_iteration", label: "Iterate" },
  { key: "weak", label: "Kill" },
  { key: "insufficient_data", label: "No data" },
] as const;

export function verdictBadgeVariant(
  status: PortfolioRow["verdictStatus"]
): "green" | "blue" | "amber" | "red" | "default" {
  switch (status) {
    case "strong":
      return "green";
    case "promising":
      return "blue";
    case "needs_iteration":
      return "amber";
    case "weak":
      return "red";
    default:
      return "default";
  }
}

export function stageBadgeVariant(stage: string): "green" | "blue" | "amber" | "default" {
  if (stage === "delivered") return "green";
  if (stage === "paid" || stage === "sprint") return "blue";
  if (stage === "report_due") return "amber";
  return "default";
}

export function clientFromRow(row: PortfolioRow): string {
  if (row.clientName) return row.clientName;
  const fromDescription = row.description.match(/Client:\s*([^\n\\]+)/);
  if (fromDescription) return fromDescription[1].trim();
  const dash = row.name.split(" — ");
  return dash.length > 1 ? dash[0] : "—";
}

export function conceptFromRow(row: PortfolioRow): string {
  const dash = row.name.split(" — ");
  return dash.length > 1 ? dash.slice(1).join(" — ") : row.name;
}

export function relativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const days = Math.floor(diff / 86400000);
  if (days > 0) return `${days}d ago`;
  const hours = Math.floor(diff / 3600000);
  if (hours > 0) return `${hours}h ago`;
  return "just now";
}

export function toDollars(cents: number): string {
  return (cents / 100).toLocaleString(undefined, { maximumFractionDigits: 0 });
}

export function dateInputValue(iso: string | null): string {
  if (!iso) return "";
  return new Date(iso).toISOString().slice(0, 10);
}

export interface EditorState {
  projectId: string;
  name: string;
  stage: Stage;
  clientName: string;
  clientEmail: string;
  contractRef: string;
  amount: string;
  paid: boolean;
  paidDate: string;
  sprintStart: string;
  sprintEnd: string;
  adSpend: string;
  leads: number;
  retention: string;
  reportSent: boolean;
  reportSentDate: string;
  reportViews: number;
  reportLastViewed: string | null;
  followUpOutcome: string;
  deliverables: DeliverableStatus;
}

export const followUpLabels: Record<string, string> = {
  "": "Not decided",
  mvp: "MVP proposal",
  iterate: "Iterate",
  kill: "Kill",
};

export const followUpBadgeVariant: Record<string, "green" | "amber" | "red" | "default"> = {
  mvp: "green",
  iterate: "amber",
  kill: "red",
};

/** Build the editor draft from a portfolio row (date inputs need yyyy-mm-dd). */
export function makeEditorState(row: PortfolioRow): EditorState {
  const today = new Date().toISOString().slice(0, 10);
  return {
    projectId: row.projectId,
    name: row.name,
    stage: (STAGES.includes(row.stage as Stage) ? row.stage : "intake") as Stage,
    clientName: row.clientName,
    clientEmail: row.clientEmail,
    contractRef: row.contractRef,
    amount: row.amountCents ? String(row.amountCents / 100) : "",
    paid: Boolean(row.paidAt),
    paidDate: dateInputValue(row.paidAt) || today,
    sprintStart: dateInputValue(row.sprintStart),
    sprintEnd: dateInputValue(row.sprintEnd),
    adSpend: row.adSpendCents ? String(row.adSpendCents / 100) : "",
    leads: row.leads,
    retention: dateInputValue(row.retentionDeleteAfter),
    reportSent: Boolean(row.reportSentAt),
    reportSentDate: dateInputValue(row.reportSentAt) || today,
    reportViews: row.reportViewCount,
    reportLastViewed: row.reportLastViewedAt,
    followUpOutcome: row.followUpOutcome || "",
    deliverables: row.deliverables,
  };
}
