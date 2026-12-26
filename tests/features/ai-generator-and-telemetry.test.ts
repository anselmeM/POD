import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

// Mock dependencies
vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));
vi.mock("@/lib/workspace", () => ({
  getAuthenticatedWorkspace: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    landingPage: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      count: vi.fn(),
    },
    lead: {
      create: vi.fn(),
      findFirst: vi.fn(),
    },
    experiment: {
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      count: vi.fn(),
      findMany: vi.fn(),
    },
    variant: {
      create: vi.fn(),
      findFirst: vi.fn(),
      update: vi.fn(),
    },
    aIInsight: {
      create: vi.fn(),
    },
    notification: {
      create: vi.fn(),
    },
    signalEvent: {
      create: vi.fn(),
    },
    webhook: {
      findMany: vi.fn(),
    },
    workspace: {
      findFirst: vi.fn(),
      findUnique: vi.fn(),
    },
    project: {
      findFirst: vi.fn(),
      create: vi.fn(),
    },
  },
}));

import { prisma } from "@/lib/prisma";
import { getAuthenticatedWorkspace } from "@/lib/workspace";
import { POST as trackPost } from "@/app/api/track/route";
import { POST as aiSmokeTestPost } from "@/app/api/ai/smoke-test/route";

describe("Flagship Features: Waitlist Telemetry & Instant AI Smoke Test", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (getAuthenticatedWorkspace as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({
      user: { id: "usr-test", email: "founder@acme.com", name: "Founder" },
      workspace: { id: "ws-test", name: "Test Workspace", plan: "self-serve" },
    });
  });

  describe("1. Waitlist Lead Capture & Telemetry (/api/track)", () => {
    it("records a waitlist lead with intentScore: 90 and a lead notification", async () => {
      (prisma.landingPage.findUnique as any).mockResolvedValue({
        id: "lp-101",
        slug: "loom-for-code",
        name: "Loom for Code",
        headline: "Review PRs 5x Faster",
        visitors: 10,
        conversions: 2,
        experimentId: "exp-001",
        experiment: { id: "exp-001", traffic: 10, conversions: 2, highIntentActions: 4 },
      });
      (prisma.lead.create as any).mockImplementation(({ data }: { data: any }) => Promise.resolve(data));
      (prisma.notification.create as any).mockResolvedValue({ id: "notif-1" });
      (prisma.signalEvent.create as any).mockResolvedValue({ id: "evt-1" });
      (prisma.webhook.findMany as any).mockResolvedValue([]);
      (prisma.landingPage.update as any).mockResolvedValue({ visitors: 10, conversions: 3 });
      (prisma.experiment.update as any).mockResolvedValue({
        traffic: 10,
        conversions: 3,
        highIntentActions: 6,
      });

      const req = new NextRequest("http://localhost:3000/api/track", {
        method: "POST",
        body: JSON.stringify({
          slug: "loom-for-code",
          eventType: "lead_captured",
          visitorId: "vis-12345",
          leadData: {
            name: "Alex Backer",
            email: "alex@company.com",
          },
        }),
      });

      const res = await trackPost(req);
      expect(res.status).toBe(200);

      const leadData = (prisma.lead.create as any).mock.calls[0][0].data;
      expect(leadData).toMatchObject({
        intentScore: 90,
        name: "Alex Backer",
        email: "alex@company.com",
        experimentId: "exp-001",
      });
      expect(leadData.isPreorder).toBeUndefined();

      expect(prisma.notification.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            title: "🔥 New Validated Lead Captured",
            type: "lead",
          }),
        })
      );
    });

    it("attributes page_view to the linked variant and bumps its counters (W8)", async () => {
      (prisma.landingPage.findUnique as any).mockResolvedValue({
        id: "lp-1",
        slug: "loom-for-code",
        name: "Loom for Code",
        visitors: 10,
        conversions: 1,
        experimentId: "exp-001",
        variantId: "var-1",
        experiment: { id: "exp-001", traffic: 5, conversions: 1, highIntentActions: 0 },
      });
      (prisma.variant.findFirst as any).mockResolvedValue({
        id: "var-1",
        visitors: 3,
        conversions: 1,
        highIntent: 1,
      });
      (prisma.variant.update as any).mockImplementation(async (args: { data?: Record<string, unknown> }) => {
        if (args?.data && "visitors" in args.data) {
          return { visitors: 4, conversions: 1, highIntent: 1 };
        }
        return { id: "var-1" };
      });
      (prisma.landingPage.update as any).mockResolvedValue({ visitors: 11, conversions: 1 });
      (prisma.experiment.update as any).mockResolvedValue({ traffic: 6, conversions: 1, highIntentActions: 0 });
      (prisma.signalEvent.create as any).mockResolvedValue({ id: "evt-2" });

      const req = new NextRequest("http://localhost:3000/api/track", {
        method: "POST",
        body: JSON.stringify({
          slug: "loom-for-code",
          eventType: "page_view",
          visitorId: "vis-9",
        }),
      });

      const res = await trackPost(req);
      expect(res.status).toBe(200);
      expect(prisma.variant.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "var-1", experimentId: "exp-001" },
        })
      );
      // Counters are incremented atomically (no read-modify-write), then the
      // variant's conversion rate is refreshed separately.
      expect(prisma.variant.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "var-1" },
          data: { visitors: { increment: 1 } },
        })
      );
      expect(prisma.variant.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "var-1" },
          data: { conversionRate: 25 },
        })
      );
      const evtData = (prisma.signalEvent.create as any).mock.calls.at(-1)[0].data;
      expect(evtData.variantId).toBe("var-1");
    });
  });

  describe("3. Instant AI Smoke Test Generator (/api/ai/smoke-test)", () => {
    it("validates that prompt has minimum length", async () => {
      const req = new NextRequest("http://localhost:3000/api/ai/smoke-test", {
        method: "POST",
        body: JSON.stringify({ prompt: "ab" }),
      });
      const res = await aiSmokeTestPost(req);
      expect(res.status).toBe(400);
    });

    it("returns 401 when unauthenticated and never falls back to another workspace", async () => {
      (getAuthenticatedWorkspace as unknown as ReturnType<typeof vi.fn>).mockResolvedValue(null);
      const req = new NextRequest("http://localhost:3000/api/ai/smoke-test", {
        method: "POST",
        body: JSON.stringify({ prompt: "Loom for code reviews" }),
      });
      const res = await aiSmokeTestPost(req);
      expect(res.status).toBe(401);
      expect(prisma.workspace.findFirst).not.toHaveBeenCalled();
      expect(prisma.experiment.create).not.toHaveBeenCalled();
    });

    it("synthesizes target persona, contrasting angles, experiment, and landing page", async () => {
      (prisma.workspace.findUnique as any).mockResolvedValue({ id: "ws-test", plan: "self-serve" });
      (prisma.experiment.count as any).mockResolvedValue(0);
      (prisma.landingPage.count as any).mockResolvedValue(0);
      (prisma.workspace.findFirst as any).mockResolvedValue({ id: "ws-test" });
      (prisma.project.findFirst as any).mockResolvedValue({ id: "proj-001", workspaceId: "ws-test" });
      (prisma.experiment.create as any).mockImplementation(({ data }: { data: any }) => Promise.resolve(data));
      (prisma.variant.create as any).mockImplementation(({ data }: { data: any }) => Promise.resolve(data));
      (prisma.landingPage.create as any).mockImplementation(({ data }: { data: any }) => Promise.resolve(data));
      (prisma.aIInsight.create as any).mockImplementation(({ data }: { data: any }) => Promise.resolve(data));
      (prisma.notification.create as any).mockResolvedValue({ id: "notif-2" });

      const req = new NextRequest("http://localhost:3000/api/ai/smoke-test", {
        method: "POST",
        body: JSON.stringify({
          prompt: "Loom for code reviews",
        }),
      });

      const res = await aiSmokeTestPost(req);
      expect(res.status).toBe(201);

      const json = await res.json();
      expect(json.success).toBe(true);
      expect(json.slug).toContain("loom-for-code-reviews");
      expect(json.experiment).toBeDefined();
      expect(json.variants).toHaveLength(2);
      expect(json.landingPage).toBeDefined();
      // W8: one landing page per variant, each linked to its Variant row
      expect(json.landingPages).toHaveLength(2);
      expect(json.slugB).toBeDefined();
      const pageCreates = (prisma.landingPage.create as any).mock.calls.map((c: any[]) => c[0].data);
      expect(pageCreates).toHaveLength(2);
      expect(pageCreates[0].variantId).toBeTruthy();
      expect(pageCreates[1].variantId).toBeTruthy();
      expect(pageCreates[0].variantId).not.toBe(pageCreates[1].variantId);
      expect(json.persona).toBeDefined();
      expect(json.persona).not.toMatch(/founders|early adopters/i);
      expect(JSON.stringify(json)).not.toMatch(/5x|Founding Cohort|enterprise-grade|bulletproof/i);

      // Verify 2 contrasting variants were created
      expect(prisma.variant.create).toHaveBeenCalledTimes(2);

      // Verify LandingPage was created with live status and no payment config
      expect(prisma.landingPage.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: "live",
          }),
        })
      );
      expect(pageCreates[0]).not.toHaveProperty("preorderEnabled");

      // Verify AI hypothesis insight was saved
      expect(prisma.aIInsight.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            type: "variant",
            confidence: 94,
          }),
        })
      );
    });

  });
});
