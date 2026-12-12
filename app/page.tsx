"use client";

import { MarketingNav } from "@/components/marketing/nav";
import { MarketingFooter } from "@/components/marketing/footer";
import { HeroSection } from "@/components/marketing/hero";
import { DashboardPreview } from "@/components/marketing/dashboard-preview";
import { ProblemSection } from "@/components/marketing/problem-section";
import { FrameworkSection } from "@/components/marketing/framework-section";
import { SignalLadderSection } from "@/components/marketing/signal-ladder";
import { AIAnalysisSection } from "@/components/marketing/ai-analysis";
import { CTASection } from "@/components/marketing/cta-section";
import { TestimonialsSection } from "@/components/marketing/testimonials-section";
import { NoiseOverlay } from "@/components/ui/noise-overlay";
import { CustomCursor } from "@/components/ui/custom-cursor";
import { Marquee } from "@/components/ui/marquee";
import { SmoothScroll } from "@/components/ui/smooth-scroll";
import { PageLoader } from "@/components/ui/page-loader";
import { ScrollProgress } from "@/components/ui/scroll-progress";
import { ScrollRevealSection } from "@/components/ui/scroll-reveal-section";
import { InternalLanding } from "@/components/internal/internal-landing";
import { isInternalMode } from "@/lib/internal-mode";

const marqueeItems = [
  "Wilson 95% Confidence Intervals",
  "High-Friction Intent Funnels",
  "Willingness-to-Pay Smoke Tests",
  "7-Day Sprint Protocol",
  "Deposit & Pricing Dwell Tracking",
  "Statistical Sample Sizing",
  "Unambiguous Build/Pivot Verdicts",
  "Pre-Code Market Evidence",
];

export default function LandingPage() {
  // Internal deployment (FirstMileDev): no public SaaS marketing — teams land
  // on a short internal entrance with a single sign-in action.
  if (isInternalMode()) {
    return <InternalLanding />;
  }

  return (
    <div className="landing-theme min-h-screen bg-[#F8F0E3] text-[#1F1E1B] antialiased">
      <SmoothScroll>
        <PageLoader />
        <CustomCursor />
        <NoiseOverlay />
        <ScrollProgress />
        <MarketingNav />
        <main>
          <HeroSection />
          <DashboardPreview />
          <Marquee items={marqueeItems} speed={35} className="py-6 border-y border-[#E8DFC8] bg-[#F2E9DC]/60" />
          <ProblemSection />
          <FrameworkSection />
          <SignalLadderSection />
          <ScrollRevealSection
            eyebrow="The result"
            heading="Demand signals you can actually trust."
            subheading="Every data point is real traffic, real behavior, and real buying intent — not surveys, not guesses, not vibes."
          />
          <AIAnalysisSection />
          <TestimonialsSection />
          <CTASection />
        </main>
        <MarketingFooter />
      </SmoothScroll>
    </div>
  );
}