import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import LandingPage from "@/app/page";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => "/",
}));

describe("Landing page", () => {
  it("shows the internal team entrance (no marketing CTA/pricing)", () => {
    render(<LandingPage />);
    expect(screen.getByText(/Validate client ideas before anyone writes code/i)).toBeTruthy();
    expect(screen.getByText(/FirstMileDev internal/i)).toBeTruthy();
    expect(screen.getAllByText(/Team Sign In/i).length).toBeGreaterThan(0);
    expect(screen.queryByText(/Start a 7-Day Sprint/i)).toBeNull();
    expect(screen.queryByText(/View Pricing/i)).toBeNull();
  });
});
