import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/lib/prisma", () => ({
  prisma: {
    landingPage: { findFirst: vi.fn(), update: vi.fn(), findUnique: vi.fn() },
    experiment: { updateMany: vi.fn() },
    workspace: { findUnique: vi.fn() },
  },
}));
vi.mock("@/lib/workspace", () => ({ getAuthenticatedWorkspace: vi.fn() }));

import { prisma } from "@/lib/prisma";
import { getAuthenticatedWorkspace } from "@/lib/workspace";
import { PATCH as patchPage } from "@/app/api/landing-pages/[id]/route";

function req(body: unknown) {
  return new NextRequest("http://localhost:3000/api/landing-pages/page-1", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}
const params = { params: Promise.resolve({ id: "page-1" }) };

describe("PATCH /api/landing-pages/[id] — publishing starts the sprint", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (getAuthenticatedWorkspace as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({
      user: { id: "usr-1", email: "a@example.com" },
      workspace: { id: "ws-1", name: "WS", plan: "trial" },
      role: "owner",
    });
    (prisma.landingPage.findFirst as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({
      id: "page-1",
      slug: "acme-page",
      experimentId: "exp-1",
      project: { workspaceId: "ws-1" },
    });
    (prisma.landingPage.update as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({
      id: "page-1",
      status: "live",
    });
    (prisma.experiment.updateMany as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({ count: 1 });
  });

  it("moves a draft experiment to running when a page goes live", async () => {
    const res = await patchPage(req({ status: "live" }), params);
    expect(res.status).toBe(200);
    const call = (prisma.experiment.updateMany as unknown as ReturnType<typeof vi.fn>).mock.calls[0][0];
    expect(call.where).toEqual({ id: "exp-1", status: "draft" });
    expect(call.data.status).toBe("running");
    expect(call.data.startDate).toBeInstanceOf(Date);
  });

  it("does not touch the experiment for other edits", async () => {
    await patchPage(req({ headline: "New headline" }), params);
    expect(prisma.experiment.updateMany).not.toHaveBeenCalled();
  });

  it("normalizes branding fields before saving them", async () => {
    await patchPage(req({ brandName: "  Acme  ", accentColor: "red" }), params);
    const call = (prisma.landingPage.update as unknown as ReturnType<typeof vi.fn>).mock.calls[0][0];
    expect(call.data).toEqual({
      brandName: "Acme",
      accentColor: "#2563eb",
    });
  });

  it("returns 404 for pages outside the caller's workspace", async () => {
    (prisma.landingPage.findFirst as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({
      id: "page-1",
      slug: "acme-page",
      experimentId: "exp-1",
      project: { workspaceId: "ws-other" },
    });
    const res = await patchPage(req({ status: "live" }), params);
    expect(res.status).toBe(404);
    expect(prisma.experiment.updateMany).not.toHaveBeenCalled();
  });

  it("rejects unknown templates and never accepts custom HTML through PATCH", async () => {
    const invalid = await patchPage(req({ template: "wordpress" }), params);
    expect(invalid.status).toBe(400);
    expect(prisma.landingPage.update).not.toHaveBeenCalled();

    const res = await patchPage(
      req({
        template: "custom",
        customPageHtml: { upsert: { create: { html: "<html></html>" }, update: {} } },
        visitors: 999999,
      }),
      params
    );
    expect(res.status).toBe(200);
    const call = (prisma.landingPage.update as unknown as ReturnType<typeof vi.fn>).mock.calls[0][0];
    expect(call.data).toEqual({ template: "custom" });
    expect("customPageHtml" in call.data).toBe(false);
    expect("visitors" in call.data).toBe(false);
  });
});
