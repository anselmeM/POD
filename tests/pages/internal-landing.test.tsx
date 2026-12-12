import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import LandingPage from "@/app/page";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => "/",
}));

function setEnv(key: string, value: string | undefined) {
  const env = process.env as Record<string, string | undefined>;
  if (value === undefined) delete env[key];
  else env[key] = value;
}

describe("Landing page internal variant", () => {
  const origMode = process.env.INTERNAL_MODE;
  const origPublic = process.env.NEXT_PUBLIC_INTERNAL_MODE;

  afterEach(() => {
    setEnv("INTERNAL_MODE", origMode);
    setEnv("NEXT_PUBLIC_INTERNAL_MODE", origPublic);
  });

  it("shows the internal team entrance in internal mode (no marketing CTA/pricing)", () => {
    setEnv("INTERNAL_MODE", "1");
    setEnv("NEXT_PUBLIC_INTERNAL_MODE", "1");
    render(<LandingPage />);
    expect(screen.getByText(/Validate client ideas before anyone writes code/i)).toBeTruthy();
    expect(screen.getByText(/FirstMileDev internal/i)).toBeTruthy();
    expect(screen.getAllByText(/Team Sign In/i).length).toBeGreaterThan(0);
    expect(screen.queryByText(/Start a 7-Day Sprint/i)).toBeNull();
    expect(screen.queryByText(/View Pricing/i)).toBeNull();
  });
});
