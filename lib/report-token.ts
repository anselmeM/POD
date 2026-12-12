/**
 * Signed, expiring client-report tokens (Phase 4).
 *
 * Token format: base64url(JSON payload) + "." + base64url(HMAC-SHA256(payloadB64))
 * Payload: { p: projectId, exp: epochSeconds, v: reportTokenVersion }
 *
 * The version ties a link to a point in time: rotating Project.reportTokenVersion
 * revokes every previously shared link (buildClientReport rejects mismatches).
 *
 * - Secret comes from REPORT_TOKEN_SECRET (required; fail closed when unset).
 * - Verification is constant-time on the signature and rejects expired tokens.
 * - Tokens are read-only capabilities for /r/<token> and expose aggregates
 *   only (no lead PII) — see lib/report-data.ts.
 */
import { createHmac, timingSafeEqual } from "node:crypto";

const DEFAULT_TTL_DAYS = 30;

function b64url(input: Buffer | string): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function fromB64url(input: string): Buffer {
  const padded = input.replace(/-/g, "+").replace(/_/g, "/");
  const pad = padded.length % 4 === 0 ? "" : "=".repeat(4 - (padded.length % 4));
  return Buffer.from(padded + pad, "base64");
}

function sign(payloadB64: string, secret: string): string {
  return b64url(createHmac("sha256", secret).update(payloadB64).digest());
}

export function isReportSigningConfigured(): boolean {
  return Boolean((process.env.REPORT_TOKEN_SECRET || "").trim());
}

export function createReportToken(
  projectId: string,
  ttlDays: number = DEFAULT_TTL_DAYS,
  version: number = 0
): string | null {
  const secret = (process.env.REPORT_TOKEN_SECRET || "").trim();
  if (!secret || !projectId) return null;

  const exp = Math.floor(Date.now() / 1000) + Math.round(ttlDays * 24 * 60 * 60);
  const payloadB64 = b64url(JSON.stringify({ p: projectId, exp, v: Math.max(0, Math.floor(version)) }));
  return `${payloadB64}.${sign(payloadB64, secret)}`;
}

export interface ReportTokenPayload {
  projectId: string;
  expiresAt: Date;
  /** Project.reportTokenVersion at mint time; mismatches are revoked links. */
  version: number;
}

export function verifyReportToken(token: string | undefined | null): ReportTokenPayload | null {
  const secret = (process.env.REPORT_TOKEN_SECRET || "").trim();
  if (!secret || !token) return null;

  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payloadB64, signature] = parts;

  const expected = Buffer.from(sign(payloadB64, secret));
  const provided = Buffer.from(signature);
  if (expected.length !== provided.length || !timingSafeEqual(expected, provided)) {
    return null;
  }

  try {
    const payload = JSON.parse(fromB64url(payloadB64).toString("utf8")) as {
      p?: unknown;
      exp?: unknown;
      v?: unknown;
    };
    if (typeof payload.p !== "string" || !payload.p) return null;
    if (typeof payload.exp !== "number") return null;
    if (payload.v !== undefined && typeof payload.v !== "number") return null;
    if (Math.floor(Date.now() / 1000) >= payload.exp) return null;
    return {
      projectId: payload.p,
      expiresAt: new Date(payload.exp * 1000),
      // Tokens minted before versioning carry no `v` and map to version 0.
      version: payload.v === undefined ? 0 : Math.max(0, Math.floor(payload.v)),
    };
  } catch {
    return null;
  }
}
