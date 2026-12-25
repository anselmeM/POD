import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/lib/prisma", () => ({
  prisma: {
    landingPage: { findUnique: vi.fn(), update: vi.fn() },
    experiment: { update: vi.fn() },
    variant: { findFirst: vi.fn(), update: vi.fn() },
    lead: { create: vi.fn() },
    notification: { create: vi.fn() },
    signalEvent: { create: vi.fn() },
    webhook: { findMany: vi.fn() },
  },
}));

import { prisma } from "@/lib/prisma";
import { POST as trackPost } from "@/app/api/track/route";

const fn = (mock: unknown) => mock as ReturnType<typeof vi.fn>;

function updateData(mock: unknown): Record<string, unknown>[] {
  return fn(mock).mock.calls.map(
    (call: unknown[]) => (call[0] as { data: Record<string, unknown> }).data
  );
}

function trackReq(payload: Record<string, unknown>) {
  return new NextRequest("http://localhost:3000/api/track", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ slug: "acme", visitorId: "vis-1", ...payload }),
  });
}

function pageFixture(overrides: Record<string, unknown> = {}) {
  return {
    id: "lp-1",
    slug: "acme",
    name: "Acme",
    headline: "Acme",
    visitors: 99,
    conversions: 4,
    depositAmount: 100,
    experimentId: "exp-1",
    variantId: "var-1",
    project: { workspaceId: "ws-1" },
    experiment: { id: "exp-1", traffic: 99, conversions: 4, highIntentActions: 2 },
    ...overrides,
  };
}

describe("POST /api/track — conversion accounting & atomic counters", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    fn(prisma.landingPage.findUnique).mockResolvedValue(pageFixture());
    fn(prisma.landingPage.update).mockImplementation(async (args: { data: Record<string, unknown> }) => {
      if (args.data.conversions && typeof args.data.conversions === "object") {
        return { visitors: 100, conversions: 5 };
      }
      if (args.data.visitors && typeof args.data.visitors === "object") {
        return { visitors: 100, conversions: 4 };
      }
      return {};
    });
    fn(prisma.experiment.update).mockImplementation(async (args: { data: Record<string, unknown> }) => {
      if (args.data.conversions && typeof args.data.conversions === "object") {
        return { traffic: 100, conversions: 5, highIntentActions: 4 };
      }
      if (args.data.traffic && typeof args.data.traffic === "object") {
        return { traffic: 100, conversions: 4, highIntentActions: 2 };
      }
      if (args.data.highIntentActions && typeof args.data.highIntentActions === "object") {
        return { traffic: 100, conversions: 4, highIntentActions: 3 };
      }
      return {};
    });
    fn(prisma.variant.findFirst).mockResolvedValue({ id: "var-1" });
    fn(prisma.variant.update).mockImplementation(async (args: { data: Record<string, unknown> }) => {
      if (args.data.visitors && typeof args.data.visitors === "object") {
        return { visitors: 20, conversions: 2 };
      }
      if (args.data.conversions && typeof args.data.conversions === "object") {
        return { visitors: 20, conversions: 3 };
      }
      return {};
    });
    fn(prisma.lead.create).mockImplementation(async (args: { data: unknown }) => args.data);
    fn(prisma.notification.create).mockResolvedValue({ id: "notif-1" });
    fn(prisma.signalEvent.create).mockResolvedValue({ id: "evt-1" });
    fn(prisma.webhook.findMany).mockResolvedValue([]);
  });

  it("does not count a CTA click as a conversion", async () => {
    const res = await trackPost(trackReq({ eventType: "cta_click" }));
    expect(res.status).toBe(200);

    const pageUpdates = updateData(prisma.landingPage.update);
    expect(pageUpdates.some((data) => "conversions" in data)).toBe(false);
    const expUpdates = updateData(prisma.experiment.update);
    expect(expUpdates.some((data) => "conversions" in data)).toBe(false);
    // Intent metrics still move (atomically).
    expect(expUpdates[0]).toEqual({ highIntentActions: { increment: 1 } });
  });

  it("counts conversions once per lead using atomic increments", async () => {
    const res = await trackPost(
      trackReq({
        eventType: "lead_captured",
        leadData: { name: "Jane", email: "jane@example.com" },
      })
    );
    expect(res.status).toBe(200);

    const pageUpdates = updateData(prisma.landingPage.update);
    expect(pageUpdates[0]).toEqual({ conversions: { increment: 1 } });
    // Conversion rate computed from the atomically returned row (5/100).
    expect(pageUpdates[1]).toEqual({ conversionRate: 5 });

    const expUpdates = updateData(prisma.experiment.update);
    expect(expUpdates[0]).toEqual({
      conversions: { increment: 1 },
      highIntentActions: { increment: 2 },
    });
    expect(expUpdates[1]).toEqual({ conversionRate: 5, highIntentRate: 4 });

    const json = await res.json();
    expect(json.data.conversions).toBe(5);
  });

  it("increments page views and traffic atomically and refreshes rates", async () => {
    const res = await trackPost(trackReq({ eventType: "page_view" }));
    expect(res.status).toBe(200);

    const pageUpdates = updateData(prisma.landingPage.update);
    expect(pageUpdates[0]).toEqual({ visitors: { increment: 1 } });
    expect(pageUpdates[1]).toEqual({ conversionRate: 4 });

    const expUpdates = updateData(prisma.experiment.update);
    expect(expUpdates[0]).toEqual({ traffic: { increment: 1 } });
    expect(expUpdates[1]).toEqual({ conversionRate: 4 });

    const variantUpdates = updateData(prisma.variant.update);
    expect(variantUpdates[0]).toEqual({ visitors: { increment: 1 } });
    expect(variantUpdates[1]).toEqual({ conversionRate: 10 });
  });

  it("rejects lead capture on a page without an experiment before touching counters", async () => {
    fn(prisma.landingPage.findUnique).mockResolvedValue(
      pageFixture({ experimentId: null, experiment: null })
    );
    const res = await trackPost(
      trackReq({
        eventType: "lead_captured",
        leadData: { name: "Jane", email: "jane@example.com" },
      })
    );
    expect(res.status).toBe(400);
    expect(prisma.landingPage.update).not.toHaveBeenCalled();
    expect(prisma.experiment.update).not.toHaveBeenCalled();
    expect(prisma.lead.create).not.toHaveBeenCalled();
  });
});
