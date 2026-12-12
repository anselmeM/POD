import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/lib/prisma", () => ({
  prisma: { project: { findFirst: vi.fn() } },
}));
vi.mock("@/lib/workspace", () => ({
  getAuthenticatedWorkspace: vi.fn(),
}));

import { prisma } from "@/lib/prisma";
import { getAuthenticatedWorkspace } from "@/lib/workspace";
import { GET as reportLinkGet } from "@/app/api/internal/report-link/route";

function setEnv(key: string, value: string | undefined) {
  const env = process.env as Record<string, string | undefined>;
  if (value === undefined) delete env[key];
  else env[key] = value;
}

function req(projectId?: string) {
  const url = new URL("http://localhost:3000/api/internal/report-link");
  if (projectId) url.searchParams.set("projectId", projectId);
  return new NextRequest(url, { method: "GET" });
}

describe("GET /api/internal/report-link", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setEnv("REPORT_TOKEN_SECRET", "test-report-secret-0123456789");
    setEnv("NEXT_PUBLIC_APP_URL", "https://pod.example.com");
    (getAuthenticatedWorkspace as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({
      user: { id: "usr-1", email: "a@example.com" },
      workspace: { id: "ws-1", name: "WS", plan: "trial" },
      role: "owner",
    });
  });

  afterEach(() => {
    setEnv("REPORT_TOKEN_SECRET", undefined);
    setEnv("NEXT_PUBLIC_APP_URL", undefined);
  });

  it("returns 401 when unauthenticated", async () => {
    (getAuthenticatedWorkspace as unknown as ReturnType<typeof vi.fn>).mockResolvedValue(null);
    const res = await reportLinkGet(req("proj-1"));
    expect(res.status).toBe(401);
  });

  it("returns 503 when report signing is not configured", async () => {
    setEnv("REPORT_TOKEN_SECRET", undefined);
    const res = await reportLinkGet(req("proj-1"));
    expect(res.status).toBe(503);
    expect(prisma.project.findFirst).not.toHaveBeenCalled();
  });

  it("returns 400 without projectId", async () => {
    const res = await reportLinkGet(req());
    expect(res.status).toBe(400);
  });

  it("returns 404 for a project in another workspace (cross-tenant guard)", async () => {
    (prisma.project.findFirst as unknown as ReturnType<typeof vi.fn>).mockResolvedValue(null);
    const res = await reportLinkGet(req("proj-other"));
    expect(res.status).toBe(404);
    expect(prisma.project.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "proj-other", workspaceId: "ws-1" } })
    );
  });

  it("returns a signed /r/<token> URL for an owned project", async () => {
    (prisma.project.findFirst as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({ id: "proj-1" });
    const res = await reportLinkGet(req("proj-1"));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.url).toMatch(/^https:\/\/pod\.example\.com\/r\/[A-Za-z0-9_.-]+$/);
  });
});
