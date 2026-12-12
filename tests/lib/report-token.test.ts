import { describe, it, expect, beforeEach, afterEach } from "vitest";
import {
  createReportToken,
  verifyReportToken,
  isReportSigningConfigured,
} from "@/lib/report-token";

function setEnv(key: string, value: string | undefined) {
  const env = process.env as Record<string, string | undefined>;
  if (value === undefined) delete env[key];
  else env[key] = value;
}

describe("lib/report-token — signed expiring client report links", () => {
  const SECRET = "test-report-secret-0123456789";

  beforeEach(() => setEnv("REPORT_TOKEN_SECRET", SECRET));
  afterEach(() => setEnv("REPORT_TOKEN_SECRET", undefined));

  it("fails closed when the secret is not configured", () => {
    setEnv("REPORT_TOKEN_SECRET", undefined);
    expect(isReportSigningConfigured()).toBe(false);
    expect(createReportToken("proj-1")).toBeNull();
    expect(verifyReportToken("anything.anything")).toBeNull();
  });

  it("round-trips a token to the project id", () => {
    const token = createReportToken("proj-1");
    expect(token).toBeTypeOf("string");
    const verified = verifyReportToken(token);
    expect(verified?.projectId).toBe("proj-1");
    expect(verified?.version).toBe(0);
    expect(verified?.expiresAt.getTime()).toBeGreaterThan(Date.now());
  });

  it("binds a token to a report version (revocation)", () => {
    const verified = verifyReportToken(createReportToken("proj-1", 30, 4));
    expect(verified?.version).toBe(4);
  });

  it("rejects tampered payloads and signatures", () => {
    const token = createReportToken("proj-1")!;
    const [payload, sig] = token.split(".");
    // Swap project id inside payload (re-encoded, signature unchanged)
    const forgedPayload = Buffer.from(JSON.stringify({ p: "proj-OTHER", exp: 9999999999 }))
      .toString("base64")
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");
    expect(verifyReportToken(`${forgedPayload}.${sig}`)).toBeNull();
    // Flip a signature character
    const flipped = sig.slice(0, -1) + (sig.endsWith("A") ? "B" : "A");
    expect(verifyReportToken(`${payload}.${flipped}`)).toBeNull();
    expect(verifyReportToken("not-a-token")).toBeNull();
    expect(verifyReportToken(undefined)).toBeNull();
  });

  it("rejects expired tokens", () => {
    const token = createReportToken("proj-1", -1)!;
    expect(verifyReportToken(token)).toBeNull();
  });

  it("rejects tokens signed with a different secret", () => {
    const token = createReportToken("proj-1")!;
    setEnv("REPORT_TOKEN_SECRET", "a-different-secret");
    expect(verifyReportToken(token)).toBeNull();
  });
});
