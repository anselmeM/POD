import { describe, it, expect } from "vitest";
import { PLAN_CATALOG, formatPlanPrice } from "@/lib/plan-catalog";
import { PRICE_MAP } from "@/lib/stripe";
import { PRICING_TIERS, NAV_ITEMS } from "@/lib/constants";

describe("Plan catalog single-source pricing (W5)", () => {
  it("PRICE_MAP amounts derive from PLAN_CATALOG for every plan", () => {
    for (const key of Object.keys(PLAN_CATALOG) as Array<keyof typeof PLAN_CATALOG>) {
      const entry = PLAN_CATALOG[key];
      expect(PRICE_MAP[key]).toBeDefined();
      expect(PRICE_MAP[key].amount).toBe(entry.amountCents);
      expect(PRICE_MAP[key].name).toBe(entry.name);
      expect(PRICE_MAP[key].mode).toBe(entry.mode);
    }
  });

  it("marketing tiers display the exact catalog prices (no 'Custom'/drift)", () => {
    for (const tier of PRICING_TIERS) {
      const entry = PLAN_CATALOG[tier.planKey];
      expect(tier.price).toBe(formatPlanPrice(entry));
      expect(tier.price).not.toBe("Custom");
      expect(tier.period).toBe(entry.periodLabel);
      expect(tier.features.length).toBeGreaterThan(0);
    }
    const studio = PRICING_TIERS.find((t) => t.planKey === "studio");
    expect(studio?.price).toBe("$999");
    expect(studio?.features.join(" ")).not.toMatch(/FirstMileDevs|Portfolio dashboard/i);
  });

  it("formats prices with thousands separators", () => {
    expect(formatPlanPrice(PLAN_CATALOG.sprint)).toBe("$2,500");
    expect(formatPlanPrice(PLAN_CATALOG["self-serve"])).toBe("$99");
  });

  it("top navigation links all resolve to real routes/anchors (W4)", () => {
    const allowed = new Set(["/#how-it-works", "/#validation-method", "/pricing"]);
    for (const item of NAV_ITEMS) {
      expect(item.href).not.toBe("#");
      expect(allowed.has(item.href)).toBe(true);
    }
  });
});
