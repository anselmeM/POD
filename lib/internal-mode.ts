/**
 * Internal-deployment switch (FirstMileDev internal PoD, Phase 0).
 *
 * When enabled ("1"), the deployment is a private internal tool:
 * public sign-up is closed and marketing CTAs route to sign-in instead.
 * The full SaaS surface (billing, pricing) stays in the codebase dormant —
 * unsetting the flag restores external mode with no code change.
 *
 * Set BOTH vars in the deployment environment:
 * - INTERNAL_MODE (server code: sign-up page guard)
 * - NEXT_PUBLIC_INTERNAL_MODE (client components: nav CTAs, onboarding guard)
 */
export function isInternalMode(): boolean {
  return (
    process.env.INTERNAL_MODE === "1" ||
    process.env.NEXT_PUBLIC_INTERNAL_MODE === "1"
  );
}
