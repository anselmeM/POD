import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/lib/prisma", () => ({
  prisma: {
    landingPage: { findUnique: vi.fn() },
  },
}));

import { prisma } from "@/lib/prisma";
import { signPagePreviewToken } from "@/lib/page-preview-token";
import { GET as getRawPage } from "@/app/raw/[slug]/route";

const fn = (mock: unknown) => mock as ReturnType<typeof vi.fn>;
const params = { params: Promise.resolve({ slug: "acme-landing" }) };
const HTML = "<!DOCTYPE html><html><body><h1>Acme</h1><button data-pod-cta>Go</button></body></html>";
const PREVIEW_SECRET = "test-preview-secret";

function rawReq(query = "") {
  return new NextRequest(`http://localhost:3000/raw/acme-landing${query}`);
}

describe("GET /raw/[slug]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("REPORT_TOKEN_SECRET", PREVIEW_SECRET);
    fn(prisma.landingPage.findUnique).mockResolvedValue({
      id: "page-1",
      status: "live",
      template: "custom",
      customPageHtml: { html: HTML },
    });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("returns 404 when the page is missing, not custom, or has no HTML", async () => {
    fn(prisma.landingPage.findUnique).mockResolvedValueOnce(null);
    expect((await getRawPage(rawReq(), params)).status).toBe(404);

    fn(prisma.landingPage.findUnique).mockResolvedValueOnce({
      id: "page-1",
      status: "live",
      template: "hero",
      customPageHtml: { html: HTML },
    });
    expect((await getRawPage(rawReq(), params)).status).toBe(404);

    fn(prisma.landingPage.findUnique).mockResolvedValueOnce({
      id: "page-1",
      status: "live",
      template: "custom",
      customPageHtml: null,
    });
    expect((await getRawPage(rawReq(), params)).status).toBe(404);
  });

  it("serves live HTML publicly with a sandboxed CSP, nosniff, and the bridge injected", async () => {
    const res = await getRawPage(rawReq(), params);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("text/html; charset=utf-8");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("cache-control")).toBe("no-store");

    const csp = res.headers.get("content-security-policy") || "";
    expect(csp).toContain("sandbox");
    expect(csp).toContain("allow-scripts");
    expect(csp).not.toContain("allow-same-origin");

    const body = await res.text();
    expect(body).toContain("<h1>Acme</h1>");
    expect(body).toContain("data-pod-bridge");
    expect(body).toContain("[data-pod-cta]");
    expect(body.indexOf("data-pod-bridge")).toBeLessThan(body.lastIndexOf("</body>"));
  });

  it("hides draft/paused pages from anonymous visitors without a valid preview token", async () => {
    for (const status of ["draft", "paused", "archived"]) {
      fn(prisma.landingPage.findUnique).mockResolvedValue({
        id: "page-1",
        status,
        template: "custom",
        customPageHtml: { html: HTML },
      });
      expect((await getRawPage(rawReq(), params)).status).toBe(404);
      expect((await getRawPage(rawReq("?preview=wrong-token"), params)).status).toBe(404);
    }
  });

  it("serves a non-live page when given its page-scoped preview token", async () => {
    fn(prisma.landingPage.findUnique).mockResolvedValue({
      id: "page-1",
      status: "draft",
      template: "custom",
      customPageHtml: { html: HTML },
    });
    const token = signPagePreviewToken("page-1");
    expect(token).toBeTruthy();

    const res = await getRawPage(rawReq(`?preview=${token}`), params);
    expect(res.status).toBe(200);
    expect(await res.text()).toContain("data-pod-bridge");
  });
});
