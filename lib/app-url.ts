/**
 * Resolve the public base URL used in links we send or display.
 *
 * `NEXT_PUBLIC_APP_URL` is authoritative when set, but `.env.example` ships
 * the placeholder `https://your-domain.com` — which is a real parked domain —
 * so we ignore it and fall back to the origin that served the request.
 */
export function resolveAppUrl(origin?: string | null): string {
  const configured = (process.env.NEXT_PUBLIC_APP_URL || "").trim().replace(/\/$/, "");
  if (configured && !/your-domain\.com/i.test(configured)) return configured;
  return (origin || "").replace(/\/$/, "");
}
