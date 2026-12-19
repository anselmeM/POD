import { describe, it, expect } from "vitest";
import {
  DEFAULT_ACCENT_COLOR,
  sanitizeAccentColor,
  sanitizeBrandName,
} from "@/lib/branding";

describe("lib/branding", () => {
  it("normalizes valid 6-digit hex colors", () => {
    expect(sanitizeAccentColor(" #FF5500 ")).toBe("#ff5500");
  });

  it("expands 3-digit hex colors so alpha suffixes stay valid", () => {
    expect(sanitizeAccentColor("#F0a")).toBe("#ff00aa");
  });

  it("falls back to the default for non-hex or malformed values", () => {
    expect(sanitizeAccentColor("red")).toBe(DEFAULT_ACCENT_COLOR);
    expect(sanitizeAccentColor("2563eb")).toBe(DEFAULT_ACCENT_COLOR);
    expect(sanitizeAccentColor("#12345678")).toBe(DEFAULT_ACCENT_COLOR);
    expect(sanitizeAccentColor(undefined)).toBe(DEFAULT_ACCENT_COLOR);
    expect(sanitizeAccentColor(42)).toBe(DEFAULT_ACCENT_COLOR);
  });

  it("trims brand names and caps their length", () => {
    expect(sanitizeBrandName("  Acme Corp  ")).toBe("Acme Corp");
    expect(sanitizeBrandName(null)).toBe("");
    expect(sanitizeBrandName("x".repeat(100))).toHaveLength(60);
  });
});
