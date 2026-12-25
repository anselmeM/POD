import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/lib/prisma", () => ({
  prisma: {
    landingPage: { findFirst: vi.fn(), update: vi.fn() },
    activityLog: { create: vi.fn() },
  },
}));
vi.mock("@/lib/workspace", () => ({ getAuthenticatedWorkspace: vi.fn() }));

import { prisma } from "@/lib/prisma";
import { getAuthenticatedWorkspace } from "@/lib/workspace";
import { PUT as uploadCustomHtml } from "@/app/api/landing-pages/[id]/custom-html/route";

const fn = (mock: unknown) => mock as ReturnType<typeof vi.fn>;
const params = { params: Promise.resolve({ id: "page-1" }) };
const VALID_HTML = "<!DOCTYPE html><html><body><button data-pod-cta>Join</button></body></html>";

function putReq(body: unknown, rawBody?: string) {
  return new NextRequest("http://localhost:3000/api/landing-pages/page-1/custom-html", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: rawBody ?? JSON.stringify(body),
  });
}

describe("PUT /api/landing-pages/[id]/custom-html", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    fn(getAuthenticatedWorkspace).mockResolvedValue({
      user: { id: "usr-1", email: "a@example.com" },
      workspace: { id: "ws-1", name: "WS", plan: "trial" },
      role: "owner",
    });
    fn(prisma.landingPage.findFirst).mockResolvedValue({
      id: "page-1",
      slug: "acme-landing",
      name: "Acme Landing",
      project: { workspaceId: "ws-1" },
    });
    fn(prisma.landingPage.update).mockImplementation(async () => ({
      id: "page-1",
      slug: "acme-landing",
      template: "custom",
      status: "live",
      customPageHtml: {
        sizeBytes: Buffer.byteLength(VALID_HTML, "utf8"),
        updatedAt: new Date("2026-12-25T10:00:00.000Z"),
      },
    }));
    fn(prisma.activityLog.create).mockResolvedValue({ id: "log-1" });
  });

  it("requires authentication", async () => {
    fn(getAuthenticatedWorkspace).mockResolvedValue(null);
    const res = await uploadCustomHtml(putReq({ html: VALID_HTML }), params);
    expect(res.status).toBe(401);
    expect(prisma.landingPage.update).not.toHaveBeenCalled();
  });

  it("returns 404 for pages outside the caller's workspace", async () => {
    fn(prisma.landingPage.findFirst).mockResolvedValue({
      id: "page-1",
      slug: "acme-landing",
      name: "Someone else's page",
      project: { workspaceId: "ws-other" },
    });
    const res = await uploadCustomHtml(putReq({ html: VALID_HTML }), params);
    expect(res.status).toBe(404);
    expect(prisma.landingPage.update).not.toHaveBeenCalled();
  });

  it("rejects malformed JSON and missing or non-HTML content", async () => {
    const badJson = await uploadCustomHtml(putReq(undefined, "{not-json"), params);
    expect(badJson.status).toBe(400);

    const missing = await uploadCustomHtml(putReq({}), params);
    expect(missing.status).toBe(400);

    const notHtml = await uploadCustomHtml(putReq({ html: "console.log('hi')" }), params);
    expect(notHtml.status).toBe(400);
    expect(prisma.landingPage.update).not.toHaveBeenCalled();
  });

  it("rejects documents larger than 2 MB", async () => {
    const huge = `<!DOCTYPE html><html><body>${"a".repeat(2 * 1024 * 1024)}</body></html>`;
    const res = await uploadCustomHtml(putReq({ html: huge }), params);
    expect(res.status).toBe(413);
    expect(prisma.landingPage.update).not.toHaveBeenCalled();
  });

  it("stores the HTML, switches the page to the custom template, and logs activity", async () => {
    const res = await uploadCustomHtml(putReq({ html: `  ${VALID_HTML}  ` }), params);
    expect(res.status).toBe(200);

    const updateCall = fn(prisma.landingPage.update).mock.calls[0][0];
    expect(updateCall.where).toEqual({ id: "page-1" });
    expect(updateCall.data.template).toBe("custom");
    expect(updateCall.data.customPageHtml.upsert.create).toEqual({
      html: VALID_HTML,
      sizeBytes: Buffer.byteLength(VALID_HTML, "utf8"),
    });
    expect(updateCall.data.customPageHtml.upsert.update).toEqual({
      html: VALID_HTML,
      sizeBytes: Buffer.byteLength(VALID_HTML, "utf8"),
    });

    const json = await res.json();
    expect(json.data).toMatchObject({
      id: "page-1",
      hasCustomHtml: true,
      customHtmlSize: Buffer.byteLength(VALID_HTML, "utf8"),
      customHtmlUpdatedAt: "2026-12-25T10:00:00.000Z",
    });
    expect(JSON.stringify(json)).not.toContain(VALID_HTML);

    expect(prisma.activityLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          userId: "usr-1",
          action: "landing_page.custom_html_uploaded",
          entityType: "LandingPage",
          entityId: "page-1",
        }),
      })
    );
  });

  it("still succeeds when writing the activity log fails", async () => {
    fn(prisma.activityLog.create).mockRejectedValue(new Error("log unavailable"));
    const res = await uploadCustomHtml(putReq({ html: VALID_HTML }), params);
    expect(res.status).toBe(200);
  });
});
