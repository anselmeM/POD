import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));
vi.mock("@/lib/workspace", () => ({
  getAuthenticatedWorkspace: vi.fn(),
}));
vi.mock("@/lib/stripe", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/stripe")>();
  return { ...actual, getStripe: vi.fn() };
});
vi.mock("@/lib/prisma", () => ({
  prisma: {
    user: { findUnique: vi.fn(), create: vi.fn() },
    workspace: { findUnique: vi.fn(), create: vi.fn(), update: vi.fn() },
    workspaceMember: { findFirst: vi.fn(), findUnique: vi.fn(), create: vi.fn() },
    project: { findFirst: vi.fn(), create: vi.fn(), update: vi.fn() },
    experiment: { create: vi.fn(), count: vi.fn() },
    landingPage: { findUnique: vi.fn(), create: vi.fn(), findFirst: vi.fn(), update: vi.fn() },
    webhook: { create: vi.fn(), findMany: vi.fn() },
    aIInsight: { findMany: vi.fn() },
    activityLog: { create: vi.fn() },
    notification: { create: vi.fn() },
  },
}));

import { auth } from "@/lib/auth";
import { getAuthenticatedWorkspace } from "@/lib/workspace";
import { getStripe } from "@/lib/stripe";
import { prisma } from "@/lib/prisma";
import { isSafeWebhookUrl } from "@/lib/webhooks";
import { GET as insightsGet } from "@/app/api/insights/route";
import { POST as workspacesPost } from "@/app/api/workspaces/route";
import { PATCH as workspacePatch } from "@/app/api/workspaces/[id]/route";
import { POST as demoSeedPost } from "@/app/api/demo/seed/route";
import { POST as preorderPost } from "@/app/api/stripe/preorder/route";
import { POST as webhookTestPost } from "@/app/api/webhooks/test/route";
import { POST as webhooksPost } from "@/app/api/webhooks/route";

function mockCtx(role = "owner", plan = "trial") {
  (getAuthenticatedWorkspace as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({
    user: { id: "usr-1", email: "founder@example.com", name: "Founder" },
    workspace: { id: "ws-1", name: "Acme", plan },
    role,
  });
}

describe("Phase 4 Security Matrix (launch hardening)", () => {
  const originalNodeEnv = process.env.NODE_ENV;

  beforeEach(() => {
    vi.clearAllMocks();
    (auth as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({
      user: { id: "usr-1", email: "founder@example.com", name: "Founder" },
    });
  });

  afterEach(() => {
    const env = process.env as Record<string, string | undefined>;
    if (originalNodeEnv === undefined) delete env.NODE_ENV;
    else env.NODE_ENV = originalNodeEnv;
  });

  describe("GET /api/insights — authentication & tenant scope", () => {
    it("returns 401 and queries nothing when unauthenticated", async () => {
      (getAuthenticatedWorkspace as unknown as ReturnType<typeof vi.fn>).mockResolvedValue(null);
      const req = new NextRequest("http://localhost:3000/api/insights?experimentId=exp-9");
      const res = await insightsGet(req);
      expect(res.status).toBe(401);
      expect(prisma.aIInsight.findMany).not.toHaveBeenCalled();
    });

    it("scopes the query to the caller's workspace", async () => {
      mockCtx();
      (prisma.aIInsight.findMany as unknown as ReturnType<typeof vi.fn>).mockResolvedValue([]);
      const req = new NextRequest("http://localhost:3000/api/insights?experimentId=exp-9");
      const res = await insightsGet(req);
      expect(res.status).toBe(200);
      expect(prisma.aIInsight.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            experiment: { project: { workspaceId: "ws-1" } },
            experimentId: "exp-9",
          }),
        })
      );
    });
  });

  describe("Workspace plan is never client-assigned", () => {
    it("POST /api/workspaces ignores a supplied plan and always creates trial", async () => {
      (prisma.user.findUnique as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({ id: "usr-1" });
      (prisma.workspace.create as unknown as ReturnType<typeof vi.fn>).mockImplementation(
        async ({ data }: { data: Record<string, unknown> }) => ({ id: "ws-new", ...data })
      );
      (prisma.workspaceMember.create as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({});

      const req = new NextRequest("http://localhost:3000/api/workspaces", {
        method: "POST",
        body: JSON.stringify({ name: "Free Studio Attempt", plan: "studio" }),
      });
      const res = await workspacesPost(req);
      expect(res.status).toBe(201);
      expect(prisma.workspace.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ plan: "trial" }),
        })
      );
    });

    it("PATCH /api/workspaces/[id] cannot change plan", async () => {
      (prisma.user.findUnique as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({ id: "usr-1" });
      (prisma.workspaceMember.findFirst as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({
        id: "m-1",
        role: "owner",
      });
      (prisma.workspace.findUnique as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({
        id: "ws-1",
        ownerId: "usr-1",
      });
      (prisma.workspace.update as unknown as ReturnType<typeof vi.fn>).mockImplementation(
        async ({ data }: { data: Record<string, unknown> }) => ({ id: "ws-1", ...data })
      );

      const req = new NextRequest("http://localhost:3000/api/workspaces/ws-1", {
        method: "PATCH",
        body: JSON.stringify({ name: "Renamed", plan: "studio" }),
      });
      const res = await workspacePatch(req, { params: Promise.resolve({ id: "ws-1" }) });
      expect(res.status).toBe(200);
      const updateArg = (prisma.workspace.update as unknown as ReturnType<typeof vi.fn>).mock.calls[0][0];
      expect(updateArg.data).not.toHaveProperty("plan");
      expect(updateArg.data.name).toBe("Renamed");
    });
  });

  describe("POST /api/demo/seed — production gate", () => {
    it("returns 404 in production even for authenticated owners", async () => {
      (process.env as Record<string, string | undefined>).NODE_ENV = "production";
      mockCtx("owner");
      const req = new NextRequest("http://localhost:3000/api/demo/seed", { method: "POST" });
      const res = await demoSeedPost(req);
      expect(res.status).toBe(404);
    });
  });

  describe("POST /api/stripe/preorder — paid-launch integrity", () => {
    const enabledPage = {
      id: "lp-1",
      slug: "test-page",
      name: "Test Page",
      preorderEnabled: true,
      depositAmount: 100,
      priceAnchor: 4900,
      experimentId: "exp-1",
      project: { workspaceId: "ws-1" },
    };

    it("never simulates a successful reservation in production when Stripe is unavailable", async () => {
      (process.env as Record<string, string | undefined>).NODE_ENV = "production";
      (getStripe as unknown as ReturnType<typeof vi.fn>).mockReturnValue(null);
      (prisma.landingPage.findUnique as unknown as ReturnType<typeof vi.fn>).mockResolvedValue(enabledPage);

      const req = new NextRequest("http://localhost:3000/api/stripe/preorder", {
        method: "POST",
        body: JSON.stringify({ slug: "test-page", email: "backer@example.com" }),
      });
      const res = await preorderPost(req);
      expect(res.status).toBe(503);
      const body = await res.json();
      expect(body.mock).toBeUndefined();
      expect(body.url).toBeUndefined();
    });

    it("rejects preorders for pages without preorderEnabled", async () => {
      (prisma.landingPage.findUnique as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({
        ...enabledPage,
        preorderEnabled: false,
      });

      const req = new NextRequest("http://localhost:3000/api/stripe/preorder", {
        method: "POST",
        body: JSON.stringify({ slug: "test-page", email: "backer@example.com" }),
      });
      const res = await preorderPost(req);
      expect(res.status).toBe(403);
    });
  });

  describe("Webhook SSRF guard", () => {
    it("isSafeWebhookUrl allows public https and rejects private/local targets", () => {
      expect(isSafeWebhookUrl("https://hooks.zapier.com/hooks/catch/123")).toBe(true);
      expect(isSafeWebhookUrl("https://example.com/webhook")).toBe(true);
      expect(isSafeWebhookUrl("http://example.com/webhook")).toBe(false);
      expect(isSafeWebhookUrl("https://localhost/hook")).toBe(false);
      expect(isSafeWebhookUrl("https://127.0.0.1/hook")).toBe(false);
      expect(isSafeWebhookUrl("https://10.0.0.5/hook")).toBe(false);
      expect(isSafeWebhookUrl("https://172.16.0.5/hook")).toBe(false);
      expect(isSafeWebhookUrl("https://192.168.1.10/hook")).toBe(false);
      expect(isSafeWebhookUrl("https://169.254.169.254/latest/meta-data/")).toBe(false);
      expect(isSafeWebhookUrl("https://user:pass@example.com/hook")).toBe(false);
      expect(isSafeWebhookUrl("not-a-url")).toBe(false);
      expect(isSafeWebhookUrl("")).toBe(false);
      expect(isSafeWebhookUrl(undefined)).toBe(false);
    });

    it("POST /api/webhooks/test forbids plain members", async () => {
      mockCtx("member");
      const req = new NextRequest("http://localhost:3000/api/webhooks/test", {
        method: "POST",
        body: JSON.stringify({ url: "https://example.com/hook" }),
      });
      const res = await webhookTestPost(req);
      expect(res.status).toBe(403);
    });

    it("POST /api/webhooks/test rejects metadata-endpoint URLs even for owners", async () => {
      mockCtx("owner");
      const req = new NextRequest("http://localhost:3000/api/webhooks/test", {
        method: "POST",
        body: JSON.stringify({ url: "https://169.254.169.254/latest/meta-data/" }),
      });
      const res = await webhookTestPost(req);
      expect(res.status).toBe(400);
    });

    it("POST /api/webhooks rejects http/localhost registration URLs", async () => {
      mockCtx("owner");
      const req = new NextRequest("http://localhost:3000/api/webhooks", {
        method: "POST",
        body: JSON.stringify({ url: "http://localhost:3000/hook" }),
      });
      const res = await webhooksPost(req);
      expect(res.status).toBe(400);
      expect(prisma.webhook.create).not.toHaveBeenCalled();
    });

    it("POST /api/webhooks forbids plain members from registering endpoints", async () => {
      mockCtx("member");
      const req = new NextRequest("http://localhost:3000/api/webhooks", {
        method: "POST",
        body: JSON.stringify({ url: "https://example.com/hook" }),
      });
      const res = await webhooksPost(req);
      expect(res.status).toBe(403);
      expect(prisma.webhook.create).not.toHaveBeenCalled();
    });
  });
});
