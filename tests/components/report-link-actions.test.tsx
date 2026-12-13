import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { ReportLinkActions } from "@/app/dashboard/experiments/[id]/components/report-link-actions";

const URL = "https://pod.example/r/signed-token";

function jsonResponse(body: unknown, ok = true, status = 200): Response {
  return {
    ok,
    status,
    text: async () => JSON.stringify(body),
  } as Response;
}

function setClipboard(writeText: (text: string) => Promise<void>) {
  Object.defineProperty(navigator, "clipboard", {
    value: { writeText },
    configurable: true,
  });
}

describe("ReportLinkActions", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse({ url: URL })));
    setClipboard(vi.fn().mockResolvedValue(undefined));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true });
    vi.restoreAllMocks();
  });

  it("mints and copies the report link", async () => {
    render(<ReportLinkActions projectId="proj-1" />);
    fireEvent.click(screen.getByText("Client Report Link"));

    await waitFor(() => expect(screen.getByText("Link copied!")).toBeTruthy());
    const [input, init] = (fetch as unknown as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(String(input)).toContain("/api/internal/report-link?projectId=proj-1");
    expect((init as RequestInit).method).toBe("GET");
  });

  it("shows the URL for manual copying when the clipboard is blocked", async () => {
    setClipboard(vi.fn().mockRejectedValue(new Error("blocked")));
    Object.defineProperty(document, "execCommand", {
      value: vi.fn().mockReturnValue(false),
      configurable: true,
    });

    render(<ReportLinkActions projectId="proj-1" />);
    fireEvent.click(screen.getByText("Client Report Link"));

    const field = await screen.findByLabelText("Client report link");
    expect((field as HTMLInputElement).value).toBe(URL);
    expect(screen.getByText(/clipboard is blocked/)).toBeTruthy();
  });

  it("revokes and reissues after confirmation", async () => {
    const confirm = vi.fn().mockReturnValue(true);
    vi.stubGlobal("confirm", confirm);

    render(<ReportLinkActions projectId="proj-1" />);
    fireEvent.click(screen.getByTitle("Revoke old report links and copy a fresh one"));

    await waitFor(() => expect(confirm).toHaveBeenCalled());
    const call = (fetch as unknown as ReturnType<typeof vi.fn>).mock.calls[0];
    const init = call[1] as RequestInit;
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual({ projectId: "proj-1" });
    await waitFor(() => expect(screen.getByText("Link copied!")).toBeTruthy());
  });

  it("does nothing without a project id", () => {
    render(<ReportLinkActions projectId={null} />);
    fireEvent.click(screen.getByText("Client Report Link"));
    expect(fetch).not.toHaveBeenCalled();
  });
});
