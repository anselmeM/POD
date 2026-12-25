import { describe, it, expect } from "vitest";
import {
  buildLandingPageContent,
  isLandingPageTemplate,
  normalizeLandingPageTemplate,
  pickLandingPageUpdates,
  sanitizeBrandingUpdates,
} from "@/lib/landing-page-content";
import { DEFAULT_ACCENT_COLOR } from "@/lib/branding";

describe("lib/landing-page-content", () => {
  it("fills defaults when optional fields are missing", () => {
    const content = buildLandingPageContent({});
    expect(content).toMatchObject({
      name: "Smoke Test Page",
      template: "hero",
      headline: "",
      subheadline: "",
      cta: "Get Early Access",
      positioning: "",
      status: "live",
      preorderEnabled: false,
      depositAmount: 0,
      priceAnchor: 4900,
      surveyEnabled: true,
      brandName: "",
      accentColor: DEFAULT_ACCENT_COLOR,
    });
    expect(content.surveyQuestions).toBe("[]");
  });

  it("trims copy and preserves explicit money fields", () => {
    const content = buildLandingPageContent({
      name: "  Acme Launch  ",
      template: "problem",
      headline: "  Cut reporting time  ",
      subheadline: "  Weekly insights  ",
      cta: "  Join waitlist  ",
      positioning: "  Speed  ",
      status: "draft",
      preorderEnabled: true,
      depositAmount: 2500,
      priceAnchor: 9900,
      surveyEnabled: false,
      surveyQuestions: '{"problem":{"label":"Q","options":["A"]}}',
    });
    expect(content.name).toBe("Acme Launch");
    expect(content.headline).toBe("Cut reporting time");
    expect(content.subheadline).toBe("Weekly insights");
    expect(content.cta).toBe("Join waitlist");
    expect(content.positioning).toBe("Speed");
    expect(content.status).toBe("draft");
    expect(content.preorderEnabled).toBe(true);
    expect(content.depositAmount).toBe(2500);
    expect(content.priceAnchor).toBe(9900);
    expect(content.surveyEnabled).toBe(false);
    expect(content.surveyQuestions).toContain('"label":"Q"');
  });

  it("normalizes branding fields", () => {
    const content = buildLandingPageContent({
      brandName: "  FirstMileDev  ",
      accentColor: " #ABC ",
    });
    expect(content.brandName).toBe("FirstMileDev");
    expect(content.accentColor).toBe("#aabbcc");
  });

  it("sanitizes only branding keys that are present on a partial update", () => {
    const updates = sanitizeBrandingUpdates({
      headline: "Unchanged",
      brandName: "  Acme  ",
      accentColor: "not-a-color",
    });
    expect(updates).toEqual({
      headline: "Unchanged",
      brandName: "Acme",
      accentColor: DEFAULT_ACCENT_COLOR,
    });
  });

  it("leaves updates without branding fields untouched", () => {
    const updates = sanitizeBrandingUpdates({ status: "paused" });
    expect(updates).toEqual({ status: "paused" });
    expect("brandName" in updates).toBe(false);
    expect("accentColor" in updates).toBe(false);
  });

  it("accepts the custom template but normalizes unknown templates to hero", () => {
    expect(isLandingPageTemplate("custom")).toBe(true);
    expect(isLandingPageTemplate("wordpress")).toBe(false);
    expect(normalizeLandingPageTemplate("custom")).toBe("custom");
    expect(normalizeLandingPageTemplate("wordpress")).toBe("hero");
    expect(normalizeLandingPageTemplate(undefined)).toBe("hero");
    expect(buildLandingPageContent({ template: "custom" }).template).toBe("custom");
    expect(buildLandingPageContent({ template: "not-real" }).template).toBe("hero");
  });

  it("picks only allowlisted fields for landing-page PATCH updates", () => {
    const picked = pickLandingPageUpdates({
      headline: "Legit",
      template: "custom",
      visitors: 999,
      conversions: 999,
      projectId: "victim-proj",
      experimentId: "victim-exp",
      customPageHtml: { html: "<html></html>" },
      id: "hijack",
    });
    expect(picked).toEqual({ headline: "Legit", template: "custom" });
    expect("visitors" in picked).toBe(false);
    expect("projectId" in picked).toBe(false);
    expect("customPageHtml" in picked).toBe(false);
  });
});
