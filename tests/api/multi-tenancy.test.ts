import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    user: { findUnique: vi.fn(), create: vi.fn() },
    workspace: { findUnique: vi.fn(), create: vi.fn() },
    workspaceMember: { findFirst: vi.fn(), findMany: vi.fn(), create: vi.fn() },
    project: { findMany: vi.fn(), findFirst: vi.fn(), findUnique: vi.fn(), create: vi.fn() },
    experiment: { findMany: vi.fn(), findFirst: vi.fn(), findUnique: vi.fn(), create: vi.fn(), update: vi.fn(), delete: vi.fn() },
    landingPage: { findMany: vi.fn(), findFirst: vi.fn(), findUnique: vi.fn(), create: vi.fn(), update: vi.fn(), delete: vi.fn(), count: vi.fn() },
    signalEvent: { findMany: vi.fn(), groupBy: vi.fn() },
    lead: { findMany: vi.fn(), findUnique: vi.fn(), create: vi.fn() },
  },
}));

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

describe("Phase 1: Multi-Tenancy & Workspace Data Isolation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("GET /api/projects returns 401 when unauthenticated", async () => {
    (auth as unknown as ReturnType<typeof vi.fn>).mockResolvedValue(null);
    const { GET } = await import("@/app/api/projects/route");
    const req = { nextUrl: new URL("http://localhost/api/projects"), headers: new Headers() } as never;
    const res = await GET(req);
    expect(res.status).toBe(401);
  });

  it("GET /api/projects scopes query to caller's workspaceId", async () => {
    (auth as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({
      user: { email: "founderA@example.com" },
    });
    (prisma.user.findUnique as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({
      id: "usr-A",
      email: "founderA@example.com",
      memberships: [{ workspaceId: "ws-A", role: "owner", workspace: { id: "ws-A", name: "Workspace A" } }],
    });
    (prisma.project.findMany as unknown as ReturnType<typeof vi.fn>).mockResolvedValue([
      { id: "proj-A1", name: "Project A1", workspaceId: "ws-A", experiments: [] },
    ]);

    const { GET } = await import("@/app/api/projects/route");
    const req = { nextUrl: new URL("http://localhost/api/projects"), headers: new Headers() } as never;
    const res = await GET(req);
    expect(res.status).toBe(200);

    // Verify Prisma query was called with where: { workspaceId: "ws-A" }
    expect(prisma.project.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { workspaceId: "ws-A" },
      })
    );
  });

  it("resolves the workspace-switcher cookie when the user is a member (W3)", async () => {
    (auth as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({
      user: { email: "founderA@example.com" },
    });
    (prisma.user.findUnique as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({
      id: "usr-A",
      email: "founderA@example.com",
      memberships: [
        { workspaceId: "ws-A", role: "owner", workspace: { id: "ws-A", name: "Workspace A", plan: "trial" } },
        { workspaceId: "ws-B", role: "admin", workspace: { id: "ws-B", name: "Workspace B", plan: "trial" } },
      ],
    });
    (prisma.project.findMany as unknown as ReturnType<typeof vi.fn>).mockResolvedValue([]);

    const { GET } = await import("@/app/api/projects/route");
    const req = {
      nextUrl: new URL("http://localhost/api/projects"),
      headers: new Headers({ cookie: "pod-workspace-id=ws-B" }),
      url: "http://localhost/api/projects",
    } as never;
    const res = await GET(req);
    expect(res.status).toBe(200);
    expect(prisma.project.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { workspaceId: "ws-B" } })
    );
  });

  it("POST /api/projects also creates an initial landing page linked to the new experiment (W1)", async () => {
    (auth as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({
      user: { email: "founderA@example.com" },
    });
    (prisma.user.findUnique as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({
      id: "usr-A",
      email: "founderA@example.com",
      memberships: [
        { workspaceId: "ws-A", role: "owner", workspace: { id: "ws-A", name: "Workspace A", plan: "trial" } },
      ],
    });
    (prisma.workspace.findUnique as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({
      id: "ws-A",
      plan: "trial",
    });
    (prisma.project.create as unknown as ReturnType<typeof vi.fn>).mockImplementation(
      async ({ data }: { data: Record<string, unknown> }) => ({ id: "proj-new", ...data })
    );
    (prisma.experiment.create as unknown as ReturnType<typeof vi.fn>).mockImplementation(
      async ({ data }: { data: Record<string, unknown> }) => ({ id: data.id, ...data })
    );
    (prisma.landingPage.count as unknown as ReturnType<typeof vi.fn>).mockResolvedValue(0);
    (prisma.landingPage.findUnique as unknown as ReturnType<typeof vi.fn>).mockResolvedValue(null);
    (prisma.landingPage.create as unknown as ReturnType<typeof vi.fn>).mockImplementation(
      async ({ data }: { data: Record<string, unknown> }) => ({ id: "lp-new", ...data })
    );

    const { POST } = await import("@/app/api/projects/route");
    const { NextRequest } = await import("next/server");
    const req = new NextRequest("http://localhost/api/projects", {
      method: "POST",
      body: JSON.stringify({
        productName: "Walkthrough Widget",
        oneLiner: "AI weekly reports for ops teams",
        description: "Turns ops data into client-ready reports.",
        expectedPrice: "$49/mo",
      }),
    });
    const res = await POST(req);
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.landingPage).not.toBeNull();
    expect(body.landingPage.slug).toBe("walkthrough-widget");
    expect(body.landingPage.experimentId).toBe(body.experiment.id);
    expect(body.landingPage.projectId).toBe(body.project.id);
    expect(prisma.landingPage.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          headline: "AI weekly reports for ops teams",
          status: "draft",
          priceAnchor: 4900,
        }),
      })
    );
  });

  it("POST /api/projects still succeeds without a landing page when the landing-pages quota is exhausted (W1)", async () => {
    (auth as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({
      user: { email: "founderA@example.com" },
    });
    (prisma.user.findUnique as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({
      id: "usr-A",
      email: "founderA@example.com",
      memberships: [
        { workspaceId: "ws-A", role: "owner", workspace: { id: "ws-A", name: "Workspace A", plan: "trial" } },
      ],
    });
    (prisma.workspace.findUnique as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({
      id: "ws-A",
      plan: "trial",
    });
    (prisma.project.create as unknown as ReturnType<typeof vi.fn>).mockImplementation(
      async ({ data }: { data: Record<string, unknown> }) => ({ id: "proj-new2", ...data })
    );
    (prisma.experiment.create as unknown as ReturnType<typeof vi.fn>).mockImplementation(
      async ({ data }: { data: Record<string, unknown> }) => ({ id: data.id, ...data })
    );
    (prisma.landingPage.count as unknown as ReturnType<typeof vi.fn>).mockResolvedValue(2);

    const { POST } = await import("@/app/api/projects/route");
    const { NextRequest } = await import("next/server");
    const req = new NextRequest("http://localhost/api/projects", {
      method: "POST",
      body: JSON.stringify({ productName: "Second Product", oneLiner: "Another idea" }),
    });
    const res = await POST(req);
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.landingPage).toBeNull();
    expect(prisma.landingPage.create).not.toHaveBeenCalled();
  });

  it("POST /api/experiments rejects with 403 if project does not belong to caller's workspace", async () => {
    (auth as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({
      user: { email: "founderA@example.com" },
    });
    (prisma.user.findUnique as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({
      id: "usr-A",
      email: "founderA@example.com",
      memberships: [{ workspaceId: "ws-A", role: "owner", workspace: { id: "ws-A", name: "Workspace A" } }],
    });
    // Target project is in workspace B, not workspace A
    (prisma.project.findFirst as unknown as ReturnType<typeof vi.fn>).mockResolvedValue(null);

    const { POST } = await import("@/app/api/experiments/route");
    const req = {
      json: async () => ({ name: "Attacker Test", projectId: "proj-belonging-to-B" }),
      headers: new Headers(),
    } as never;
    const res = await POST(req);
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.error).toContain("workspace");
  });

  it("GET /api/landing-pages scopes query to caller's workspace projects", async () => {
    (auth as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({
      user: { email: "founderB@example.com" },
    });
    (prisma.user.findUnique as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({
      id: "usr-B",
      email: "founderB@example.com",
      memberships: [{ workspaceId: "ws-B", role: "owner", workspace: { id: "ws-B", name: "Workspace B" } }],
    });
    (prisma.landingPage.findMany as unknown as ReturnType<typeof vi.fn>).mockResolvedValue([]);

    const { GET } = await import("@/app/api/landing-pages/route");
    const req = { nextUrl: new URL("http://localhost/api/landing-pages"), headers: new Headers() } as never;
    const res = await GET(req);
    expect(res.status).toBe(200);

    expect(prisma.landingPage.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          project: {
            workspaceId: "ws-B",
          },
        },
      })
    );
  });

  it("PATCH /api/landing-pages/[id] prevents editing a landing page belonging to another workspace", async () => {
    (auth as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({
      user: { email: "founderA@example.com" },
    });
    (prisma.user.findUnique as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({
      id: "usr-A",
      email: "founderA@example.com",
      memberships: [{ workspaceId: "ws-A", role: "owner", workspace: { id: "ws-A", name: "Workspace A" } }],
    });
    // Landing page belongs to workspace B
    (prisma.landingPage.findFirst as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({
      id: "lp-B",
      slug: "lp-b",
      project: { workspaceId: "ws-B" },
    });

    const { PATCH } = await import("@/app/api/landing-pages/[id]/route");
    const req = {
      json: async () => ({ headline: "Hacked Headline" }),
      headers: new Headers(),
    } as never;
    const res = await PATCH(req, { params: Promise.resolve({ id: "lp-B" }) });
    expect(res.status).toBe(404);
  });
});
