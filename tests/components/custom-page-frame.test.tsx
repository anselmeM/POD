import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import type { LandingPage } from "@/lib/types";

vi.mock("@/app/p/[slug]/templates/IntentModal", () => ({
  IntentModal: ({ isOpen }: { isOpen: boolean }) =>
    isOpen
      ? React.createElement("div", { "data-testid": "intent-modal" }, "Intent modal")
      : null,
}));

import { CustomPageFrame } from "@/app/p/[slug]/CustomPageFrame";

const basePage: LandingPage = {
  id: "page-1",
  projectId: "proj-1",
  name: "Acme Landing",
  template: "custom",
  headline: "Acme",
  subheadline: "",
  cta: "Get early access",
  positioning: "",
  status: "live",
  slug: "acme-landing",
  variantId: "var-1",
  hasCustomHtml: true,
  customHtmlSize: 1024,
  customHtmlUpdatedAt: "2026-12-25T10:00:00.000Z",
  visitors: 0,
  conversions: 0,
  bounceRate: 0,
  avgTimeOnPage: 0,
  conversionRate: 0,
  createdAt: "2026-12-25T09:00:00.000Z",
  updatedAt: "2026-12-25T10:00:00.000Z",
};

function sendFromFrame(iframe: HTMLIFrameElement, data: unknown) {
  window.dispatchEvent(
    new MessageEvent("message", {
      data,
      source: iframe.contentWindow as unknown as MessageEventSource,
    })
  );
}

function trackCalls(fetchMock: ReturnType<typeof vi.fn>) {
  return fetchMock.mock.calls
    .filter(([url]) => url === "/api/track")
    .map(([, init]) => JSON.parse((init as RequestInit).body as string));
}

/** In-memory Storage stand-in (jsdom's localStorage isn't exposed in this setup). */
function makeStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (key: string) => (store.has(key) ? store.get(key)! : null),
    key: (index: number) => Array.from(store.keys())[index] ?? null,
    removeItem: (key: string) => {
      store.delete(key);
    },
    setItem: (key: string, value: string) => {
      store.set(key, String(value));
    },
  };
}

describe("CustomPageFrame", () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    const local = makeStorage();
    const session = makeStorage();
    local.setItem("pod_vid", "vis-test-123");
    session.setItem(
      "pod_tracking_params",
      JSON.stringify({ utm_source: "linkedin", utm_campaign: "launch" })
    );
    vi.stubGlobal("localStorage", local);
    vi.stubGlobal("sessionStorage", session);
    fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({}) });
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("renders the stored HTML in a sandboxed iframe without same-origin access", () => {
    render(<CustomPageFrame page={basePage} />);
    const iframe = screen.getByTitle("Acme Landing") as HTMLIFrameElement;
    expect(iframe.getAttribute("src")).toBe(
      "/raw/acme-landing?v=2026-12-25T10%3A00%3A00.000Z"
    );
    const sandbox = iframe.getAttribute("sandbox") || "";
    expect(sandbox).toContain("allow-scripts");
    expect(sandbox).not.toContain("allow-same-origin");
  });

  it("shows an empty state when no custom HTML has been uploaded", () => {
    render(<CustomPageFrame page={{ ...basePage, hasCustomHtml: false }} />);
    expect(screen.getByText("Custom HTML not uploaded yet")).toBeTruthy();
    expect(screen.queryByTitle("Acme Landing")).toBeNull();
  });

  it("tracks a CTA click from the iframe and opens the intent modal", async () => {
    render(<CustomPageFrame page={basePage} />);
    const iframe = screen.getByTitle("Acme Landing") as HTMLIFrameElement;

    // Messages from another source must be ignored.
    window.dispatchEvent(
      new MessageEvent("message", {
        data: { source: "pod-custom-page", type: "cta", label: "Spoofed" },
        source: window as unknown as MessageEventSource,
      })
    );
    expect(fetchMock).not.toHaveBeenCalled();

    sendFromFrame(iframe, { source: "pod-custom-page", type: "cta", label: "Get started" });

    expect(await screen.findByTestId("intent-modal")).toBeTruthy();
    await waitFor(() => expect(trackCalls(fetchMock)).toHaveLength(1));
    const [payload] = trackCalls(fetchMock);
    expect(payload).toMatchObject({
      slug: "acme-landing",
      variantId: "var-1",
      eventType: "cta_click",
      visitorId: "vis-test-123",
      metadata: {
        cta: "Get started",
        utm_source: "linkedin",
        utm_campaign: "launch",
      },
    });
  });

  it("tracks scroll-depth messages once per threshold and ignores invalid depths", async () => {
    render(<CustomPageFrame page={basePage} />);
    const iframe = screen.getByTitle("Acme Landing") as HTMLIFrameElement;

    sendFromFrame(iframe, { source: "pod-custom-page", type: "scroll", depth: 50 });
    sendFromFrame(iframe, { source: "pod-custom-page", type: "scroll", depth: 50 });
    sendFromFrame(iframe, { source: "pod-custom-page", type: "scroll", depth: 42 });
    sendFromFrame(iframe, { source: "pod-custom-page", type: "scroll", depth: 75 });

    await waitFor(() => expect(trackCalls(fetchMock)).toHaveLength(2));
    const payloads = trackCalls(fetchMock);
    expect(payloads.map((p) => p.eventType)).toEqual(["scroll_50", "scroll_75"]);
    expect(payloads[0]).toMatchObject({
      slug: "acme-landing",
      visitorId: "vis-test-123",
      metadata: { depth: 50, utm_source: "linkedin" },
    });
  });
});
