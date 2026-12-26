import { describe, it, expect } from "vitest";
import { buildLeadsCsv, LEAD_CSV_HEADERS } from "@/lib/leads-csv";
import type { Lead } from "@/lib/types";

const lead: Lead = {
  id: "lead-001",
  experimentId: "exp-001",
  variantId: "var-001",
  name: 'Sarah "CEO" Chen',
  email: "sarah@fintech.io",
  company: "Fintech, Inc.",
  role: "VP Operations",
  source: "linkedin",
  intentScore: 94,
  pricingInteraction: true,
  status: "qualified",
  events: ["page_view"],
  createdAt: "2026-01-10T12:00:00.000Z",
};

describe("buildLeadsCsv", () => {
  it("formats CSV rows with escaped quotes and commas", () => {
    const csv = buildLeadsCsv([lead]);
    const lines = csv.split("\n");
    expect(lines[0]).toBe(LEAD_CSV_HEADERS.join(","));
    expect(lines[1]).toBe(
      '"lead-001","Sarah ""CEO"" Chen","sarah@fintech.io","Fintech, Inc.","VP Operations","linkedin",94,Yes,"qualified","2026-01-10T12:00:00.000Z"'
    );
  });

  it("handles empty/missing values without breaking the row shape", () => {
    const csv = buildLeadsCsv([
      { ...lead, id: "", name: "", company: "", pricingInteraction: false, status: "new", createdAt: "not-a-date" },
    ]);
    const cells = csv.split("\n")[1].split(",");
    expect(cells).toHaveLength(LEAD_CSV_HEADERS.length);
    expect(csv).toContain(",No,");
    expect(csv.endsWith('""')).toBe(true);
  });
});
