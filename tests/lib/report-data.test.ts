import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/lib/prisma", () => ({
  prisma: {
    project: { findUnique: vi.fn() },
  },
}));

import { prisma } from "@/lib/prisma";
import { buildClientReport } from "@/lib/report-data";

describe("lib/report-data — client-safe aggregates (no lead PII)", () => {
  beforeEach(() => vi.clearAllMocks());

  it("never selects lead identity fields and only loads the requested project", async () => {
    (prisma.project.findUnique as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({
      id: "proj-1",
      name: "Acme — Copilot",
      experiments: [],
    });
    await buildClientReport("proj-1");

    const arg = (prisma.project.findUnique as unknown as ReturnType<typeof vi.fn>).mock.calls[0][0];
    expect(arg.where).toEqual({ id: "proj-1" });
    const experimentSelect = arg.select.experiments.select;
    // Leads are only counted; no lead fields are selected at all.
    expect(experimentSelect.leads).toBeUndefined();
    expect(experimentSelect._count.select).toEqual({ variants: true, leads: true });
  });

  it("aggregates counts and a sample-weighted verdict", async () => {
    (prisma.project.findUnique as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({
      id: "proj-1",
      name: "Acme — Copilot",
      adSpendCents: 30000,
      experiments: [
        {
          id: "exp-1",
          name: "Sprint 1",
          status: "running",
          traffic: 400,
          conversions: 40,
          conversionRate: 10,
          highIntentActions: 30,
          _count: { variants: 2, leads: 2 },
        },
      ],
    });

    const report = await buildClientReport("proj-1");
    expect(report).not.toBeNull();
    expect(report!.totals.experiments).toBe(1);
    expect(report!.totals.traffic).toBe(400);
    expect(report!.totals.leads).toBe(2);
    expect(report!.totals.adSpend).toBe(300);
    expect(report!.totals.costPerLead).toBe(150);
    expect(report!.totals.costPerVisitor).toBe(0.75);
    expect(report!.totals.score).toBeGreaterThan(40);
    expect(report!.experiments[0].variantCount).toBe(2);
    expect(report!.totals.verdict).toBeTypeOf("string");
  });

  it("returns null for unknown projects", async () => {
    (prisma.project.findUnique as unknown as ReturnType<typeof vi.fn>).mockResolvedValue(null);
    expect(await buildClientReport("nope")).toBeNull();
  });

  it("rejects revoked links whose token version is stale", async () => {
    (prisma.project.findUnique as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({
      id: "proj-1",
      name: "Acme — Copilot",
      reportTokenVersion: 2,
      experiments: [],
    });
    expect(await buildClientReport("proj-1", 1)).toBeNull();
    expect(await buildClientReport("proj-1", 2)).not.toBeNull();
  });

  it("serialized output contains no email-like fields", async () => {
    (prisma.project.findUnique as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({
      id: "proj-1",
      name: "Acme — Copilot",
      experiments: [
        {
          id: "exp-1",
          name: "Sprint 1",
          status: "running",
          traffic: 100,
          conversions: 5,
          conversionRate: 5,
          highIntentActions: 3,
          _count: { variants: 0, leads: 1 },
        },
      ],
    });
    const json = JSON.stringify(await buildClientReport("proj-1"));
    expect(json).not.toMatch(/@|email|contactEmail/i);
  });
});
