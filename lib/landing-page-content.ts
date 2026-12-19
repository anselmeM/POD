import { sanitizeAccentColor, sanitizeBrandName } from "@/lib/branding";
import { normalizeSurveyQuestions } from "@/lib/survey";

/** Normalized landing-page content shared by the create and re-publish branches. */
export interface LandingPageContent {
  name: string;
  template: string;
  headline: string;
  subheadline: string;
  cta: string;
  positioning: string;
  status: string;
  preorderEnabled: boolean;
  depositAmount: number;
  priceAnchor: number;
  surveyEnabled: boolean;
  surveyQuestions: string;
  brandName: string;
  accentColor: string;
}

/** Maps an API request body to the landing-page columns stored in Prisma. */
export function buildLandingPageContent(
  body: Record<string, unknown>
): LandingPageContent {
  return {
    name: String(body.name || "Smoke Test Page").trim(),
    template: String(body.template || "hero"),
    headline: String(body.headline || "").trim(),
    subheadline: String(body.subheadline || "").trim(),
    cta: String(body.cta || "Get Early Access").trim(),
    positioning: String(body.positioning || "").trim(),
    status: String(body.status || "live"),
    preorderEnabled: Boolean(body.preorderEnabled),
    depositAmount: Math.round(Number(body.depositAmount) || 0),
    priceAnchor: Math.round(Number(body.priceAnchor) || 4900),
    surveyEnabled: body.surveyEnabled !== undefined ? Boolean(body.surveyEnabled) : true,
    surveyQuestions: normalizeSurveyQuestions(body.surveyQuestions),
    brandName: sanitizeBrandName(body.brandName),
    accentColor: sanitizeAccentColor(body.accentColor),
  };
}

/**
 * Sanitizes branding fields on a partial update without touching any other
 * keys. Fields absent from the update are left alone so PATCH stays partial.
 */
export function sanitizeBrandingUpdates<T extends Record<string, unknown>>(updates: T): T {
  const sanitized: Record<string, unknown> = { ...updates };
  if ("brandName" in updates) sanitized.brandName = sanitizeBrandName(updates.brandName);
  if ("accentColor" in updates) sanitized.accentColor = sanitizeAccentColor(updates.accentColor);
  return sanitized as T;
}
