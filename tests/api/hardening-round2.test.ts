/**
 * Hardening round 2 — regression tests for defects found by the bug-hunt scan.
 *
 * Each test drives the real route handler with mocked Prisma/auth and asserts
 * the *fixed* behaviour. They are red-capable: on the pre-fix code each one
 * fails on the specific defect it describes.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/lib/prisma", () => ({
  prisma: {
    landingPage: { findFirst: vi.fn(), findUnique: vi.fn(), findMany: vi.fn(), create: vi.fn(), update: vi.fn(), delete: vi.fn() },
    experiment: { findUnique: vi.fn(), findFirst: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
    variant: { findFirst: vi.fn() },
    project: { findUnique: vi.fn(), findFirst: vi.fn(), create: vi.fn(), findMany: vi.fn(), deleteMany: vi.fn() },
    workspace: { findUnique: vi.fn(), delete: vi.fn() },
    workspaceMember: { findFirst: vi.fn(), findMany: vi.fn() },
    notification: { create: vi.fn(), findMany: vi.fn(), count: vi.fn(), createMany: vi.fn(), updateMany: vi.fn(), update: vi.fn(), findFirst: vi.fn(), delete: vi.fn(), deleteMany: vi.fn() },
    activityLog: { count: vi.fn(), createMany: vi.fn(), findMany: vi.fn(), create: vi.fn() },
    lead: { findFirst: vi.fn(), create: vi.fn(), update: vi.fn() },
    signalEvent: { findMany: vi.fn(), groupBy: vi.fn(), create: vi.fn(), createMany: vi.fn() },
    user: { findUnique: vi.fn() },
    $transaction: vi.fn(async (fn: unknown) => (typeof fn === "function" ? (fn as (tx: unknown) => Promise<unknown>)({}) : Promise.all(fn as Promise<unknown>[]))),
  },
}));
vi.mock("@/lib/workspace", () => ({ getAuthenticatedWorkspace: vi.fn() }));
vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));
vi.mock("node:dns/promises", () => {
  const lookup = vi.fn(async () => [{ address: "93.184.216.34", family: 4 }]);
  return { lookup, default: { lookup } };
});

import { prisma } from "@/lib/prisma";
import { getAuthenticatedWorkspace } from "@/lib/workspace";
import { auth } from "@/lib/auth";

const fn = (m: unknown) => m as ReturnType<typeof vi.fn>;

beforeEach(() => {
  vi.clearAllMocks();
});

// ---------------------------------------------------------------------------
// #2 Public landing-page GET must not expose the internal Project record.
// ---------------------------------------------------------------------------
describe("GET /api/landing-pages/[id] (public) — no project PII leak", () => {
  it("does not return client email / contract / fee fields from the project", async () => {
    fn(prisma.landingPage.findFirst).mockResolvedValue({
      id: "page-1",
      slug: "acme",
      projectId: "proj-1",
      status: "live",
      preorderEnabled: false,
      project: {
        id: "proj-1",
        workspaceId: "ws-1",
        clientEmail: "secret-client@example.com",
        contractRef: "CTR-SECRET",
        amountCents: 200000,
      },
    });
    fn(prisma.workspace.findUnique).mockResolvedValue({ metaPixelId: null, googleAdsId: null, linkedinPartnerId: null });

    const { GET } = await import("@/app/api/landing-pages/[id]/route");
    const req = new NextRequest("http://localhost:3000/api/landing-pages/acme");
    const res = await GET(req, { params: Promise.resolve({ id: "acme" }) });
    expect(res.status).toBe(200);

    const text = JSON.stringify(await res.json());
    expect(text).not.toContain("secret-client@example.com");
    expect(text).not.toContain("CTR-SECRET");
    expect(text).not.toContain("amountCents");
  });
});

// ---------------------------------------------------------------------------
// #1 POST /api/landing-pages must not overwrite another workspace's page.
// ---------------------------------------------------------------------------
describe("POST /api/landing-pages — cross-tenant overwrite guard", () => {
  it("never updates an existing page whose experiment belongs to another workspace", async () => {
    fn(getAuthenticatedWorkspace).mockResolvedValue({
      user: { id: "usr-A", email: "a@example.com" },
      workspace: { id: "ws-A", name: "A", plan: "trial" },
      role: "owner",
    });
    fn(prisma.project.findUnique).mockResolvedValue({ id: "proj-A", workspaceId: "ws-A" });
    // Victim's experiment exists in the DB but belongs to ws-B.
    fn(prisma.experiment.findUnique).mockResolvedValue({ id: "victim-exp" });
    fn(prisma.experiment.findFirst).mockResolvedValue(null);
    fn(prisma.landingPage.findUnique)
      .mockResolvedValueOnce({ id: "victim-page", slug: "victim-slug", experimentId: "victim-exp" }) // slug lookup
      .mockResolvedValue(null); // generated-suffix lookups
    fn(prisma.landingPage.create).mockResolvedValue({ id: "new-page", slug: "victim-slug-abc1" });

    const { POST } = await import("@/app/api/landing-pages/route");
    const req = new NextRequest("http://localhost:3000/api/landing-pages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        projectId: "proj-A",
        experimentId: "victim-exp",
        slug: "victim-slug",
        name: "Phish",
        template: "hero",
        headline: "pwned",
        subheadline: "x",
        cta: "Click",
      }),
    });
    const res = await POST(req);

    expect(prisma.landingPage.update).not.toHaveBeenCalled();
    expect(res.status).toBe(201);
  });
});

// ---------------------------------------------------------------------------
// #3 PATCH /api/landing-pages/[id] must not mass-assign arbitrary columns.
// ---------------------------------------------------------------------------
describe("PATCH /api/landing-pages/[id] — field allowlist", () => {
  it("drops projectId, experimentId, metrics and other non-content fields", async () => {
    fn(getAuthenticatedWorkspace).mockResolvedValue({
      user: { id: "usr-A", email: "a@example.com" },
      workspace: { id: "ws-A", name: "A", plan: "trial" },
      role: "owner",
    });
    fn(prisma.landingPage.findFirst).mockResolvedValue({
      id: "page-1",
      slug: "mine",
      experimentId: "exp-1",
      project: { workspaceId: "ws-A" },
    });
    fn(prisma.landingPage.update).mockResolvedValue({ id: "page-1" });

    const { PATCH } = await import("@/app/api/landing-pages/[id]/route");
    const req = new NextRequest("http://localhost:3000/api/landing-pages/page-1", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        headline: "legit edit",
        visitors: 999999,
        conversions: 999999,
        projectId: "victim-proj",
        experimentId: "victim-exp",
        id: "hijack",
      }),
    });
    await PATCH(req, { params: Promise.resolve({ id: "page-1" }) });

    const data = fn(prisma.landingPage.update).mock.calls[0][0].data;
    expect(data.headline).toBe("legit edit");
    expect(data.visitors).toBeUndefined();
    expect(data.conversions).toBeUndefined();
    expect(data.projectId).toBeUndefined();
    expect(data.experimentId).toBeUndefined();
    expect(data.id).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// #11 /api/activity must never seed fictional activity in any environment.
// ---------------------------------------------------------------------------
describe("GET /api/activity — never seeds fabricated logs", () => {
  afterEach(() => vi.unstubAllEnvs());

  it.each(["production", "development"])(
    "does not create demo activity entries when NODE_ENV=%s",
    async (nodeEnv) => {
      vi.stubEnv("NODE_ENV", nodeEnv);
      fn(getAuthenticatedWorkspace).mockResolvedValue({
        user: { id: "usr-1", email: "a@example.com" },
        workspace: { id: "ws-1", name: "WS" },
        role: "owner",
      });
      fn(prisma.activityLog.count).mockResolvedValue(0);
      fn(prisma.activityLog.findMany).mockResolvedValue([]);

      const { GET } = await import("@/app/api/activity/route");
      const req = new NextRequest("http://localhost:3000/api/activity");
      const res = await GET(req);

      expect(res.status).toBe(200);
      expect(prisma.activityLog.createMany).not.toHaveBeenCalled();
    }
  );
});

// ---------------------------------------------------------------------------
// #8 Workspace-addressed notifications must be markable/clearable by members.
// ---------------------------------------------------------------------------
describe("PATCH /api/notifications — workspace notices are actionable", () => {
  it("markAll also marks workspace-addressed notifications read for members", async () => {
    fn(auth).mockResolvedValue({ user: { email: "a@example.com" } });
    fn(prisma.user.findUnique).mockResolvedValue({ id: "usr-1" });
    fn(prisma.workspaceMember.findMany).mockResolvedValue([{ workspaceId: "ws-1" }]);
    fn(prisma.notification.updateMany).mockResolvedValue({ count: 2 });

    const { PATCH } = await import("@/app/api/notifications/route");
    const req = new NextRequest("http://localhost:3000/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ markAll: true }),
    });
    const res = await PATCH(req);
    expect(res.status).toBe(200);

    const where = fn(prisma.notification.updateMany).mock.calls[0][0].where;
    expect(where).toMatchObject({ read: false });
    expect(JSON.stringify(where)).toContain("ws-1");
  });
});

// ---------------------------------------------------------------------------
// #5 Webhook test must not follow redirects to internal hosts.
// ---------------------------------------------------------------------------
describe("POST /api/webhooks/test — redirect SSRF guard", () => {
  it("fetches with redirect: manual and does not echo a redirect target's body", async () => {
    fn(getAuthenticatedWorkspace).mockResolvedValue({
      user: { id: "usr-1", email: "a@example.com" },
      workspace: { id: "ws-1", name: "WS", plan: "trial" },
      role: "owner",
    });
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 302,
      statusText: "Found",
      headers: new Headers({ location: "http://169.254.169.254/latest/meta-data" }),
      text: async () => "metadata-secret",
    });
    vi.stubGlobal("fetch", fetchMock);

    const { POST } = await import("@/app/api/webhooks/test/route");
    const req = new NextRequest("http://localhost:3000/api/webhooks/test", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: "https://hooks.example.com/ok" }),
    });
    const res = await POST(req);
    const json = await res.json();

    expect(fetchMock.mock.calls[0][1]).toMatchObject({ redirect: "manual" });
    expect(json.success).toBe(false);
    expect(json.responseSnippet).toBeUndefined();

    vi.unstubAllGlobals();
  });
});
