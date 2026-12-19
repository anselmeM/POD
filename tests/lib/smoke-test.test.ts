import { describe, it, expect } from "vitest";
import {
  buildDefaultCta,
  DEFAULT_DEPOSIT_DOLLARS,
  DEFAULT_PRICE_ANCHOR_DOLLARS,
  SPRINT_LENGTH_MS,
} from "@/lib/smoke-test";

describe("lib/smoke-test", () => {
  it("builds deposit CTAs with the entered amount", () => {
    expect(
      buildDefaultCta({ offerType: "deposit", depositDollars: "50", priceDollars: "49" })
    ).toBe("Reserve Founder Spot ($50)");
  });

  it("falls back to the default deposit when the amount is blank", () => {
    expect(
      buildDefaultCta({ offerType: "deposit", depositDollars: "", priceDollars: "49" })
    ).toBe(`Reserve Founder Spot ($${DEFAULT_DEPOSIT_DOLLARS})`);
  });

  it("builds paid CTAs from the monthly price", () => {
    expect(
      buildDefaultCta({ offerType: "paid", depositDollars: "20", priceDollars: "99" })
    ).toBe("Get Early Access ($99/mo)");
    expect(
      buildDefaultCta({ offerType: "paid", depositDollars: "20", priceDollars: "" })
    ).toBe(`Get Early Access ($${DEFAULT_PRICE_ANCHOR_DOLLARS}/mo)`);
  });

  it("uses a fixed CTA for waitlist offers", () => {
    expect(
      buildDefaultCta({ offerType: "waitlist", depositDollars: "20", priceDollars: "49" })
    ).toBe("Request Founder Access");
  });

  it("defines the sprint as seven days", () => {
    expect(SPRINT_LENGTH_MS).toBe(7 * 24 * 60 * 60 * 1000);
  });
});
