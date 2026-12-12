/**
 * ============================================================================
 * PROOF OF DEMAND (PoD) — CORE DOMAIN TYPE SYSTEM
 * ============================================================================
 *
 * This module defines the complete TypeScript contracts and data structures
 * that model Proof of Demand's validation lifecycle.
 *
 * The 4 Validation Pillars of PoD:
 * --------------------------------
 * 1. Pillar 1 — Hypothesis & Persona Definition:
 *    Models startup ideas, target ICP (Ideal Customer Profile), problem statements,
 *    and pricing assumptions (`Project`, `Hypothesis`, `AudienceConfig`).
 *
 * 2. Pillar 2 — Smoke Test Experiments & Traffic Tracking:
 *    Models variant splits, fake-door landing pages and UTM tracking
 *    (`Experiment`, `Variant`, `LandingPage`).
 *
 * 3. Pillar 3 — Behavioral Telemetry & Intent Capture:
 *    Models fake-door clicks, micro-surveys, qualified leads, and Stripe card reservations
 *    (`SignalEvent`, `Lead`, `ChannelAttribution`).
 *
 * 4. Pillar 4 — AI Verdicts & Scoring:
 *    Verdicts/scores are computed at read time in `lib/scoring.ts` (single source of
 *    truth); this module intentionally does not model verdict DTOs.
 */

// ============================================================================
// 1. Workspaces, Members & Subscriptions
// ============================================================================

/**
 * Subscription plan tiers controlling quotas for active tests, AI generations, and team seats.
 */
export type Plan = "sprint" | "self-serve" | "studio" | "trial";

/**
 * Multi-tenant organization workspace container.
 */
export interface Workspace {
  id: string;
  name: string;
  plan: Plan;
  /** Meta/Facebook Pixel ID injected into public landing pages */
  metaPixelId?: string | null;
  /** Google Ads conversion tag or GA4 Measurement ID */
  googleAdsId?: string | null;
  /** LinkedIn Insight Tag Partner ID */
  linkedinPartnerId?: string | null;
  members: Member[];
  createdAt: string;
}

/**
 * Collaborator membership within a workspace.
 */
export interface Member {
  id: string;
  name: string;
  email: string;
  role: "owner" | "admin" | "member";
  avatarUrl?: string;
}

// ============================================================================
// 2. Projects & Hypotheses (Pillar 1)
// ============================================================================

/**
 * Lifecycle state of a startup validation concept.
 */
export type ProjectStatus =
  | "idea"
  | "hypothesis"
  | "testing"
  | "validated"
  | "paused"
  | "weak";

/**
 * Core validation project containing experiments, smoke tests, and market signals.
 */
export interface Project {
  id: string;
  workspaceId: string;
  name: string;
  description: string;
  status: ProjectStatus;
  /** Proof of Demand Score (0-100) combining conversion rate, intent, and willingness to pay */
  podScore: number;
  /** Statistical confidence percentage (0-100%) */
  confidence: number;
  createdAt: string;
  updatedAt: string;
}

// ============================================================================
// 3. Experiments, Variants & Traffic (Pillar 2)
// ============================================================================

export type ExperimentStatus =
  | "draft"
  | "running"
  | "paused"
  | "completed"
  | "winner";

export type Channel = "linkedin" | "meta" | "google" | "twitter";

/**
 * A/B or multi-variant smoke test testing competing value propositions.
 */
export interface Experiment {
  id: string;
  projectId: string;
  name: string;
  status: ExperimentStatus;
  budget: number;
  channel: Channel[];
  startDate: string;
  endDate?: string;
  variants: Variant[];
  traffic: number;
  conversions: number;
  conversionRate: number;
  highIntentActions: number;
  highIntentRate: number;
  costPerAction: number;
  createdAt?: string;
  updatedAt?: string;
}

/**
 * A single positioning or copy variant within an experiment.
 */
export interface Variant {
  id: string;
  experimentId: string;
  name: string;
  headline: string;
  subheadline?: string;
  positioning: string;
  cta: string;
  trafficAllocation: number;
  visitors: number;
  conversions: number;
  conversionRate: number;
  highIntent: number;
  costPerAction: number;
}

// ============================================================================
// 4. Behavioral Telemetry, Signals & Micro-Surveys (Pillar 3)
// ============================================================================

/**
 * Categorical events emitted by landing page visitors.
 */
export type EventType =
  | "page_view"
  | "scroll"
  | "cta_click"
  | "pricing_view"
  | "pricing_toggle"
  | "demo_request"
  | "checkout_initiate"
  | "payment_start"
  | "form_submit"
  | "preorder_placed"
  | "survey_response";

export type LeadStatus =
  | "new"
  | "contacted"
  | "qualified"
  | "converted"
  | "disqualified";

/**
 * Qualified prospective customer captured via smoke test CTA or Stripe card hold.
 */
export interface Lead {
  id: string;
  experimentId: string;
  variantId: string;
  name: string;
  email: string;
  company: string;
  role: string;
  source: string;
  /** Intent score (0-100) reflecting depth of engagement (e.g. 98 for card reservations) */
  intentScore: number;
  pricingInteraction: boolean;
  /** Flag indicating whether the customer authorized a card pre-order reservation */
  isPreorder?: boolean;
  /** Refundable deposit amount in cents (e.g. 100 for $1.00 or 2500 for $25.00) */
  depositAmount?: number;
  stripeSessionId?: string | null;
  status: LeadStatus;
  events: string[];
  createdAt: string;
}

// ============================================================================
// 5. AI Verdicts & Scoring Engine (Pillar 4)
// ============================================================================

export type InsightType =
  | "demand"
  | "audience"
  | "variant"
  | "pricing"
  | "recommendation";

export interface AIInsight {
  id: string;
  experimentId: string;
  type: InsightType;
  title: string;
  content: string;
  confidence: number;
  recommendation: string;
  evidence: string[];
  createdAt: string;
}

export type Verdict = "strong" | "promising" | "needs_iteration" | "weak";

export interface FunnelStage {
  label: string;
  count: number;
  percentage: number;
  signalStrength: "none" | "weak" | "moderate" | "strong" | "very_strong";
}

// ============================================================================
// 6. Public Landing Pages
// ============================================================================

export type LandingPageStatus = "draft" | "live" | "paused" | "archived";
export type LandingPageTemplate =
  | "hero"
  | "problem"
  | "social-proof"
  | "pricing"
  | "minimal";

export interface LandingPage {
  id: string;
  projectId: string;
  name: string;
  template: LandingPageTemplate;
  headline: string;
  subheadline: string;
  cta: string;
  positioning: string;
  status: LandingPageStatus;
  experimentId?: string;
  variantId?: string | null;
  slug: string;
  preorderEnabled?: boolean;
  /** Whether card reservations can actually be taken in this environment. */
  preorderAvailable?: boolean;
  depositAmount?: number;
  priceAnchor?: number;
  surveyEnabled?: boolean;
  surveyQuestions?: string;
  visitors: number;
  conversions: number;
  bounceRate: number;
  avgTimeOnPage: number;
  conversionRate: number;
  trackingPixels?: {
    metaPixelId?: string | null;
    googleAdsId?: string | null;
    linkedinPartnerId?: string | null;
  };
  createdAt: string;
  updatedAt: string;
}

// ============================================================================
// 7. Validation History & Sprint Log
// ============================================================================

export interface HistoryItem {
  id: string;
  date: string;
  project: string;
  verdict: string;
  score: number;
  experiments: number;
  status: "green" | "blue" | "amber" | "red";
  description: string;
  topExperiment: string;
  keyInsight: string;
}

// ============================================================================
// 8. Traffic attribution & UTM tracking
// ============================================================================

/**
 * First-party multi-channel traffic attribution row.
 */
export interface ChannelAttribution {
  channel: string;
  source: string;
  visitors: number;
  leads: number;
  preorders: number;
  conversionRate: number;
  costPerLead?: number;
  isWinner?: boolean;
}

