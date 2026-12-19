/**
 * ============================================================================
 * STRIPE CLIENT & PREORDER RESERVATION CONFIGURATION
 * ============================================================================
 *
 * PoD uses Stripe for optional refundable preorder deposit reservations on
 * public smoke-test pages. There is no SaaS subscription billing.
 */

import Stripe from "stripe";

/**
 * Initializes and returns a Stripe API client instance.
 * Returns `null` if `STRIPE_SECRET_KEY` is not defined in environment variables.
 */
export function getStripe(): Stripe | null {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) return null;
  return new Stripe(key, {
    apiVersion: "2025-02-24.acme" as never,
    typescript: true,
  });
}

/**
 * Whether visitor preorder deposits may actually take money on public pages.
 * - No key → false.
 * - Production with a TEST key → false (prevents fake "paid" evidence from
 *   reaching client reports; real money must use live keys or Stripe Connect).
 * - Development → true when a key exists, and callers fall back to the local
 *   mock flow when checkout creation fails (see /api/stripe/preorder).
 */
export function arePreorderDepositsLive(): boolean {
  const key = (process.env.STRIPE_SECRET_KEY || "").trim();
  if (!key) return false;
  if (process.env.NODE_ENV === "production" && key.startsWith("sk_test_")) return false;
  return true;
}

/** Availability as exposed to public landing pages (dev keeps the mock demo). */
export function isPreorderAvailableInThisEnv(): boolean {
  if (process.env.NODE_ENV !== "production") return true;
  return arePreorderDepositsLive();
}
