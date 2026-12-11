import { describe, it, expect, afterEach } from "vitest";
import { render, screen } from "@testing-library/react";
import SignUpPage from "@/app/sign-up/[[...sign-up]]/page";

function setEnv(key: string, value: string | undefined) {
  const env = process.env as Record<string, string | undefined>;
  if (value === undefined) delete env[key];
  else env[key] = value;
}

describe("Sign-up page internal-mode guard (Phase 0)", () => {
  const originalInternal = process.env.INTERNAL_MODE;
  const originalPublic = process.env.NEXT_PUBLIC_INTERNAL_MODE;

  afterEach(() => {
    setEnv("INTERNAL_MODE", originalInternal);
    setEnv("NEXT_PUBLIC_INTERNAL_MODE", originalPublic);
  });

  it("renders the Clerk sign-up form in external mode", () => {
    setEnv("INTERNAL_MODE", undefined);
    setEnv("NEXT_PUBLIC_INTERNAL_MODE", undefined);
    render(<SignUpPage />);
    expect(screen.getByTestId("clerk-sign-up")).toBeTruthy();
    expect(screen.queryByText(/Internal tool/i)).toBeNull();
  });

  it("closes public sign-up with an internal notice when INTERNAL_MODE=1", () => {
    setEnv("INTERNAL_MODE", "1");
    setEnv("NEXT_PUBLIC_INTERNAL_MODE", undefined);
    render(<SignUpPage />);
    expect(screen.getByText(/Internal tool/i)).toBeTruthy();
    expect(screen.getByText(/public sign-up is disabled/i)).toBeTruthy();
    expect(screen.getByText(/Team Sign In/i)).toBeTruthy();
    expect(screen.queryByTestId("clerk-sign-up")).toBeNull();
  });
});
