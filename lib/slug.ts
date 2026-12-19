/**
 * URL-safe slug from arbitrary text. Returns an empty string when the input
 * contains no alphanumeric characters so callers can pick their own fallback.
 */
export function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}
