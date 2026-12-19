import { describe, it, expect } from "vitest";
import {
  parseApiResponse,
  requireApiData,
  QuotaExceededError,
} from "@/lib/api-response";

describe("lib/api-response", () => {
  it("returns parsed JSON for a successful response", async () => {
    const res = new Response(JSON.stringify({ data: { id: "abc" } }), { status: 201 });
    const result = await parseApiResponse<{ data: { id: string } }>(res, "create thing");
    expect(result).toEqual({ ok: true, status: 201, data: { data: { id: "abc" } } });
  });

  it("accepts an empty successful body", async () => {
    const result = await parseApiResponse(new Response("", { status: 200 }), "load");
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.data).toBeNull();
  });

  it("turns an HTML error body into a readable error instead of throwing", async () => {
    const res = new Response("<html><body>Bad gateway</body></html>", {
      status: 502,
      statusText: "Bad Gateway",
    });
    const result = await parseApiResponse(res, "create page");
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.status).toBe(502);
      expect(result.error).toContain("non-JSON (502)");
      expect(result.error).toContain("Bad gateway");
      expect(result.error).not.toContain("<html>");
    }
  });

  it("surfaces quota metadata from 402 responses", async () => {
    const res = new Response(
      JSON.stringify({
        error: "Limit reached",
        upgradeRequired: true,
        current: 3,
        limit: 3,
      }),
      { status: 402 }
    );
    const result = await parseApiResponse(res, "create experiment");
    expect(result).toMatchObject({
      ok: false,
      status: 402,
      error: "Limit reached",
      upgradeRequired: true,
      current: 3,
      limit: 3,
    });
  });

  it("reports a network read failure with status 0", async () => {
    const broken = {
      status: 0,
      text: () => Promise.reject(new Error("socket closed")),
    } as unknown as Response;
    const result = await parseApiResponse(broken, "create project");
    expect(result).toMatchObject({ ok: false, status: 0, error: expect.stringContaining("Network error") });
  });

  it("requireApiData throws QuotaExceededError with the resource for 402s", () => {
    const result = {
      ok: false as const,
      status: 402,
      error: "Limit reached",
      current: 2,
      limit: 2,
    };
    expect(() => requireApiData(result, "landingPages")).toThrow(QuotaExceededError);
    try {
      requireApiData(result, "landingPages");
    } catch (err) {
      expect((err as QuotaExceededError).detail).toEqual({
        current: 2,
        limit: 2,
        message: "Limit reached",
        resource: "landingPages",
      });
    }
  });

  it("requireApiData throws a plain Error when no quota resource is relevant", () => {
    const result = { ok: false as const, status: 402, error: "Limit reached" };
    expect(() => requireApiData(result)).toThrowError("Limit reached");
    try {
      requireApiData(result);
    } catch (err) {
      expect(err).not.toBeInstanceOf(QuotaExceededError);
    }
  });

  it("requireApiData returns the payload on success", () => {
    expect(requireApiData({ ok: true, status: 200, data: { id: "x" } })).toEqual({ id: "x" });
  });
});
