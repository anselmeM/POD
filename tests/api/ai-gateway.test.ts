import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    user: { findUnique: vi.fn(), create: vi.fn(), findFirst: vi.fn() },
    workspace: { findUnique: vi.fn(), create: vi.fn(), update: vi.fn(), updateMany: vi.fn(), findFirst: vi.fn() },
    workspaceMember: { findFirst: vi.fn(), findMany: vi.fn(), create: vi.fn(), count: vi.fn() },
    project: { findFirst: vi.fn(), findMany: vi.fn(), create: vi.fn() },
    experiment: { findMany: vi.fn(), count: vi.fn(), create: vi.fn() },
    landingPage: { count: vi.fn(), create: vi.fn(), findUnique: vi.fn() },
    aIInsight: { findMany: vi.fn() },
    activityLog: { create: vi.fn() },
    notification: { create: vi.fn() },
  },
}));

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { POST as aiPost } from "@/app/api/ai/route";

describe("AI Analyst Gateway", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (auth as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({
      user: { email: "founder@example.com", name: "Founder Alex" },
    });
    (prisma.user.findUnique as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({
      id: "usr-001",
      email: "founder@example.com",
      name: "Founder Alex",
      memberships: [
        {
          workspaceId: "ws-001",
          role: "owner",
          workspace: { id: "ws-001", name: "Alex Studio", plan: "trial" },
        },
      ],
    });
  });

  it("POST /api/ai returns 401 when unauthenticated", async () => {
    (auth as unknown as ReturnType<typeof vi.fn>).mockResolvedValue(null);
    const req = {
      json: async () => ({ prompt: "What is my top variant?" }),
      headers: new Headers(),
    } as never;
    const res = await aiPost(req);
    expect(res.status).toBe(401);
  });

  it("POST /api/ai streams demand analysis when authenticated", async () => {
    (prisma.experiment.findMany as unknown as ReturnType<typeof vi.fn>).mockResolvedValue([
      {
        name: "Landing Page Test",
        status: "active",
        traffic: 450,
        conversions: 38,
        conversionRate: 8.4,
        highIntentActions: 18,
        variants: [
          { name: "Variant A", conversionRate: 6.2, visitors: 220, conversions: 14, highIntent: 6 },
          { name: "Variant B", conversionRate: 10.4, visitors: 230, conversions: 24, highIntent: 12 },
        ],
      },
    ]);
    (prisma.aIInsight.findMany as unknown as ReturnType<typeof vi.fn>).mockResolvedValue([]);

    const req = {
      json: async () => ({ prompt: "Analyze demand" }),
      headers: new Headers(),
    } as never;
    const res = await aiPost(req);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/event-stream");
  });
});
