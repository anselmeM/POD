import { describe, it, expect, vi, afterEach } from "vitest";
import {
  isPagePreviewSigningConfigured,
  pagePreviewFields,
  signPagePreviewToken,
  verifyPagePreviewToken,
} from "@/lib/page-preview-token";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("page preview tokens", () => {
  it("fails closed when no signing secret is configured", () => {
    vi.stubEnv("REPORT_TOKEN_SECRET", "");
    vi.stubEnv("BETTER_AUTH_SECRET", "");
    expect(isPagePreviewSigningConfigured()).toBe(false);
    expect(signPagePreviewToken("page-1")).toBeNull();
    expect(verifyPagePreviewToken("page-1", "anything")).toBe(false);
    expect(pagePreviewFields({ id: "page-1", status: "draft" })).toEqual({});
  });

  it("signs and verifies a token scoped to one page", () => {
    vi.stubEnv("REPORT_TOKEN_SECRET", "secret-a");
    const token = signPagePreviewToken("page-1");
    expect(token).toMatch(/^[0-9a-f]{64}$/);
    expect(verifyPagePreviewToken("page-1", token)).toBe(true);
    expect(verifyPagePreviewToken("page-2", token)).toBe(false);
    expect(verifyPagePreviewToken("page-1", `${token}x`)).toBe(false);
    expect(verifyPagePreviewToken("page-1", null)).toBe(false);
  });

  it("falls back to BETTER_AUTH_SECRET when REPORT_TOKEN_SECRET is unset", () => {
    vi.stubEnv("REPORT_TOKEN_SECRET", "");
    vi.stubEnv("BETTER_AUTH_SECRET", "auth-secret");
    const token = signPagePreviewToken("page-1");
    expect(token).toBeTruthy();
    expect(verifyPagePreviewToken("page-1", token)).toBe(true);
  });

  it("only exposes preview tokens for non-live pages", () => {
    vi.stubEnv("REPORT_TOKEN_SECRET", "secret-a");
    expect(pagePreviewFields({ id: "page-1", status: "live" })).toEqual({});
    const draft = pagePreviewFields({ id: "page-1", status: "draft" });
    expect(draft.previewToken).toBeTruthy();
    expect(verifyPagePreviewToken("page-1", draft.previewToken)).toBe(true);
    expect(pagePreviewFields({ id: "page-1", status: "paused" }).previewToken).toBeTruthy();
  });
});
