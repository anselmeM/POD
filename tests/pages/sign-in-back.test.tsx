import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import SignInPage from "@/app/sign-in/[[...sign-in]]/page";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => "/sign-in",
  useSearchParams: () => new URLSearchParams(),
}));

describe("Sign-in screen", () => {
  it("shows a back link to the landing page", () => {
    render(<SignInPage />);
    const back = screen.getByRole("link", { name: /back/i });
    expect(back.getAttribute("href")).toBe("/");
  });
});
