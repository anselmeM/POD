import type { CSSProperties } from "react";
import type { LandingPage } from "@/lib/types";
import { DEFAULT_ACCENT_COLOR } from "@/lib/branding";

export { DEFAULT_ACCENT_COLOR };

export const fadeIn = {
  hidden: { opacity: 0, y: 20 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.6 } },
};

export const stagger = {
  visible: { transition: { staggerChildren: 0.1 } },
};

/** Accent color for a page, falling back to the template's own default. */
export function accentOf(
  page: Pick<LandingPage, "accentColor">,
  fallback: string = DEFAULT_ACCENT_COLOR
): string {
  return page.accentColor || fallback;
}

/** Translucent pill/tint styles derived from the 6-digit accent hex. */
export function accentBadgeStyle(color: string): CSSProperties {
  return {
    color,
    borderColor: `${color}33`,
    backgroundColor: `${color}1a`,
  };
}

export function getStoredTrackingParams(): Record<string, string> {
  if (typeof window === "undefined") return {};
  try {
    const sessionData = sessionStorage.getItem("pod_tracking_params");
    if (sessionData) return JSON.parse(sessionData);
    const localData = localStorage.getItem("pod_tracking_params");
    if (localData) return JSON.parse(localData);
    return {};
  } catch {
    return {};
  }
}
