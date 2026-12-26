import type { Lead } from "./types";

export const LEAD_CSV_HEADERS = [
  "ID",
  "Name",
  "Email",
  "Company",
  "Role",
  "Source",
  "Intent Score",
  "Pricing Interacted",
  "Status",
  "Created At",
];

function csvCell(value: string): string {
  return `"${value.replace(/"/g, '""')}"`;
}

/** Builds the lead export CSV, quoting all text fields and escaping quotes. */
export function buildLeadsCsv(leads: Lead[]): string {
  const rows = leads.map((l) => {
    const created = l.createdAt ? new Date(l.createdAt) : null;
    const createdAt =
      created && !Number.isNaN(created.getTime()) ? created.toISOString() : "";
    return [
      csvCell(l.id || ""),
      csvCell(l.name || ""),
      csvCell(l.email || ""),
      csvCell(l.company || ""),
      csvCell(l.role || ""),
      csvCell(l.source || ""),
      l.intentScore ?? 0,
      l.pricingInteraction ? "Yes" : "No",
      csvCell(l.status || "new"),
      csvCell(createdAt),
    ];
  });
  return [LEAD_CSV_HEADERS.join(","), ...rows.map((r) => r.join(","))].join("\n");
}
