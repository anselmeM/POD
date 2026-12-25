import { sanitizeAccentColor, sanitizeBrandName } from "@/lib/branding";
import { normalizeSurveyQuestions } from "@/lib/survey";

/** Templates a landing page can render (including uploaded custom HTML). */
export const LANDING_PAGE_TEMPLATES = [
  "hero",
  "problem",
  "social-proof",
  "pricing",
  "minimal",
  "custom",
] as const;

export function isLandingPageTemplate(value: unknown): value is (typeof LANDING_PAGE_TEMPLATES)[number] {
  return typeof value === "string" && (LANDING_PAGE_TEMPLATES as readonly string[]).includes(value);
}

/** Unknown/missing template values fall back to the default hero template. */
export function normalizeLandingPageTemplate(value: unknown): string {
  return isLandingPageTemplate(value) ? value : "hero";
}

/**
 * Scalar landing-page fields an authenticated PATCH may update. Metrics,
 * relation fields (project/experiment/variant/customPageHtml), and IDs are
 * intentionally excluded so request bodies cannot mass-assign them.
 */
export const LANDING_PAGE_UPDATABLE_FIELDS = [
  "name",
  "template",
  "headline",
  "subheadline",
  "cta",
  "positioning",
  "status",
  "slug",
  "preorderEnabled",
  "depositAmount",
  "priceAnchor",
  "surveyEnabled",
  "surveyQuestions",
  "brandName",
  "accentColor",
] as const;

/** Partial landing-page content update accepted by the PATCH endpoint. */
export type LandingPageUpdateFields = {
  name?: string;
  template?: string;
  headline?: string;
  subheadline?: string;
  cta?: string;
  positioning?: string;
  status?: string;
  slug?: string;
  preorderEnabled?: boolean;
  depositAmount?: number;
  priceAnchor?: number;
  surveyEnabled?: boolean;
  surveyQuestions?: string;
  brandName?: string;
  accentColor?: string;
};

/** Keeps only allowlisted landing-page update fields present in a request body. */
export function pickLandingPageUpdates(body: Record<string, unknown>): LandingPageUpdateFields {
  const picked: Record<string, unknown> = {};
  for (const field of LANDING_PAGE_UPDATABLE_FIELDS) {
    if (field in body) picked[field] = body[field];
  }
  return picked as LandingPageUpdateFields;
}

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
    template: normalizeLandingPageTemplate(body.template),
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
