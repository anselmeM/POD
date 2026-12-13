import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { ApiError, apiFetch, apiGet, apiSend } from "@/lib/api-client";

function response(body: unknown, ok = true, status = 200): Response {
  return {
    ok,
    status,
    text: async () => (typeof body === "string" ? body : JSON.stringify(body)),
  } as Response;
}

describe("lib/api-client", () => {
  const originalFetch = globalThis.fetch;
  const fetchMock = vi.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => {
    vi.stubGlobal("fetch", originalFetch);
  });

  it("parses a JSON success response", async () => {
    fetchMock.mockResolvedValue(response({ data: [{ id: "p1" }] }));
    const json = await apiGet<{ data: { id: string }[] }>("/api/portfolio");
    expect(json.data[0].id).toBe("p1");
  });

  it("sets Content-Type only when a body is sent", async () => {
    fetchMock.mockResolvedValue(response({ ok: true }));
    await apiSend("/api/projects", "PATCH", { stage: "paid" });
    const init = fetchMock.mock.calls[0][1] as RequestInit;
    expect(new Headers(init.headers).get("Content-Type")).toBe("application/json");
    expect(init.body).toBe(JSON.stringify({ stage: "paid" }));

    fetchMock.mockClear();
    await apiSend("/api/projects/x", "DELETE");
    const deleteInit = fetchMock.mock.calls[0][1] as RequestInit;
    expect(new Headers(deleteInit.headers).has("Content-Type")).toBe(false);
    expect(deleteInit.body).toBeUndefined();
  });

  it("throws ApiError with the server's error message", async () => {
    fetchMock.mockResolvedValue(response({ error: "Project not found" }, false, 404));
    await expect(apiGet("/api/projects/x")).rejects.toMatchObject({
      name: "ApiError",
      message: "Project not found",
      status: 404,
    });
  });

  it("falls back to a status message for non-JSON failures", async () => {
    fetchMock.mockResolvedValue(response("Bad gateway", false, 502));
    await expect(apiGet("/api/x")).rejects.toMatchObject({
      message: "Request failed (502)",
      status: 502,
    });
  });

  it("returns null for empty success bodies (204)", async () => {
    fetchMock.mockResolvedValue({ ok: true, status: 204, text: async () => "" } as Response);
    await expect(apiFetch("/api/report/x/view", { method: "POST" })).resolves.toBeNull();
  });

  it("wraps network failures in ApiError with status 0", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
    const error = (await apiGet("/api/x").catch((e) => e)) as ApiError;
    expect(error).toBeInstanceOf(ApiError);
    expect(error.status).toBe(0);
    expect(error.message).toBe("Failed to fetch");
  });
});
