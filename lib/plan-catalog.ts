/**
 * Single source of truth for plan pricing data (W5).
 *
 * Pure data with zero imports so it is safe to use from client components
 * (marketing/pricing/billing) and the server (Stripe PRICE_MAP) alike.
 * Amounts here are canonical: Stripe checkout charges from these values,
 * and every display surface derives its prices from the same entries —
 * previously three hardcoded copies drifted (e.g. Studio "Custom" on the
 * pricing page vs $999/mo at checkout).
 */

export interface PlanCatalogEntry {
  key: string;
  name: string;
  /** Amount in smallest currency unit (cents) */
  amountCents: number;
  currency: string;
  interval?: "month" | "year";
  /** Display suffix, e.g. "/month" or "/week" */
  periodLabel: string;
  mode: "subscription" | "payment";
  description: string;
}

export const PLAN_CATALOG: Record<"self-serve" | "studio" | "sprint", PlanCatalogEntry> = {
  "self-serve": {
    key: "self-serve",
    name: "Self-Serve",
    amountCents: 9900,
    currency: "usd",
    interval: "month",
    periodLabel: "/month",
    mode: "subscription",
    description: "For founders running their own continuous demand experiments.",
  },
  studio: {
    key: "studio",
    name: "Startup Studio",
    amountCents: 99900,
    currency: "usd",
    interval: "month",
    periodLabel: "/month",
    mode: "subscription",
    description: "For venture builders validating multiple concepts simultaneously.",
  },
  sprint: {
    key: "sprint",
    name: "Validation Sprint",
    amountCents: 250000,
    currency: "usd",
    periodLabel: "/week",
    mode: "payment",
    description: "Hands-on high-conviction 1-week validation sprint with expert review.",
  },
};

export type PlanKey = keyof typeof PLAN_CATALOG;

export function formatPlanPrice(entry: PlanCatalogEntry): string {
  return `$${(entry.amountCents / 100).toLocaleString("en-US")}`;
}
