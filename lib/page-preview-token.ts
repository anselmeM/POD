/**
 * Preview tokens for non-live landing pages (draft / paused / archived).
 *
 * Draft pages must not be readable by anonymous visitors even if they know
 * the slug — the `/p/[slug]` API and `/raw/[slug]` document route both require
 * proof that the caller belongs to the owning workspace. Because custom-page
 * previews load `/raw/[slug]` inside a sandboxed (opaque-origin) iframe where
 * session cookies are unreliable, the authenticated API mints a deterministic
 * HMAC token scoped to one page id and the raw route verifies it.
 *
 * Secret comes from REPORT_TOKEN_SECRET (falling back to BETTER_AUTH_SECRET);
 * fail closed when neither is configured.
 */
import { createHmac, timingSafeEqual } from "node:crypto";

function previewSecret(): string {
  return (process.env.REPORT_TOKEN_SECRET || process.env.BETTER_AUTH_SECRET || "").trim();
}

export function isPagePreviewSigningConfigured(): boolean {
  return Boolean(previewSecret());
}

/** Deterministic HMAC token authorizing preview of one specific landing page. */
export function signPagePreviewToken(pageId: string): string | null {
  const secret = previewSecret();
  if (!secret || !pageId) return null;
  return createHmac("sha256", secret).update(`page-preview:${pageId}`).digest("hex");
}

export function verifyPagePreviewToken(
  pageId: string,
  token: string | null | undefined
): boolean {
  if (!token) return false;
  const expected = signPagePreviewToken(pageId);
  if (!expected) return false;
  const expectedBuf = Buffer.from(expected, "utf8");
  const providedBuf = Buffer.from(token, "utf8");
  if (expectedBuf.length !== providedBuf.length) return false;
  return timingSafeEqual(expectedBuf, providedBuf);
}

/**
 * API-response fields for a landing page: non-live pages get a preview token
 * so authorized workspace members can render draft previews; live pages need
 * none. Returns an empty object when signing isn't configured.
 */
export function pagePreviewFields(page: {
  id: string;
  status?: string | null;
}): { previewToken?: string } {
  if (page.status === "live") return {};
  const token = signPagePreviewToken(page.id);
  return token ? { previewToken: token } : {};
}
