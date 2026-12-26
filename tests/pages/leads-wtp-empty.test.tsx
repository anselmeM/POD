import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import LeadsPage from "@/app/dashboard/leads/page";

describe("Demand hub — WTP empty state", () => {
  beforeEach(() => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation((url: string) => {
        if (url.includes("/api/signals/survey")) {
          return Promise.resolve({
            ok: true,
            json: () =>
              Promise.resolve({
                success: true,
                data: {
                  totalResponses: 0,
                  avgAcceptablePrice: null,
                  problemDistribution: [],
                  priceElasticity: [],
                  recentResponses: [],
                },
              }),
          });
        }
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ data: [] }),
        });
      })
    );
  });

  it("shows no invented average price or tier placeholders when no survey answers exist", async () => {
    const { container } = render(<LeadsPage />);
    fireEvent.click(screen.getByRole("button", { name: /Live Telemetry/i }));

    await waitFor(() => {
      expect(screen.getByText("No pricing responses yet.")).toBeInTheDocument();
    });

    expect(screen.queryByText(/Starter \(\$19\/mo\)/)).toBeNull();
    expect(screen.queryByText(/Pro \(\$49\/mo\)/)).toBeNull();
    expect(screen.queryByText(/Growth \(\$99\/mo\)/)).toBeNull();
    expect(screen.queryByText(/\$49/)).toBeNull();
    expect(container.textContent).toContain("—");
  });
});
