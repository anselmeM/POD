// ============================================================
// Proof of Demand — Brand Constants & Design Tokens
// ============================================================

import { PLAN_CATALOG, formatPlanPrice, type PlanKey } from "@/lib/plan-catalog";

export const BRAND = {
  name: "Proof of Demand",
  shortName: "PoD",
  productName: "PoD Engine",
  tagline: "Prove demand before you build.",
  description:
    "AI-powered demand validation for founders who want evidence—not opinions—before spending months building a product.",
  url: "https://proofofdemand.dev",
  firstMileDevs: "FirstMileDevs",
} as const;

export const NAV_ITEMS = [
  { label: "How It Works", href: "/#how-it-works" },
  { label: "Validation Method", href: "/#validation-method" },
  { label: "Pricing", href: "/pricing" },
  { label: "For Startup Studios", href: "/pricing" },
] as const;

// Prices/names/periods derive from the shared plan catalog (lib/plan-catalog)
// — the same amounts Stripe charges. Feature lists mirror the entitlements
// in lib/plan-limits.ts (enforced quotas) as shown on the Billing page.

export interface PricingTier {
  planKey: PlanKey;
  name: string;
  price: string;
  period: string;
  description: string;
  features: string[];
  cta: string;
  highlighted: boolean;
}

export const PRICING_TIERS: PricingTier[] = [
  {
    planKey: "sprint",
    name: PLAN_CATALOG.sprint.name,
    price: formatPlanPrice(PLAN_CATALOG.sprint),
    period: PLAN_CATALOG.sprint.periodLabel,
    description: "For founders who want hands-on validation.",
    features: [
      "10 active experiments",
      "25 landing pages",
      "Hands-on paid ad campaign setup",
      "Weekly sprint review call with founder",
      "Executive validation debrief & PDF",
      "AI analyst & validation report",
    ],
    cta: "Book a Sprint",
    highlighted: false,
  },
  {
    planKey: "self-serve",
    name: PLAN_CATALOG["self-serve"].name,
    price: formatPlanPrice(PLAN_CATALOG["self-serve"]),
    period: PLAN_CATALOG["self-serve"].periodLabel,
    description: "For founders running their own experiments.",
    features: [
      "5 active experiments",
      "15 landing pages",
      "5 team seats",
      "AI Verdict Engine & WTP elasticity",
      "Real-time webhook dispatch (Zapier/Slack)",
      "1-Click CSV lead exports",
    ],
    cta: "Start Building",
    highlighted: true,
  },
  {
    planKey: "studio",
    name: PLAN_CATALOG.studio.name,
    price: formatPlanPrice(PLAN_CATALOG.studio),
    period: PLAN_CATALOG.studio.periodLabel,
    description: "For venture builders validating multiple concepts.",
    features: [
      "50 active experiments",
      "100 landing pages",
      "20 team seats",
      "Batch AI experiment generator",
      "Multi-tenant studio dashboard",
      "Dedicated priority API access",
    ],
    cta: "Upgrade to Studio",
    highlighted: false,
  },
];

