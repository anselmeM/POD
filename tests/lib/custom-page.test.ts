import { describe, it, expect } from "vitest";
import {
  CUSTOM_PAGE_BRIDGE_SCRIPT,
  CUSTOM_PAGE_CSP,
  CUSTOM_PAGE_IFRAME_SANDBOX,
  CUSTOM_PAGE_MAX_BYTES,
  buildCustomPageRawUrl,
  customHtmlMeta,
  injectCustomPageBridge,
  parseCustomPageMessage,
  validateCustomHtml,
  withCustomHtmlMeta,
} from "@/lib/custom-page";

describe("validateCustomHtml", () => {
  it("accepts a self-contained HTML document and trims surrounding whitespace", () => {
    const result = validateCustomHtml(
      "  <!DOCTYPE html><html><body><button data-pod-cta>Go</button></body></html>  "
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.html.startsWith("<!DOCTYPE html>")).toBe(true);
      expect(result.sizeBytes).toBeGreaterThan(0);
    }
  });

  it("rejects missing or empty content", () => {
    expect(validateCustomHtml(undefined)).toMatchObject({ ok: false, code: "empty" });
    expect(validateCustomHtml("   ")).toMatchObject({ ok: false, code: "empty" });
  });

  it("rejects content that does not look like an HTML document", () => {
    const result = validateCustomHtml("console.log('not html')");
    expect(result).toMatchObject({ ok: false, code: "invalid" });
  });

  it("rejects documents over the 2 MB limit", () => {
    const huge = `<!DOCTYPE html><html><body>${"a".repeat(CUSTOM_PAGE_MAX_BYTES)}</body></html>`;
    expect(validateCustomHtml(huge)).toMatchObject({ ok: false, code: "too_large" });
  });
});

describe("injectCustomPageBridge", () => {
  it("injects the bridge once, before the last closing body tag", () => {
    const html = "<!DOCTYPE html><html><body><h1>Hi</h1></body></html>";
    const out = injectCustomPageBridge(html);
    const bridgeIdx = out.indexOf("data-pod-bridge");
    const bodyCloseIdx = out.lastIndexOf("</body>");
    expect(bridgeIdx).toBeGreaterThan(-1);
    expect(bridgeIdx).toBeLessThan(bodyCloseIdx);
    expect(out).toContain("<h1>Hi</h1>");
    expect(out.match(/data-pod-bridge/g)).toHaveLength(1);
  });

  it("handles uppercase body tags and appends when no body close tag exists", () => {
    const withUpper = injectCustomPageBridge("<html><BODY><p>x</p></BODY></html>");
    expect(withUpper.lastIndexOf("data-pod-bridge")).toBeLessThan(withUpper.lastIndexOf("</BODY>"));

    const noBody = injectCustomPageBridge("<html><p>x</p></html>");
    expect(noBody.startsWith("<html><p>x</p></html>")).toBe(true);
    expect(noBody).toContain("data-pod-bridge");
  });

  it("bridge script is safe to inline and listens for data-pod-cta", () => {
    expect(CUSTOM_PAGE_BRIDGE_SCRIPT.toLowerCase()).not.toContain("</script");
    expect(CUSTOM_PAGE_BRIDGE_SCRIPT).toContain("[data-pod-cta]");
    expect(CUSTOM_PAGE_BRIDGE_SCRIPT).toContain("pod-custom-page");
  });
});

describe("custom page sandbox policy", () => {
  it("never allows same-origin access in either the iframe sandbox or the CSP", () => {
    expect(CUSTOM_PAGE_IFRAME_SANDBOX).not.toContain("allow-same-origin");
    expect(CUSTOM_PAGE_CSP).toBe(`sandbox ${CUSTOM_PAGE_IFRAME_SANDBOX}`);
    expect(CUSTOM_PAGE_CSP).not.toContain("allow-same-origin");
    expect(CUSTOM_PAGE_CSP).toContain("allow-scripts");
  });
});

describe("parseCustomPageMessage", () => {
  it("accepts cta messages from the custom page bridge", () => {
    expect(
      parseCustomPageMessage({ source: "pod-custom-page", type: "cta", label: "Get early access" })
    ).toEqual({ type: "cta", label: "Get early access" });
  });

  it("accepts only the tracked scroll depths", () => {
    expect(parseCustomPageMessage({ source: "pod-custom-page", type: "scroll", depth: 50 })).toEqual(
      { type: "scroll", depth: 50 }
    );
    expect(parseCustomPageMessage({ source: "pod-custom-page", type: "scroll", depth: 42 })).toBeNull();
  });

  it("rejects foreign or malformed payloads", () => {
    expect(parseCustomPageMessage(null)).toBeNull();
    expect(parseCustomPageMessage("cta")).toBeNull();
    expect(parseCustomPageMessage({ source: "other-page", type: "cta", label: "x" })).toBeNull();
    expect(parseCustomPageMessage({ source: "pod-custom-page", type: "unknown" })).toBeNull();
  });
});

describe("buildCustomPageRawUrl", () => {
  it("builds the versioned URL for live pages", () => {
    expect(
      buildCustomPageRawUrl({
        slug: "acme page",
        status: "live",
        customHtmlUpdatedAt: "2026-12-25T10:00:00.000Z",
        previewToken: "should-not-leak",
      })
    ).toBe("/raw/acme%20page?v=2026-12-25T10%3A00%3A00.000Z");
  });

  it("appends the preview token for non-live pages so drafts can load in the iframe", () => {
    expect(
      buildCustomPageRawUrl({
        slug: "acme",
        status: "draft",
        customHtmlUpdatedAt: "2026-12-25T10:00:00.000Z",
        previewToken: "abc123",
      })
    ).toBe("/raw/acme?v=2026-12-25T10%3A00%3A00.000Z&preview=abc123");

    expect(buildCustomPageRawUrl({ slug: "acme", status: "draft" })).toBe("/raw/acme");
  });
});

describe("custom HTML metadata helpers", () => {
  it("maps a missing document to empty metadata", () => {
    expect(customHtmlMeta(null)).toEqual({
      hasCustomHtml: false,
      customHtmlSize: 0,
      customHtmlUpdatedAt: null,
    });
  });

  it("strips the relation and exposes metadata on serialized pages", () => {
    const serialized = withCustomHtmlMeta({
      id: "page-1",
      slug: "acme",
      customPageHtml: { sizeBytes: 2048, updatedAt: new Date("2026-12-25T10:00:00.000Z") },
    });
    expect(serialized).toEqual({
      id: "page-1",
      slug: "acme",
      hasCustomHtml: true,
      customHtmlSize: 2048,
      customHtmlUpdatedAt: "2026-12-25T10:00:00.000Z",
    });
    expect("customPageHtml" in serialized).toBe(false);
  });
});
