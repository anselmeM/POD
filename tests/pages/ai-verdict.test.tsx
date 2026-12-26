import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import AIAnalystPage from "@/app/dashboard/ai-analyst/page";

// Mock next/navigation
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: vi.fn(), back: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/dashboard",
}));

describe("AI Verdict & Analyst page", () => {
  beforeEach(() => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation((url: string) => {
        if (url.includes("/api/projects")) {
          return Promise.resolve({
            ok: true,
            json: () =>
              Promise.resolve({
                data: [
                  {
                    id: "proj-001",
                    name: "Acme Workflow AI",
                    status: "testing",
                  },
                ],
              }),
          });
        }
        if (url.includes("/api/experiments")) {
          return Promise.resolve({
            ok: true,
            json: () =>
              Promise.resolve({
                data: [
                  {
                    id: "exp-001",
                    name: "Smoke Test 1",
                    traffic: 1200,
                    conversions: 140,
                    highIntentActions: 80,
                  },
                ],
              }),
          });
        }
        if (url.includes("/api/insights")) {
          return Promise.resolve({
            ok: true,
            json: () =>
              Promise.resolve({
                data: [
                  {
                    id: "ins-001",
                    title: "High Conversion on LinkedIn",
                    content: "Audience shows 8.4% conversion.",
                    confidence: 90,
                    type: "demand",
                  },
                ],
              }),
          });
        }
        if (url.includes("/api/ai/conversations")) {
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve({ data: [] }),
          });
        }
        if (url.includes("/api/signals")) {
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve({ data: [] }),
          });
        }
        if (url.includes("/api/funnel")) {
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve({ data: [] }),
          });
        }
        if (url.includes("/api/landing-pages")) {
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve({ data: [] }),
          });
        }
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ data: [] }),
        });
      })
    );
  });

  it("renders the Hero Decision Verdict banner computed from real fixture data (no fabricated fallbacks)", async () => {
    render(<AIAnalystPage />);
    await waitFor(() => {
      expect(screen.getByText(/AI Verdict & Analyst/i)).toBeTruthy();
      // Fixture: 1200 visitors / 140 conv / 80 high-intent, 0 leads fetched →
      // shared scorer = 35 (sample) + 25 (conv) + ~21 (intent) + 0 ≈ 81 → GO
      expect(screen.getByText(/GO — Statistically Validated Market Demand/i)).toBeTruthy();
      expect(screen.getByText(/Export Executive Brief/i)).toBeTruthy();
      expect(screen.getByText(/1-Click Executive Brief/i)).toBeTruthy();
      expect(screen.getByText(/0 waitlist signups · 1200 visitors/i)).toBeTruthy();
      expect(screen.queryByText(/Optimal Conversion Elasticity/i)).toBeNull();
      expect(screen.queryByText(/Live Model Active/i)).toBeNull();
      expect(screen.queryByText(/Benchmark: 3\.5%/i)).toBeNull();
      expect(screen.queryByText(/Investor Brief/i)).toBeNull();
    });
  });
});
