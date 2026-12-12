import { describe, it, expect, afterEach } from "vitest";
import { arePreorderDepositsLive, isPreorderAvailableInThisEnv } from "@/lib/stripe";

function setEnv(key: string, value: string | undefined) {
  const env = process.env as Record<string, string | undefined>;
  if (value === undefined) delete env[key];
  else env[key] = value;
}

describe("preorder deposit availability (fake-money guard)", () => {
  const origKey = process.env.STRIPE_SECRET_KEY;
  const origNodeEnv = process.env.NODE_ENV;

  afterEach(() => {
    setEnv("STRIPE_SECRET_KEY", origKey);
    setEnv("NODE_ENV", origNodeEnv);
  });

  it("is unavailable without a key", () => {
    setEnv("STRIPE_SECRET_KEY", undefined);
    setEnv("NODE_ENV", "production");
    expect(arePreorderDepositsLive()).toBe(false);
    expect(isPreorderAvailableInThisEnv()).toBe(false);
  });

  it("refuses test keys in production (prevents fake paid evidence)", () => {
    setEnv("NODE_ENV", "production");
    setEnv("STRIPE_SECRET_KEY", "sk_test_abc123");
    expect(arePreorderDepositsLive()).toBe(false);
    expect(isPreorderAvailableInThisEnv()).toBe(false);
  });

  it("allows live keys in production", () => {
    setEnv("NODE_ENV", "production");
    setEnv("STRIPE_SECRET_KEY", "sk_live_abc123");
    expect(arePreorderDepositsLive()).toBe(true);
    expect(isPreorderAvailableInThisEnv()).toBe(true);
  });

  it("allows the local mock flow in development", () => {
    setEnv("NODE_ENV", "development");
    setEnv("STRIPE_SECRET_KEY", "sk_test_abc123");
    expect(isPreorderAvailableInThisEnv()).toBe(true);
  });
});
