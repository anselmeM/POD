import { describe, it, expect, afterEach } from "vitest";
import { isInternalMode } from "@/lib/internal-mode";

function setEnv(key: string, value: string | undefined) {
  const env = process.env as Record<string, string | undefined>;
  if (value === undefined) delete env[key];
  else env[key] = value;
}

describe("lib/internal-mode — FirstMileDev internal deployment switch", () => {
  const originalInternal = process.env.INTERNAL_MODE;
  const originalPublic = process.env.NEXT_PUBLIC_INTERNAL_MODE;

  afterEach(() => {
    setEnv("INTERNAL_MODE", originalInternal);
    setEnv("NEXT_PUBLIC_INTERNAL_MODE", originalPublic);
  });

  it("defaults to external (public SaaS) mode when unset", () => {
    setEnv("INTERNAL_MODE", undefined);
    setEnv("NEXT_PUBLIC_INTERNAL_MODE", undefined);
    expect(isInternalMode()).toBe(false);
  });

  it("enables internal mode from either var set to '1'", () => {
    setEnv("INTERNAL_MODE", "1");
    setEnv("NEXT_PUBLIC_INTERNAL_MODE", undefined);
    expect(isInternalMode()).toBe(true);

    setEnv("INTERNAL_MODE", undefined);
    setEnv("NEXT_PUBLIC_INTERNAL_MODE", "1");
    expect(isInternalMode()).toBe(true);
  });

  it("only the exact value '1' enables internal mode", () => {
    setEnv("INTERNAL_MODE", "true");
    setEnv("NEXT_PUBLIC_INTERNAL_MODE", "0");
    expect(isInternalMode()).toBe(false);
  });
});
