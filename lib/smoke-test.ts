/** Commitment model tested by a smoke-test page (no payment processing — both capture intent). */
export type OfferType = "paid" | "waitlist";

export const DEFAULT_PRICE_ANCHOR_DOLLARS = 49;
export const SPRINT_LENGTH_MS = 7 * 24 * 60 * 60 * 1000;

export interface DefaultCtaInput {
  offerType: OfferType;
  priceDollars: string | number;
}

/** Default button label for an offer model; users can override it inline. */
export function buildDefaultCta({
  offerType,
  priceDollars,
}: DefaultCtaInput): string {
  if (offerType === "paid") {
    return `Get Early Access ($${priceDollars || DEFAULT_PRICE_ANCHOR_DOLLARS}/mo)`;
  }
  return "Request Founder Access";
}

/** Result of publishing a smoke test: the two variant page slugs. */
export interface LaunchedSmokeTest {
  slug: string;
  slugB: string;
  experimentId: string;
  name: string;
}
