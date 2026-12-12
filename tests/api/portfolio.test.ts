import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/lib/prisma", () => ({
  prisma: { project: { findMany: vi.fn() } },
}));
vi.mock("@/lib/workspace", () => ({
  getAuthenticatedWorkspace: vi.fn(),
}));

import { prisma } from "@/lib/prisma";
import { getAuthenticatedWorkspace } from "@/lib/workspace";
import { GET as portfolioGet } from "@/app/api/portfolio/route";

const req = () => new NextRequest("http://localhost:3000/api/portfolio", { method: "GET" });

function project(overrides: Record<string, unknown> = {}) {
  return {
    id: "proj-1",
    name: "Acme — Copilot",
    description: "Client: Acme Robotics\nContact: Jane <jane@acme.example>",
    status: "idea",
    stage: "sprint",
    clientName: "Acme Robotics",
    clientEmail: "jane@acme.example",
    contractRef: "PO-1",
    amountCents: 200000,
    paidAt: new Date("2026-12-01T10:00:00Z"),
    sprintStart: new Date("2026-12-02T10:00:00Z"),
    sprintEnd: null,
    adSpendCents: 25000,
    retentionDeleteAfter: null,
    reportSentAt: null,
    reportViewCount: 2,
    reportLastViewedAt: null,
    followUpOutcome: "",
    landingPages: [{ status: "live" }],
    updatedAt: new Date("2026-12-10T10:00:00Z"),
    experiments: [
      {
        id: "exp-1",
        updatedAt: new Date("2026-12-11T10:00:00Z"),
        traffic: 400,
        conversions: 40,
        highIntentActions: 30,
        leads: [
          { isPreorder: true, depositAmount: 1000 },
          { isPreorder: false, depositAmount: 0 },
        ],
      },
    ],
    ...overrides,
  };
}

describe("GET /api/portfolio — stage-gate rows", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (getAuthenticatedWorkspace as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({
      user: { id: "usr-1", email: "a@example.com" },
      workspace: { id: "ws-1", name: "WS", plan: "trial" },
      role: "owner",
    });
  });

  it("returns 401 when unauthenticated", async () => {
    (getAuthenticatedWorkspace as unknown as ReturnType<typeof vi.fn>).mockResolvedValue(null);
    const res = await portfolioGet(req());
    expect(res.status).toBe(401);
    expect(prisma.project.findMany).not.toHaveBeenCalled();
  });

  it("scopes to the caller's workspace and never selects lead PII", async () => {
    (prisma.project.findMany as unknown as ReturnType<typeof vi.fn>).mockResolvedValue([]);
    const res = await portfolioGet(req());
    expect(res.status).toBe(200);
    const arg = (prisma.project.findMany as unknown as ReturnType<typeof vi.fn>).mock.calls[0][0];
    expect(arg.where).toEqual({ workspaceId: "ws-1" });
    const leadSelect = arg.select.experiments.select.leads.select;
    expect(Object.keys(leadSelect).sort()).toEqual(["depositAmount", "isPreorder"]);
  });

  it("aggregates traffic/leads/preorders and derives verdict from shared scoring", async () => {
    (prisma.project.findMany as unknown as ReturnType<typeof vi.fn>).mockResolvedValue([project()]);
    const res = await portfolioGet(req());
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.total).toBe(1);
    const row = json.data[0];
    expect(row.traffic).toBe(400);
    expect(row.leads).toBe(2);
    expect(row.preorders).toBe(1);
    expect(row.depositTotal).toBe(10);
    expect(row.score).toBeGreaterThan(40);
    expect(row.latestExperimentId).toBe("exp-1");
    expect(row.lastActivity).toBe("2026-12-11T10:00:00.000Z");
    expect(["Strong Demand", "Promising", "Needs Iteration", "Weak Demand", "Insufficient Data"]).toContain(row.verdict);
    expect(row.stage).toBe("sprint");
    expect(row.clientName).toBe("Acme Robotics");
    expect(row.deliverables).toMatchObject({
      intake: true,
      pageLive: true,
      evidence: true,
      reportSent: false,
      followUpDecided: false,
      completed: 3,
      total: 5,
    });
    expect(row.costPerLeadCents).toBe(12500);
    expect(row.costPerVisitorCents).toBe(63);
  });

  it("counts report sent + follow-up as the two manual checklist items", async () => {
    (prisma.project.findMany as unknown as ReturnType<typeof vi.fn>).mockResolvedValue([
      project({ reportSentAt: new Date("2026-12-12T09:00:00Z"), followUpOutcome: "mvp" }),
    ]);
    const res = await portfolioGet(req());
    const json = await res.json();
    expect(json.data[0].deliverables.completed).toBe(5);
    expect(json.data[0].followUpOutcome).toBe("mvp");
  });

  it("marks projects with no data as insufficient_data", async () => {
    (prisma.project.findMany as unknown as ReturnType<typeof vi.fn>).mockResolvedValue([
      project({ experiments: [] }),
    ]);
    const res = await portfolioGet(req());
    const json = await res.json();
    expect(json.data[0].verdictStatus).toBe("insufficient_data");
    expect(json.data[0].score).toBe(0);
    expect(json.data[0].latestExperimentId).toBeNull();
  });
});
