import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/lib/prisma", () => ({
  prisma: {
    experiment: { findUnique: vi.fn(), update: vi.fn() },
  },
}));
vi.mock("@/lib/workspace", () => ({ getAuthenticatedWorkspace: vi.fn() }));

import { prisma } from "@/lib/prisma";
import { getAuthenticatedWorkspace } from "@/lib/workspace";
import { PATCH as patchExperiment } from "@/app/api/experiments/[id]/route";

const fn = (mock: unknown) => mock as ReturnType<typeof vi.fn>;
const params = { params: Promise.resolve({ id: "exp-1" }) };

function patchReq(body: unknown) {
  return new NextRequest("http://localhost:3000/api/experiments/exp-1", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("PATCH /api/experiments/[id] — evidence integrity & validation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    fn(getAuthenticatedWorkspace).mockResolvedValue({
      user: { id: "usr-1", email: "a@example.com" },
      workspace: { id: "ws-1", name: "WS", plan: "trial" },
      role: "member",
    });
    fn(prisma.experiment.findUnique).mockResolvedValue({
      id: "exp-1",
      project: { workspaceId: "ws-1" },
    });
    fn(prisma.experiment.update).mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
      id: "exp-1",
      name: "Exp",
      status: "draft",
      variants: [],
      ...data,
    }));
  });

  it("drops telemetry metrics (traffic, conversions, rates) from client updates", async () => {
    const res = await patchExperiment(
      patchReq({
        name: "Legit rename",
        traffic: 99999,
        conversions: 99999,
        conversionRate: 100,
        highIntentActions: 5,
        highIntentRate: 100,
        costPerAction: 0,
      }),
      params
    );
    expect(res.status).toBe(200);
    const data = fn(prisma.experiment.update).mock.calls[0][0].data;
    expect(data).toEqual({ name: "Legit rename" });
  });

  it("rejects requests that only try to overwrite metrics", async () => {
    const res = await patchExperiment(patchReq({ traffic: 99999, conversions: 99999 }), params);
    expect(res.status).toBe(400);
    expect(prisma.experiment.update).not.toHaveBeenCalled();
  });

  it("validates status, budget, channel and dates", async () => {
    expect((await patchExperiment(patchReq({ status: "hacked" }), params)).status).toBe(400);
    expect((await patchExperiment(patchReq({ budget: -5 }), params)).status).toBe(400);
    expect((await patchExperiment(patchReq({ channel: "linkedin" }), params)).status).toBe(400);
    expect((await patchExperiment(patchReq({ endDate: "not-a-date" }), params)).status).toBe(400);

    const ok = await patchExperiment(
      patchReq({ status: "running", budget: 500, channel: ["linkedin"], endDate: null }),
      params
    );
    expect(ok.status).toBe(200);
    expect(fn(prisma.experiment.update).mock.calls[0][0].data).toEqual({
      status: "running",
      budget: 500,
      channel: JSON.stringify(["linkedin"]),
      endDate: null,
    });
  });

  it("returns 400 (not 500) for malformed JSON", async () => {
    const req = new NextRequest("http://localhost:3000/api/experiments/exp-1", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: "{not-json",
    });
    expect((await patchExperiment(req, params)).status).toBe(400);
  });
});
