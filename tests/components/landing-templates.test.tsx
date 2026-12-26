import React from "react";
import { describe, it, expect } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import type { LandingPage } from "@/lib/types";
import { HeroTemplate } from "@/app/p/[slug]/templates/HeroTemplate";
import { ProblemTemplate } from "@/app/p/[slug]/templates/ProblemTemplate";
import { SocialProofTemplate } from "@/app/p/[slug]/templates/SocialProofTemplate";
import { PricingTemplate } from "@/app/p/[slug]/templates/PricingTemplate";
import { MinimalTemplate } from "@/app/p/[slug]/templates/MinimalTemplate";
import { IntentModal } from "@/app/p/[slug]/templates/IntentModal";

const basePage: LandingPage = {
  id: "page-1",
  projectId: "proj-1",
  name: "Client Concept Smoke Page",
  template: "hero",
  headline: "A real client headline",
  subheadline: "A real client subheadline",
  cta: "Join Early Access",
  positioning: "Time Savings",
  status: "live",
  slug: "client-concept",
  visitors: 0,
  conversions: 0,
  conversionRate: 0,
  createdAt: "2026-12-25T09:00:00.000Z",
  updatedAt: "2026-12-25T10:00:00.000Z",
};

const FORBIDDEN = [
  /Saved our operations team/i,
  /Onboarding took less than/i,
  /14-day free trial/i,
  /Cancel anytime/i,
  /Unlimited automated reports/i,
  /Full multi-tool data sync/i,
  /Priority 24\/7 Slack support/i,
  /Manual processes waste hours/i,
  /Data scattered across multiple disconnected tools/i,
  /Reports are outdated by the time/i,
  /founding cohort/i,
  /lifetime discount/i,
  /Private Beta/i,
  /Early Access Priority/i,
  /Reserve Access/i,
];

function expectNoFabricatedClaims(container: HTMLElement) {
  const text = container.textContent || "";
  for (const pattern of FORBIDDEN) {
    expect(text).not.toMatch(pattern);
  }
}

describe("Public landing templates — client copy only, no fabricated claims", () => {
  it.each([
    ["hero", HeroTemplate],
    ["problem", ProblemTemplate],
    ["social-proof", SocialProofTemplate],
    ["pricing", PricingTemplate],
    ["minimal", MinimalTemplate],
  ] as const)("%s template renders only the page fields", (_name, Template) => {
    const { container } = render(<Template page={{ ...basePage, template: _name }} />);
    expect(screen.getByText("A real client headline")).toBeInTheDocument();
    expect(screen.getByText("A real client subheadline")).toBeInTheDocument();
    expect(screen.getAllByText("Join Early Access").length).toBeGreaterThan(0);
    expectNoFabricatedClaims(container);
  });

  it("minimal template does not link visitors into the internal dashboard", () => {
    const { container } = render(<MinimalTemplate page={{ ...basePage, template: "minimal" }} />);
    expect(container.querySelector('a[href="/dashboard"]')).toBeNull();
  });

  it("intent modal uses neutral follow-up copy with no fake discount or beta claims", () => {
    const { container } = render(
      <IntentModal page={basePage} isOpen onClose={() => {}} />
    );
    fireEvent.click(screen.getByText("Too much manual, repetitive workflow overhead"));
    fireEvent.click(screen.getByText(/Next: Pricing/i));
    expect(screen.getByText(/no payment is taken/i)).toBeTruthy();
    expectNoFabricatedClaims(container);
  });

  it("intent modal contact step is neutral", () => {
    const { container } = render(
      <IntentModal
        page={{ ...basePage, surveyEnabled: false }}
        isOpen
        onClose={() => {}}
      />
    );
    expect(screen.getByText(/Share your details/i)).toBeInTheDocument();
    expectNoFabricatedClaims(container);
  });
});
