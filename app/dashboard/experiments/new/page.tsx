"use client";

import React, { useEffect, useState, useMemo } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  Sparkles,
  Zap,
  DollarSign,
  CheckCircle2,
  Clock,
  Layers,
  Check,
  HelpCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { QuotaGuardModal } from "@/components/billing/quota-guard-modal";
import { SurveyBuilder } from "@/components/wizard/survey-builder";
import { AccentColorField } from "@/components/wizard/accent-color-field";
import { LaunchSuccess } from "@/components/wizard/launch-success";
import { PreviewPanel } from "@/components/wizard/preview-panel";
import { apiGet } from "@/lib/api-client";
import {
  parseApiResponse,
  requireApiData,
  QuotaExceededError,
} from "@/lib/api-response";
import type { QuotaDetail } from "@/lib/quota";
import { slugify } from "@/lib/slug";
import {
  buildDefaultCta,
  DEFAULT_DEPOSIT_DOLLARS,
  DEFAULT_PRICE_ANCHOR_DOLLARS,
  SPRINT_LENGTH_MS,
  type LaunchedSmokeTest,
  type OfferType,
} from "@/lib/smoke-test";
import {
  defaultSurveyConfig,
  serializeSurveyConfig,
  type SurveyConfig,
} from "@/lib/survey";
import type { LandingPage, LandingPageTemplate, Project } from "@/lib/types";

interface InspirationPitch {
  label: string;
  name: string;
  pitch: string;
}

const INSPIRATION_PITCHES: InspirationPitch[] = [
  { label: "B2B SaaS", name: "DocuFlow AI", pitch: "Reconcile vendor invoices and receipts automatically in 15 seconds" },
  { label: "Dev Tool", name: "QueryPulse", pitch: "Detect slow database queries and N+1 leaks before code hits production" },
  { label: "Creator / Solo", name: "CourseFunnel", pitch: "Turn short-form video viewers into paying cohort members in 2 taps" },
  { label: "Agency Ops", name: "ClientSync", pitch: "Automated weekly client status reports generated from your Slack and GitHub" },
];

const WIZARD_STEPS: { num: 1 | 2 | 3; label: string }[] = [
  { num: 1, label: "Concept" },
  { num: 2, label: "Offer & Pricing" },
  { num: 3, label: "Launch" },
];

interface OfferModelOption {
  id: OfferType;
  title: string;
  badge: string;
  badgeColor: string;
  description: string;
}

const OFFER_MODELS: OfferModelOption[] = [
  {
    id: "deposit",
    title: "Refundable Deposit",
    badge: "Strongest Signal",
    badgeColor: "bg-emerald-500/10 text-emerald-500 border-emerald-500/20",
    description: "Visitors pay a small deposit to lock founder pricing. 100% money-back guarantee.",
  },
  {
    id: "paid",
    title: "Paid Early Access",
    badge: "Direct Checkout",
    badgeColor: "bg-blue-500/10 text-blue-500 border-blue-500/20",
    description: "Display full monthly/annual price and capture checkout intent before building.",
  },
  {
    id: "waitlist",
    title: "High-Intent Waitlist",
    badge: "Low Friction",
    badgeColor: "bg-amber-500/10 text-amber-500 border-amber-500/20",
    description: "Collect verified work email + willingness-to-pay budget survey questions.",
  },
];

interface PageTemplateOption {
  id: LandingPageTemplate;
  name: string;
  tag: string;
  description: string;
}

const PAGE_TEMPLATES: PageTemplateOption[] = [
  {
    id: "hero",
    name: "Hero Direct",
    tag: "Recommended for SaaS",
    description: "Centered value proposition with a bold CTA and live proof stats.",
  },
  {
    id: "problem",
    name: "Problem / Solution",
    tag: "Best for B2B Pain Points",
    description: "Contrasts painful current workflows against your automated solution.",
  },
  {
    id: "minimal",
    name: "Minimalist Focus",
    tag: "High Conversion",
    description: "Ultra-fast loading, distraction-free hero with a single CTA.",
  },
  {
    id: "social-proof",
    name: "Social Proof",
    tag: "Trust-First",
    description: "Leads with ratings and testimonials before the call to action.",
  },
  {
    id: "pricing",
    name: "Pricing Showcase",
    tag: "Monetization",
    description: "Feature checklist and price framing for paid early access offers.",
  },
];

function validateConcept(productName: string, oneLiner: string): string | null {
  if (!productName.trim()) return "Please provide a product name.";
  if (!oneLiner.trim()) return "Please provide a one-line value proposition.";
  return null;
}

export default function NewExperimentPage() {
  // Current Step: 1 (Concept) -> 2 (Offer) -> 3 (Template & Launch)
  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Step 1: Concept
  const [productName, setProductName] = useState("");
  const [oneLiner, setOneLiner] = useState("");
  const [customSlug, setCustomSlug] = useState("");
  const [slugModified, setSlugModified] = useState(false);

  // Step 2: The Offer & WTP Model
  const [offerType, setOfferType] = useState<OfferType>("deposit");
  const [priceAnchor, setPriceAnchor] = useState(String(DEFAULT_PRICE_ANCHOR_DOLLARS));
  const [depositAmount, setDepositAmount] = useState(String(DEFAULT_DEPOSIT_DOLLARS));
  const [ctaText, setCtaText] = useState(() =>
    buildDefaultCta({
      offerType: "deposit",
      depositDollars: DEFAULT_DEPOSIT_DOLLARS,
      priceDollars: DEFAULT_PRICE_ANCHOR_DOLLARS,
    })
  );

  // Step 3: Landing Page Template
  const [selectedTemplate, setSelectedTemplate] = useState<LandingPageTemplate>("hero");

  // Step 2 extras: page copy, branding and the intent survey
  const [subheadline, setSubheadline] = useState("");
  const [positioningText, setPositioningText] = useState("");
  const [brandName, setBrandName] = useState("");
  const [accentColor, setAccentColor] = useState("#2563eb");
  const [surveyEnabled, setSurveyEnabled] = useState(true);
  const [survey, setSurvey] = useState<SurveyConfig>(defaultSurveyConfig);

  // Step 3 extras: per-variant copy and the preview tab
  const [variantAHeadline, setVariantAHeadline] = useState("");
  const [variantACta, setVariantACta] = useState("");
  const [variantBHeadline, setVariantBHeadline] = useState("");
  const [variantBCta, setVariantBCta] = useState("");
  const [previewVariant, setPreviewVariant] = useState<"A" | "B">("A");

  // Projects & Workspace context
  const [projects, setProjects] = useState<Project[]>([]);

  // Submitting & Quota State
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [quotaModalOpen, setQuotaModalOpen] = useState(false);
  const [quotaDetail, setQuotaDetail] = useState<QuotaDetail>({});
  const [launchSuccess, setLaunchSuccess] = useState<LaunchedSmokeTest | null>(null);
  const [copiedLink, setCopiedLink] = useState<"A" | "B" | null>(null);

  const handleCopyLink = (which: "A" | "B") => {
    if (!launchSuccess) return;
    const slug = which === "A" ? launchSuccess.slug : launchSuccess.slugB;
    const url = `${window.location.origin}/p/${slug}`;
    navigator.clipboard.writeText(url);
    setCopiedLink(which);
    setTimeout(() => setCopiedLink(null), 2000);
  };

  const activeSlug = useMemo(() => {
    if (slugModified && customSlug.trim()) return slugify(customSlug);
    return slugify(productName) || "my-product-test";
  }, [productName, customSlug, slugModified]);

  // Money fields are stored in cents everywhere else in the app (public page,
  // intent modal, landing-page editor) while this wizard collects dollars.
  const priceAnchorCents = Math.round(
    (Number(priceAnchor) || DEFAULT_PRICE_ANCHOR_DOLLARS) * 100
  );
  const depositAmountCents = Math.round(
    (Number(depositAmount) || DEFAULT_DEPOSIT_DOLLARS) * 100
  );

  const effectivePositioning =
    positioningText.trim() ||
    (offerType === "deposit"
      ? "Refundable Deposit"
      : offerType === "paid"
      ? "Paid Early Access"
      : "High-Intent Waitlist");
  const effectiveSubheadline =
    subheadline.trim() ||
    `Join early adopters testing ${productName.trim() || "this product"} and lock in founder pricing.`;

  const variantAHeadlineValue = variantAHeadline.trim() || oneLiner.trim();
  const variantACtaValue = variantACta.trim() || ctaText.trim() || "Get Early Access";
  const variantBHeadlineValue =
    variantBHeadline.trim() || `Automate your workflow with ${productName.trim() || "your product"}`;
  const variantBCtaValue = variantBCta.trim() || ctaText.trim() || "Get Early Access";

  const previewHeadline = previewVariant === "A" ? variantAHeadlineValue : variantBHeadlineValue;
  const previewCta = previewVariant === "A" ? variantACtaValue : variantBCtaValue;

  // Full LandingPage shape so the real public template can render the preview.
  const previewPage: LandingPage = {
    id: "preview",
    projectId: "preview",
    name: `${productName.trim() || "Preview"} Smoke Page`,
    template: selectedTemplate,
    headline: previewHeadline || "Your headline will appear here",
    subheadline: effectiveSubheadline,
    cta: previewCta,
    positioning: effectivePositioning,
    status: "draft",
    slug: activeSlug,
    preorderEnabled: offerType === "deposit",
    depositAmount: depositAmountCents,
    priceAnchor: priceAnchorCents,
    surveyEnabled,
    surveyQuestions: serializeSurveyConfig(survey),
    brandName: brandName.trim(),
    accentColor,
    visitors: 0,
    conversions: 0,
    bounceRate: 0,
    avgTimeOnPage: 0,
    conversionRate: 0,
    createdAt: "",
    updatedAt: "",
  };

  useEffect(() => {
    apiGet<{ data?: Project[] }>("/api/projects")
      .then((body) => setProjects(body.data || []))
      .catch(() => {});
  }, []);

  const handleOfferTypeChange = (type: OfferType) => {
    setOfferType(type);
    setCtaText(
      buildDefaultCta({
        offerType: type,
        depositDollars: depositAmount,
        priceDollars: priceAnchor,
      })
    );
  };

  const handleDepositChange = (amount: string) => {
    setDepositAmount(amount);
    if (offerType === "deposit") {
      setCtaText(
        buildDefaultCta({
          offerType,
          depositDollars: amount,
          priceDollars: priceAnchor,
        })
      );
    }
  };

  const handlePriceChange = (price: string) => {
    setPriceAnchor(price);
    if (offerType === "paid") {
      setCtaText(
        buildDefaultCta({
          offerType,
          depositDollars: depositAmount,
          priceDollars: price,
        })
      );
    }
  };

  const applyInspiration = (item: InspirationPitch) => {
    setProductName(item.name);
    setOneLiner(item.pitch);
    setSlugModified(false);
  };

  const ensureProjectId = async (): Promise<string> => {
    const name = productName.trim();
    const matched = projects.find(
      (project) => project.name.trim().toLowerCase() === name.toLowerCase()
    );
    if (matched) return matched.id;

    const res = await fetch("/api/projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ productName: name, description: oneLiner.trim() }),
    });
    const result = await parseApiResponse<{ project?: { id?: string } }>(
      res,
      "create project"
    );
    const projectId = requireApiData(result).project?.id;
    if (!projectId) throw new Error("Project creation returned no id");
    return projectId;
  };

  const createExperiment = async (
    projectId: string
  ): Promise<{ experimentId: string; variantIds: string[] }> => {
    const now = new Date();
    const res = await fetch("/api/experiments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: `${productName.trim()} Smoke Test`,
        projectId,
        budget: 100,
        channel: ["meta", "linkedin", "google"],
        status: "running",
        startDate: now.toISOString(),
        endDate: new Date(now.getTime() + SPRINT_LENGTH_MS).toISOString(),
        variants: [
          {
            name: "Variant A (Core Value)",
            headline: variantAHeadlineValue,
            cta: variantACtaValue,
            positioning: effectivePositioning,
            trafficAllocation: 50,
          },
          {
            name: "Variant B (Speed / ROI)",
            headline: variantBHeadlineValue,
            cta: variantBCtaValue,
            positioning: "Time-savings and outcome focus",
            trafficAllocation: 50,
          },
        ],
      }),
    });
    const result = await parseApiResponse<{
      data?: { id?: string; variants?: { id?: string }[] };
    }>(res, "create experiment");
    const experiment = requireApiData(result, "activeExperiments").data;
    if (!experiment?.id) throw new Error("Experiment creation returned no id");

    const variantIds = (experiment.variants ?? [])
      .map((variant) => variant.id)
      .filter((id): id is string => typeof id === "string" && id.length > 0);
    return { experimentId: experiment.id, variantIds };
  };

  const publishVariantPages = async (
    projectId: string,
    experimentId: string,
    variantIds: string[]
  ): Promise<{ slugA: string; slugB: string }> => {
    // One public page per variant so the A/B traffic split attributes to
    // variant-level counters.
    const shared = {
      projectId,
      experimentId,
      template: selectedTemplate,
      subheadline: effectiveSubheadline,
      positioning: effectivePositioning,
      status: "live",
      preorderEnabled: offerType === "deposit",
      depositAmount: offerType === "deposit" ? depositAmountCents : 0,
      priceAnchor: priceAnchorCents,
      surveyEnabled,
      surveyQuestions: serializeSurveyConfig(survey),
      brandName: brandName.trim(),
      accentColor,
    };

    const variants = [
      {
        key: "A",
        variantId: variantIds[0],
        headline: variantAHeadlineValue,
        cta: variantACtaValue,
        slug: activeSlug,
        nameSuffix: "",
      },
      {
        key: "B",
        variantId: variantIds[1],
        headline: variantBHeadlineValue,
        cta: variantBCtaValue,
        slug: `${activeSlug}-b`,
        nameSuffix: " (Variant B)",
      },
    ] as const;

    const publishedSlugs: string[] = [];
    for (const variant of variants) {
      const res = await fetch("/api/landing-pages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...shared,
          variantId: variant.variantId,
          name: `${productName.trim()} — Smoke Test Page${variant.nameSuffix}`,
          headline: variant.headline,
          cta: variant.cta,
          slug: variant.slug,
        }),
      });
      const result = await parseApiResponse<{ data?: { slug?: string } }>(
        res,
        `create landing page ${variant.key}`
      );
      const page = requireApiData(result, "landingPages").data;
      publishedSlugs.push(page?.slug || variant.slug);
    }

    return { slugA: publishedSlugs[0], slugB: publishedSlugs[1] };
  };

  const handleLaunch = async () => {
    setError("");
    const conceptError = validateConcept(productName, oneLiner);
    if (conceptError) {
      setError(conceptError);
      setStep(1);
      return;
    }

    setLoading(true);
    try {
      const projectId = await ensureProjectId();
      const { experimentId, variantIds } = await createExperiment(projectId);
      const { slugA, slugB } = await publishVariantPages(
        projectId,
        experimentId,
        variantIds
      );

      try {
        window.open(`/p/${slugA}`, "_blank");
      } catch {}

      setLaunchSuccess({
        slug: slugA,
        slugB,
        experimentId,
        name: productName.trim(),
      });
    } catch (err) {
      if (err instanceof QuotaExceededError) {
        setQuotaDetail(err.detail);
        setQuotaModalOpen(true);
      } else {
        setError((err as Error).message);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto py-8 px-4 space-y-8">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-border/50 pb-6">
        <div>
          <Link
            href="/dashboard/experiments"
            className="inline-flex items-center text-xs text-muted-foreground hover:text-foreground transition-colors mb-2 gap-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Tests
          </Link>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              Launch Test in 60 Seconds
            </h1>
            <Badge variant="amber" className="text-xs font-mono">
              <Clock className="w-3 h-3 mr-1" /> ~45 sec setup
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground mt-1">
            Build a smoke test, set your pricing offer, and get a live public link to measure real willingness to pay.
          </p>
        </div>

        {/* 3-Step Stepper Header */}
        <div className="flex items-center gap-2 bg-muted/30 p-1.5 rounded-xl border border-border/60 text-xs">
          {WIZARD_STEPS.map((s) => (
            <button
              key={s.num}
              type="button"
              onClick={() => setStep(s.num)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium transition-all ${
                step === s.num
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : step > s.num
                  ? "text-foreground bg-primary/10"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {step > s.num ? (
                <Check className="w-3 h-3 text-primary" />
              ) : (
                <span className="w-4 h-4 rounded-full bg-background/30 flex items-center justify-center text-[10px]">
                  {s.num}
                </span>
              )}
              {s.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-destructive/10 border border-destructive/30 text-destructive text-sm flex items-center justify-between">
          <span>{error}</span>
          <Button variant="ghost" size="sm" onClick={() => setError("")}>
            Dismiss
          </Button>
        </div>
      )}

      {launchSuccess ? (
        <LaunchSuccess
          launch={launchSuccess}
          copiedLink={copiedLink}
          onCopyLink={handleCopyLink}
        />
      ) : (
        /* Main Builder Grid: 2 Columns on Desktop */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Column: Express Form (7 cols) */}
        <div className="lg:col-span-7 space-y-6">
          <AnimatePresence mode="wait">
            {/* STEP 1: The Concept */}
            {step === 1 && (
              <motion.div
                key="step-1"
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 10 }}
                className="space-y-6"
              >
                <div className="space-y-1">
                  <h2 className="text-lg font-semibold text-foreground flex items-center gap-2">
                    <span className="w-6 h-6 rounded-md bg-primary/10 text-primary text-xs flex items-center justify-center font-bold">1</span>
                    What are you testing?
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Define the core idea you want to validate before writing any code.
                  </p>
                </div>

                {/* Inspiration Quick Pills */}
                <div className="space-y-2">
                  <div className="text-[11px] font-medium text-muted-foreground flex items-center gap-1">
                    <Sparkles className="w-3 h-3 text-amber-400" /> Need inspiration? Pick a template:
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {INSPIRATION_PITCHES.map((item) => (
                      <button
                        key={item.label}
                        type="button"
                        onClick={() => applyInspiration(item)}
                        className="px-2.5 py-1 text-xs rounded-lg border border-border/60 bg-card hover:border-primary/50 text-muted-foreground hover:text-foreground transition-all"
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-4">
                  <div>
                    <label className="text-xs font-semibold text-foreground block mb-1.5">
                      Product Name <span className="text-destructive">*</span>
                    </label>
                    <Input
                      placeholder="e.g. DocuFlow AI"
                      value={productName}
                      onChange={(e) => setProductName(e.target.value)}
                      className="text-sm bg-card"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-foreground block mb-1.5">
                      One-Line Value Proposition (Your Hero Headline) <span className="text-destructive">*</span>
                    </label>
                    <textarea
                      rows={3}
                      placeholder="e.g. Reconcile client invoices and receipts automatically in 15 seconds without spreadsheets."
                      value={oneLiner}
                      onChange={(e) => setOneLiner(e.target.value)}
                      className="w-full text-sm rounded-md border border-input bg-card px-3 py-2 text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                    />
                    <span className="text-[11px] text-muted-foreground mt-1 block">
                      This will be the primary headline on your public landing page.
                    </span>
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-foreground block mb-1.5">
                      Live URL Slug
                    </label>
                    <div className="flex items-center rounded-md border border-input bg-card px-3 py-1.5 text-xs">
                      <span className="text-muted-foreground select-none">/p/</span>
                      <input
                        type="text"
                        value={slugModified ? customSlug : activeSlug}
                        onChange={(e) => {
                          setSlugModified(true);
                          setCustomSlug(e.target.value);
                        }}
                        className="w-full bg-transparent text-foreground focus:outline-none pl-1 font-mono text-xs"
                      />
                    </div>
                  </div>
                </div>

                <div className="flex justify-end pt-4">
                  <Button
                    onClick={() => {
                      const conceptError = validateConcept(productName, oneLiner);
                      if (conceptError) {
                        setError(conceptError);
                        return;
                      }
                      setError("");
                      setStep(2);
                    }}
                    className="gap-2"
                  >
                    Next: Define the Offer <ArrowRight className="w-4 h-4" />
                  </Button>
                </div>
              </motion.div>
            )}

            {/* STEP 2: The Offer & Willingness-to-Pay */}
            {step === 2 && (
              <motion.div
                key="step-2"
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 10 }}
                className="space-y-6"
              >
                <div className="space-y-1">
                  <h2 className="text-lg font-semibold text-foreground flex items-center gap-2">
                    <span className="w-6 h-6 rounded-md bg-primary/10 text-primary text-xs flex items-center justify-center font-bold">2</span>
                    What is your offer & commitment model?
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Real validation requires measuring skin-in-the-game. How will you test willingness to pay?
                  </p>
                </div>

                {/* 3 Offer Models */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {OFFER_MODELS.map((o) => (
                    <div
                      key={o.id}
                      onClick={() => handleOfferTypeChange(o.id)}
                      className={`cursor-pointer rounded-xl p-4 border transition-all flex flex-col justify-between ${
                        offerType === o.id
                          ? "border-primary bg-primary/5 ring-1 ring-primary shadow-sm"
                          : "border-border/60 bg-card hover:border-border"
                      }`}
                    >
                      <div className="space-y-2">
                        <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-medium ${o.badgeColor}`}>
                          {o.badge}
                        </span>
                        <div className="font-semibold text-sm text-foreground">{o.title}</div>
                        <p className="text-xs text-muted-foreground">{o.description}</p>
                      </div>
                      <div className="mt-4 pt-2 border-t border-border/40 flex justify-end">
                        {offerType === o.id && <CheckCircle2 className="w-4 h-4 text-primary" />}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Offer Pricing Inputs */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-muted/20 p-4 rounded-xl border border-border/60">
                  {offerType === "deposit" && (
                    <div>
                      <label className="text-xs font-semibold text-foreground block mb-1">
                        Deposit Amount ($ USD)
                      </label>
                      <div className="relative">
                        <DollarSign className="w-3.5 h-3.5 absolute left-3 top-3 text-muted-foreground" />
                        <Input
                          type="number"
                          value={depositAmount}
                          onChange={(e) => handleDepositChange(e.target.value)}
                          className="pl-8 text-sm bg-card"
                          placeholder="20"
                        />
                      </div>
                      <span className="text-[11px] text-muted-foreground mt-1 block">
                        Typical deposits: $10, $20, or $50
                      </span>
                    </div>
                  )}

                  <div>
                    <label className="text-xs font-semibold text-foreground block mb-1">
                      {offerType === "waitlist" ? "Expected Target Price ($/mo)" : "Target Retail Price ($/mo)"}
                    </label>
                    <div className="relative">
                      <DollarSign className="w-3.5 h-3.5 absolute left-3 top-3 text-muted-foreground" />
                      <Input
                        type="number"
                        value={priceAnchor}
                        onChange={(e) => handlePriceChange(e.target.value)}
                        className="pl-8 text-sm bg-card"
                        placeholder="49"
                      />
                    </div>
                    <span className="text-[11px] text-muted-foreground mt-1 block">
                      Shown on page as anchor price
                    </span>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="text-xs font-semibold text-foreground block mb-1">
                      Button CTA Text
                    </label>
                    <Input
                      value={ctaText}
                      onChange={(e) => setCtaText(e.target.value)}
                      className="text-sm bg-card"
                      placeholder="Reserve Founder Spot"
                    />
                  </div>
                </div>

                {/* Page Copy & Branding */}
                <div className="space-y-4 bg-muted/20 p-4 rounded-xl border border-border/60">
                  <div className="text-xs font-semibold text-foreground flex items-center gap-2">
                    <Layers className="w-3.5 h-3.5 text-primary" /> Page Copy & Branding
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-foreground block mb-1">
                      Subheadline
                    </label>
                    <textarea
                      rows={2}
                      value={subheadline}
                      onChange={(e) => setSubheadline(e.target.value)}
                      placeholder={effectiveSubheadline}
                      className="w-full text-sm rounded-md border border-input bg-card px-3 py-2 text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="text-xs font-semibold text-foreground block mb-1">
                        Badge / Positioning
                      </label>
                      <Input
                        value={positioningText}
                        onChange={(e) => setPositioningText(e.target.value)}
                        placeholder={effectivePositioning}
                        className="text-sm bg-card"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-foreground block mb-1">
                        Brand Name (shown on page)
                      </label>
                      <Input
                        value={brandName}
                        onChange={(e) => setBrandName(e.target.value)}
                        placeholder={productName || "Client brand"}
                        className="text-sm bg-card"
                      />
                    </div>
                  </div>
                  <AccentColorField value={accentColor} onChange={setAccentColor} />
                </div>

                {/* Intent Survey */}
                <div className="space-y-3 bg-muted/20 p-4 rounded-xl border border-border/60">
                  <div className="flex items-center justify-between">
                    <div className="text-xs font-semibold text-foreground flex items-center gap-2">
                      <HelpCircle className="w-3.5 h-3.5 text-primary" /> Intent Survey
                    </div>
                    <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
                      <input
                        type="checkbox"
                        checked={surveyEnabled}
                        onChange={(e) => setSurveyEnabled(e.target.checked)}
                        className="rounded border-border"
                      />
                      Ask before signup
                    </label>
                  </div>
                  {surveyEnabled && <SurveyBuilder value={survey} onChange={setSurvey} />}
                </div>

                <div className="flex items-center justify-between pt-4">
                  <Button variant="ghost" onClick={() => setStep(1)} className="gap-2">
                    <ArrowLeft className="w-4 h-4" /> Back
                  </Button>
                  <Button onClick={() => setStep(3)} className="gap-2">
                    Next: Choose Template <ArrowRight className="w-4 h-4" />
                  </Button>
                </div>
              </motion.div>
            )}

            {/* STEP 3: Template & Launch */}
            {step === 3 && (
              <motion.div
                key="step-3"
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 10 }}
                className="space-y-6"
              >
                <div className="space-y-1">
                  <h2 className="text-lg font-semibold text-foreground flex items-center gap-2">
                    <span className="w-6 h-6 rounded-md bg-primary/10 text-primary text-xs flex items-center justify-center font-bold">3</span>
                    Pick a Template & Launch
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Select the public layout that best highlights your value proposition.
                  </p>
                </div>

                {/* Template Selection Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {PAGE_TEMPLATES.map((t) => (
                    <div
                      key={t.id}
                      onClick={() => setSelectedTemplate(t.id)}
                      className={`cursor-pointer rounded-xl p-4 border transition-all ${
                        selectedTemplate === t.id
                          ? "border-primary bg-primary/5 ring-1 ring-primary shadow-sm"
                          : "border-border/60 bg-card hover:border-border"
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="font-semibold text-sm text-foreground">{t.name}</span>
                        {selectedTemplate === t.id && <CheckCircle2 className="w-4 h-4 text-primary" />}
                      </div>
                      <Badge variant="default" className="text-[10px] mb-2 font-mono">
                        {t.tag}
                      </Badge>
                      <p className="text-xs text-muted-foreground">{t.description}</p>
                    </div>
                  ))}
                </div>

                {/* Per-variant copy */}
                <div className="bg-muted/20 border border-border/60 rounded-xl p-4 space-y-3">
                  <div className="text-xs font-semibold text-foreground flex items-center gap-2">
                    <Layers className="w-3.5 h-3.5 text-primary" /> Variant Copy (A/B)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {([
                      { key: "A" as const, headline: variantAHeadline, setHeadline: setVariantAHeadline, cta: variantACta, setCta: setVariantACta, fallbackHeadline: oneLiner, fallbackCta: ctaText },
                      { key: "B" as const, headline: variantBHeadline, setHeadline: setVariantBHeadline, cta: variantBCta, setCta: setVariantBCta, fallbackHeadline: `Automate your workflow with ${productName || "your product"}`, fallbackCta: ctaText },
                    ]).map((v) => (
                      <div key={v.key} className="space-y-2 rounded-lg border border-border/50 bg-card p-3">
                        <Badge variant={v.key === "A" ? "blue" : "default"} className="text-[10px] font-mono">
                          Variant {v.key}
                        </Badge>
                        <div>
                          <label className="text-[11px] font-semibold text-foreground block mb-1">Headline</label>
                          <Input
                            value={v.headline}
                            onChange={(e) => v.setHeadline(e.target.value)}
                            placeholder={v.fallbackHeadline || "Variant headline"}
                            className="text-xs bg-background"
                          />
                        </div>
                        <div>
                          <label className="text-[11px] font-semibold text-foreground block mb-1">CTA Text</label>
                          <Input
                            value={v.cta}
                            onChange={(e) => v.setCta(e.target.value)}
                            placeholder={v.fallbackCta || "Get Early Access"}
                            className="text-xs bg-background"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                  <span className="text-[11px] text-muted-foreground block">
                    Each variant gets its own public page (<span className="font-mono">/p/{activeSlug}</span> and{" "}
                    <span className="font-mono">/p/{activeSlug}-b</span>) so traffic and conversions attribute per variant.
                  </span>
                </div>

                {/* Automated 7-Day Sprint Defaults Info Box */}
                <div className="bg-muted/30 border border-border/60 rounded-xl p-4 space-y-2 text-xs">
                  <div className="font-semibold text-foreground flex items-center gap-1.5">
                    <Zap className="w-4 h-4 text-amber-500" />
                    Automated 7-Day Sprint Configuration
                  </div>
                  <ul className="text-muted-foreground space-y-1 pl-5 list-disc">
                    <li>Experiment status set to <strong className="text-foreground">Running</strong> for 7 days.</li>
                    <li>2 A/B variant pages published (one per variant) for attribution.</li>
                    <li>Meta, Google Ads, and LinkedIn conversion webhooks ready to receive traffic.</li>
                  </ul>
                </div>

                <div className="flex items-center justify-between pt-4">
                  <Button variant="ghost" onClick={() => setStep(2)} className="gap-2">
                    <ArrowLeft className="w-4 h-4" /> Back
                  </Button>
                  <Button
                    onClick={handleLaunch}
                    disabled={loading}
                    className="bg-primary text-primary-foreground gap-2 font-semibold shadow-md hover:shadow-lg transition-all"
                  >
                    {loading ? (
                      "Launching Smoke Test..."
                    ) : (
                      <>
                        <Zap className="w-4 h-4 text-amber-400 fill-amber-400" />
                        Launch 60-Second Smoke Test
                      </>
                    )}
                  </Button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Right Column: Live Landing Page Preview Card (5 cols) */}
        <div className="lg:col-span-5 sticky top-8">
          <PreviewPanel
            page={previewPage}
            slug={activeSlug}
            variant={previewVariant}
            onVariantChange={setPreviewVariant}
          />
        </div>
      </div>
      )}

      {/* Quota Limit Guard Modal */}
      <QuotaGuardModal
        open={quotaModalOpen}
        onClose={() => setQuotaModalOpen(false)}
        resource={quotaDetail.resource || "activeExperiments"}
        current={quotaDetail.current}
        limit={quotaDetail.limit}
        description={quotaDetail.message}
      />
    </div>
  );
}
