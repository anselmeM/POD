import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/lib/prisma", () => ({
  prisma: {
    landingPage: { findFirst: vi.fn() },
    workspace: { findUnique: vi.fn() },
  },
}));
vi.mock("@/lib/workspace", () => ({ getAuthenticatedWorkspace: vi.fn() }));

import { prisma } from "@/lib/prisma";
import { getAuthenticatedWorkspace } from "@/lib/workspace";
import { GET as getLandingPage } from "@/app/api/landing-pages/[id]/route";

const fn = (mock: unknown) => mock as ReturnType<typeof vi.fn>;
const params = { params: Promise.resolve({ id: "acme-draft" }) };

function getReq() {
  return new NextRequest("http://localhost:3000/api/landing-pages/acme-draft");
}

function page(overrides: Record<string, unknown> = {}) {
  return {
    id: "page-1",
    slug: "acme-draft",
    status: "draft",
    template: "hero",
    preorderEnabled: false,
    project: { workspaceId: "ws-1" },
    ...overrides,
  };
}

describe("GET /api/landing-pages/[id] — draft access gating", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("REPORT_TOKEN_SECRET", "test-preview-secret");
    fn(prisma.landingPage.findFirst).mockResolvedValue(page());
    fn(prisma.workspace.findUnique).mockResolvedValue({
      metaPixelId: null,
      googleAdsId: null,
      linkedinPartnerId: null,
    });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("hides draft pages from anonymous visitors and other workspaces", async () => {
    fn(getAuthenticatedWorkspace).mockResolvedValue(null);
    expect((await getLandingPage(getReq(), params)).status).toBe(404);

    fn(getAuthenticatedWorkspace).mockResolvedValue({
      user: { id: "usr-other", email: "other@example.com" },
      workspace: { id: "ws-other", name: "Other", plan: "trial" },
      role: "owner",
    });
    expect((await getLandingPage(getReq(), params)).status).toBe(404);
  });

  it("serves a draft to its workspace with a page-scoped preview token", async () => {
    fn(getAuthenticatedWorkspace).mockResolvedValue({
      user: { id: "usr-1", email: "a@example.com" },
      workspace: { id: "ws-1", name: "WS", plan: "trial" },
      role: "owner",
    });

    const res = await getLandingPage(getReq(), params);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(typeof json.data.previewToken).toBe("string");
    expect(json.data.previewToken.length).toBeGreaterThan(20);
    expect(JSON.stringify(json)).not.toContain("clientEmail");
  });

  it("serves live pages publicly without requiring auth or exposing a preview token", async () => {
    fn(prisma.landingPage.findFirst).mockResolvedValue(page({ status: "live" }));
    fn(getAuthenticatedWorkspace).mockResolvedValue(null);

    const res = await getLandingPage(getReq(), params);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.data.previewToken).toBeUndefined();
    expect(getAuthenticatedWorkspace).not.toHaveBeenCalled();
  });
});
