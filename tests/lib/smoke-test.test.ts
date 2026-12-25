import { describe, it, expect } from "vitest";
import {
  buildDefaultCta,
  DEFAULT_PRICE_ANCHOR_DOLLARS,
  SPRINT_LENGTH_MS,
} from "@/lib/smoke-test";

describe("lib/smoke-test", () => {
  it("builds paid CTAs from the monthly price", () => {
    expect(buildDefaultCta({ offerType: "paid", priceDollars: "99" })).toBe(
      "Get Early Access ($99/mo)"
    );
    expect(buildDefaultCta({ offerType: "paid", priceDollars: "" })).toBe(
      `Get Early Access ($${DEFAULT_PRICE_ANCHOR_DOLLARS}/mo)`
    );
  });

  it("uses a fixed CTA for waitlist offers", () => {
    expect(buildDefaultCta({ offerType: "waitlist", priceDollars: "49" })).toBe(
      "Request Founder Access"
    );
  });

  it("defines the sprint as seven days", () => {
    expect(SPRINT_LENGTH_MS).toBe(7 * 24 * 60 * 60 * 1000);
  });
});
