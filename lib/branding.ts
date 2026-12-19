export const DEFAULT_ACCENT_COLOR = "#2563eb";

const FULL_HEX_COLOR = /^#[0-9a-f]{6}$/i;
const SHORT_HEX_COLOR = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i;

/**
 * Normalizes a brand accent to a 6-digit lowercase hex color, or falls back to
 * the default. Templates append alpha suffixes (e.g. `33`) so shorter or
 * non-hex CSS values would produce invalid colors.
 */
export function sanitizeAccentColor(value: unknown): string {
  if (typeof value !== "string") return DEFAULT_ACCENT_COLOR;
  const color = value.trim().toLowerCase();
  if (FULL_HEX_COLOR.test(color)) return color;

  const short = color.match(SHORT_HEX_COLOR);
  if (!short) return DEFAULT_ACCENT_COLOR;
  return `#${short[1]}${short[1]}${short[2]}${short[2]}${short[3]}${short[3]}`;
}

export function sanitizeBrandName(value: unknown, maxLength = 60): string {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}
