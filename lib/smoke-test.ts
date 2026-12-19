/** Commitment model tested by a smoke-test page. */
export type OfferType = "deposit" | "paid" | "waitlist";

export const DEFAULT_DEPOSIT_DOLLARS = 20;
export const DEFAULT_PRICE_ANCHOR_DOLLARS = 49;
export const SPRINT_LENGTH_MS = 7 * 24 * 60 * 60 * 1000;

export interface DefaultCtaInput {
  offerType: OfferType;
  depositDollars: string | number;
  priceDollars: string | number;
}

/** Default button label for an offer model; users can override it inline. */
export function buildDefaultCta({
  offerType,
  depositDollars,
  priceDollars,
}: DefaultCtaInput): string {
  if (offerType === "deposit") {
    return `Reserve Founder Spot ($${depositDollars || DEFAULT_DEPOSIT_DOLLARS})`;
  }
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
