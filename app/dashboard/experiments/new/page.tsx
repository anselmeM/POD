"use client";

import React, { useEffect, useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowLeft, ArrowRight, Sparkles, Zap, DollarSign, CheckCircle2,
  Clock, Globe, Layers, Check, ExternalLink, ShieldCheck, HelpCircle,
  Copy, Megaphone, Share2
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import type { LandingPage, Project } from "@/lib/types";
import { QuotaGuardModal } from "@/components/billing/quota-guard-modal";
import { SurveyBuilder } from "@/components/wizard/survey-builder";
import { LivePagePreview } from "@/components/wizard/live-page-preview";
import { DEFAULT_SURVEY_CONFIG, serializeSurveyConfig, type SurveyConfig } from "@/lib/survey";

type OfferType = "deposit" | "paid" | "waitlist";
type TemplateType = "hero" | "problem" | "minimal" | "social-proof" | "pricing";

const INSPIRATION_PITCHES = [
  { label: "B2B SaaS", name: "DocuFlow AI", pitch: "Reconcile vendor invoices and receipts automatically in 15 seconds" },
  { label: "Dev Tool", name: "QueryPulse", pitch: "Detect slow database queries and N+1 leaks before code hits production" },
  { label: "Creator / Solo", name: "CourseFunnel", pitch: "Turn short-form video viewers into paying cohort members in 2 taps" },
  { label: "Agency Ops", name: "ClientSync", pitch: "Automated weekly client status reports generated from your Slack and GitHub" },
];

function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

export default function NewExperimentPage() {
  const router = useRouter();

  // Current Step: 1 (Concept) -> 2 (Offer) -> 3 (Template & Launch)
  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Step 1: Concept
  const [productName, setProductName] = useState("");
  const [oneLiner, setOneLiner] = useState("");
  const [customSlug, setCustomSlug] = useState("");
  const [slugModified, setSlugModified] = useState(false);

  // Step 2: The Offer & WTP Model
  const [offerType, setOfferType] = useState<OfferType>("deposit");
  const [priceAnchor, setPriceAnchor] = useState("49");
  const [depositAmount, setDepositAmount] = useState("20");
  const [ctaText, setCtaText] = useState("Reserve Founder Spot ($20)");

  // Step 3: Landing Page Template
  const [selectedTemplate, setSelectedTemplate] = useState<TemplateType>("hero");

  // Step 2 extras: page copy, branding and the intent survey
  const [subheadline, setSubheadline] = useState("");
  const [positioningText, setPositioningText] = useState("");
  const [brandName, setBrandName] = useState("");
  const [accentColor, setAccentColor] = useState("#2563eb");
  const [surveyEnabled, setSurveyEnabled] = useState(true);
  const [survey, setSurvey] = useState<SurveyConfig>(DEFAULT_SURVEY_CONFIG);

  // Step 3 extras: per-variant copy and the preview tab
  const [variantAHeadline, setVariantAHeadline] = useState("");
  const [variantACta, setVariantACta] = useState("");
  const [variantBHeadline, setVariantBHeadline] = useState("");
  const [variantBCta, setVariantBCta] = useState("");
  const [previewVariant, setPreviewVariant] = useState<"A" | "B">("A");

  // Projects & Workspace context
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectId, setProjectId] = useState("");

  // Submitting & Quota State
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [quotaModalOpen, setQuotaModalOpen] = useState(false);
  const [quotaDetail, setQuotaDetail] = useState<{ current?: number; limit?: number; message?: string; resource?: "activeExperiments" | "landingPages" | "teamMembers" }>({});
  const [launchSuccess, setLaunchSuccess] = useState<{
    slug: string;
    slugB: string;
    experimentId: string;
    name: string;
  } | null>(null);
  const [copiedLink, setCopiedLink] = useState<"A" | "B" | null>(null);

  const handleCopyLink = (which: "A" | "B") => {
    if (launchSuccess && typeof window !== "undefined") {
      const slug = which === "A" ? launchSuccess.slug : launchSuccess.slugB;
      const url = `${window.location.origin}/p/${slug}`;
      navigator.clipboard.writeText(url);
      setCopiedLink(which);
      setTimeout(() => setCopiedLink(null), 2000);
    }
  };

  // Computed slug
  const activeSlug = useMemo(() => {
    if (slugModified && customSlug.trim()) return slugify(customSlug);
    return slugify(productName) || "my-product-test";
  }, [productName, customSlug, slugModified]);

  // Money fields are stored in cents everywhere else in the app (public page,
  // intent modal, landing-page editor) while this wizard collects dollars.
  const priceAnchorCents = Math.round((Number(priceAnchor) || 49) * 100);
  const depositAmountCents = Math.round((Number(depositAmount) || 20) * 100);

  const effectivePositioning =
    positioningText.trim() ||
    (offerType === "deposit" ? "Refundable Deposit" : offerType === "paid" ? "Paid Early Access" : "High-Intent Waitlist");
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

  // Load existing projects safely
  useEffect(() => {
    fetch("/api/projects")
      .then(async (r) => {
        try {
          const text = await r.text();
          return text?.trim() ? JSON.parse(text) : { data: [] };
        } catch {
          return { data: [] };
        }
      })
      .then((j) => {
        const list: Project[] = j.data || [];
        setProjects(list);
      })
      .catch(() => {});
  }, []);

  // Update default CTA when offer model changes
  const handleOfferTypeChange = (type: OfferType) => {
    setOfferType(type);
    if (type === "deposit") {
      setCtaText(`Reserve Founder Spot ($${depositAmount || "20"})`);
    } else if (type === "paid") {
      setCtaText(`Get Early Access ($${priceAnchor || "49"}/mo)`);
    } else {
      setCtaText("Request Founder Access");
    }
  };

  const handleDepositChange = (amount: string) => {
    setDepositAmount(amount);
    if (offerType === "deposit") {
      setCtaText(`Reserve Founder Spot ($${amount || "20"})`);
    }
  };

  const handlePriceChange = (price: string) => {
    setPriceAnchor(price);
    if (offerType === "paid") {
      setCtaText(`Get Early Access ($${price || "49"}/mo)`);
    }
  };

  const applyInspiration = (item: typeof INSPIRATION_PITCHES[0]) => {
    setProductName(item.name);
    setOneLiner(item.pitch);
    setSlugModified(false);
  };

  // Safe response parser that prevents SyntaxError on empty, HTML, or proxy responses
  async function parseApiResponse<T = any>(
    res: Response,
    actionName: string
  ): Promise<{ ok: boolean; status: number; data?: T; error?: string; upgradeRequired?: boolean; current?: number; limit?: number }> {
    let text = "";
    try {
      text = await res.text();
    } catch {
      return {
        ok: false,
        status: res.status || 0,
        error: `Network error while reading response for ${actionName}.`,
      };
    }

    let json: any = null;
    if (text && text.trim().length > 0) {
      try {
        json = JSON.parse(text);
      } catch {
        const cleanSnippet = text.replace(/<[^>]*>?/gm, " ").trim().replace(/\s+/g, " ").slice(0, 160);
        return {
          ok: false,
          status: res.status,
          error: `Server responded with non-JSON (${res.status}) during ${actionName}: ${cleanSnippet || res.statusText || "Unexpected response"}`,
        };
      }
    }

    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        data: json,
        error: json?.error || json?.message || `Failed to ${actionName} (HTTP ${res.status})`,
        upgradeRequired: Boolean(json?.upgradeRequired || res.status === 402),
        current: json?.current,
        limit: json?.limit,
      };
    }

    return {
      ok: true,
      status: res.status,
      data: json,
    };
  }

  // Launch the 60-second test
  const handleLaunch = async () => {
    setError("");
    if (!productName.trim()) {
      setError("Please provide a product name.");
      setStep(1);
      return;
    }
    if (!oneLiner.trim()) {
      setError("Please provide a one-line value proposition.");
      setStep(1);
      return;
    }

    setLoading(true);

    try {
      // Step A: Ensure target project exists
      // If an existing project matches this product name exactly, reuse it; otherwise create a fresh project
      const matched = projects.find(
        (p) => p.name.trim().toLowerCase() === productName.trim().toLowerCase()
      );
      let targetProjectId = matched?.id;

      if (!targetProjectId) {
        const projRes = await fetch("/api/projects", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            productName: productName.trim(),
            description: oneLiner.trim(),
          }),
        });
        const projResult = await parseApiResponse<{ project: { id: string } }>(projRes, "create project");
        if (!projResult.ok || !projResult.data?.project?.id) {
          throw new Error(projResult.error || "Failed to create project");
        }
        targetProjectId = projResult.data.project.id;
      }

      // Step B: Create the 7-Day Sprint Experiment
      const now = new Date();
      const in7Days = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

      const expRes = await fetch("/api/experiments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: `${productName.trim()} Smoke Test`,
          projectId: targetProjectId,
          budget: 100,
          channel: ["meta", "linkedin", "google"],
          status: "running",
          startDate: now.toISOString(),
          endDate: in7Days.toISOString(),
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

      const expResult = await parseApiResponse<{ data: { id: string; variants?: { id: string }[] } }>(expRes, "create experiment");
      if (!expResult.ok || !expResult.data?.data?.id) {
        if (expResult.status === 402 || expResult.upgradeRequired) {
          setQuotaDetail({ current: expResult.current, limit: expResult.limit, message: expResult.error, resource: "activeExperiments" });
          setQuotaModalOpen(true);
          setLoading(false);
          return;
        }
        throw new Error(expResult.error || "Failed to create experiment");
      }

      const experimentId = expResult.data.data.id;
      const createdVariants = expResult.data.data.variants || [];

      // Step C: Publish one public landing page per variant so the A/B
      // traffic split attributes to variant-level counters.
      const sharedPage = {
        projectId: targetProjectId,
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

      const createVariantPage = async (variant: "A" | "B", variantId?: string) => {
        const isA = variant === "A";
        const res = await fetch("/api/landing-pages", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...sharedPage,
            variantId,
            name: `${productName.trim()} — Smoke Test Page${isA ? "" : " (Variant B)"}`,
            headline: isA ? variantAHeadlineValue : variantBHeadlineValue,
            cta: isA ? variantACtaValue : variantBCtaValue,
            slug: isA ? activeSlug : `${activeSlug}-b`,
          }),
        });
        return parseApiResponse<{ data: { slug: string } }>(res, `create landing page ${variant}`);
      };

      const lpA = await createVariantPage("A", createdVariants[0]?.id);
      if (!lpA.ok || !lpA.data?.data) {
        if (lpA.status === 402 || lpA.upgradeRequired) {
          setQuotaDetail({ current: lpA.current, limit: lpA.limit, message: lpA.error, resource: "landingPages" });
          setQuotaModalOpen(true);
          setLoading(false);
          return;
        }
        throw new Error(lpA.error || "Failed to create landing page A");
      }

      const lpB = await createVariantPage("B", createdVariants[1]?.id);
      if (!lpB.ok || !lpB.data?.data) {
        if (lpB.status === 402 || lpB.upgradeRequired) {
          setQuotaDetail({ current: lpB.current, limit: lpB.limit, message: lpB.error, resource: "landingPages" });
          setQuotaModalOpen(true);
          setLoading(false);
          return;
        }
        throw new Error(lpB.error || "Failed to create landing page B");
      }

      const finalSlug = lpA.data.data.slug || activeSlug;
      const finalSlugB = lpB.data.data.slug || `${activeSlug}-b`;

      // Attempt to immediately launch the live page in a new browser tab
      try {
        if (typeof window !== "undefined") {
          window.open(`/p/${finalSlug}`, "_blank");
        }
      } catch {}

      // Reveal the launch celebration screen with direct actions
      setLaunchSuccess({
        slug: finalSlug,
        slugB: finalSlugB,
        experimentId,
        name: productName.trim(),
      });
      setLoading(false);
    } catch (err) {
      setError((err as Error).message);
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
          {[
            { num: 1, label: "Concept" },
            { num: 2, label: "Offer & Pricing" },
            { num: 3, label: "Launch" },
          ].map((s) => (
            <button
              key={s.num}
              type="button"
              onClick={() => setStep(s.num as 1 | 2 | 3)}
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
        <Card className="border-emerald-500/40 bg-gradient-to-b from-emerald-500/10 via-card to-card overflow-hidden shadow-2xl">
          <CardContent className="p-8 sm:p-12 text-center space-y-6 max-w-2xl mx-auto">
            <div className="w-16 h-16 rounded-2xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center justify-center mx-auto shadow-lg shadow-emerald-500/20">
              <CheckCircle2 className="w-9 h-9" />
            </div>

            <div className="space-y-2">
              <Badge variant="green" className="text-xs px-3 py-1 uppercase tracking-wider font-bold">
                🚀 Smoke Test Live & Deployed
              </Badge>
              <h2 className="text-2xl sm:text-3xl font-bold text-foreground">
                {launchSuccess.name} is Live!
              </h2>
              <p className="text-sm text-muted-foreground max-w-md mx-auto">
                Your public smoke-test landing page is published and ready to capture visitor intent and willingness-to-pay.
              </p>
            </div>

            {/* Live Link Callout — one page per variant */}
            <div className="space-y-2">
              {[
                { key: "A" as const, label: "Variant A", slug: launchSuccess.slug },
                { key: "B" as const, label: "Variant B", slug: launchSuccess.slugB },
              ].map((item) => (
                <div
                  key={item.key}
                  className="p-3 rounded-2xl bg-muted/40 border border-border flex flex-col sm:flex-row items-center justify-between gap-3 text-left"
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <Globe className="w-4 h-4 text-primary shrink-0" />
                    <Badge variant="default" className="text-[10px] font-mono shrink-0">
                      {item.label}
                    </Badge>
                    <div className="truncate font-mono text-xs text-foreground font-semibold">
                      /p/{item.slug}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 w-full sm:w-auto shrink-0">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => handleCopyLink(item.key)}
                      className="text-xs h-9 gap-1.5 flex-1 sm:flex-none cursor-pointer"
                    >
                      {copiedLink === item.key ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedLink === item.key ? "Copied" : "Copy Link"}</span>
                    </Button>
                    <Link
                      href={`/p/${item.slug}`}
                      target="_blank"
                      className="flex-1 sm:flex-none"
                    >
                      <Button
                        size="sm"
                        className="bg-primary text-primary-foreground text-xs h-9 gap-1.5 w-full font-bold shadow-md cursor-pointer"
                      >
                        <span>Open Page</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </Button>
                    </Link>
                  </div>
                </div>
              ))}
            </div>

            {/* Next Steps Buttons */}
            <div className="grid sm:grid-cols-2 gap-3 pt-4 border-t border-border/50">
              <Link href="/dashboard/traffic">
                <Button
                  variant="secondary"
                  className="w-full justify-center gap-2 text-xs py-5 cursor-pointer"
                >
                  <Megaphone className="w-4 h-4 text-primary" />
                  <span>Start Google Ads Campaign</span>
                </Button>
              </Link>
              <Link href={`/dashboard/experiments/${launchSuccess.experimentId}`}>
                <Button
                  className="w-full justify-center gap-2 text-xs py-5 bg-card hover:bg-muted border border-border text-foreground cursor-pointer"
                >
                  <span>View Experiment Analytics</span>
                  <ArrowRight className="w-4 h-4" />
                </Button>
              </Link>
            </div>
          </CardContent>
        </Card>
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
                      if (!productName.trim()) {
                        setError("Product name is required.");
                        return;
                      }
                      if (!oneLiner.trim()) {
                        setError("One-line value proposition is required.");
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
                  {[
                    {
                      id: "deposit" as OfferType,
                      title: "Refundable Deposit",
                      badge: "Strongest Signal",
                      badgeColor: "bg-emerald-500/10 text-emerald-500 border-emerald-500/20",
                      desc: "Visitors pay a small deposit to lock founder pricing. 100% money-back guarantee.",
                    },
                    {
                      id: "paid" as OfferType,
                      title: "Paid Early Access",
                      badge: "Direct Checkout",
                      badgeColor: "bg-blue-500/10 text-blue-500 border-blue-500/20",
                      desc: "Display full monthly/annual price and capture checkout intent before building.",
                    },
                    {
                      id: "waitlist" as OfferType,
                      title: "High-Intent Waitlist",
                      badge: "Low Friction",
                      badgeColor: "bg-amber-500/10 text-amber-500 border-amber-500/20",
                      desc: "Collect verified work email + willingness-to-pay budget survey questions.",
                    },
                  ].map((o) => (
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
                        <p className="text-xs text-muted-foreground">{o.desc}</p>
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
                  <div>
                    <label className="text-xs font-semibold text-foreground block mb-1">
                      Accent Color
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={accentColor}
                        onChange={(e) => setAccentColor(e.target.value)}
                        aria-label="Accent color"
                        className="h-9 w-12 rounded-md border border-input bg-card p-1 cursor-pointer"
                      />
                      <Input
                        value={accentColor}
                        onChange={(e) => setAccentColor(e.target.value)}
                        className="w-32 font-mono text-xs bg-card"
                      />
                    </div>
                  </div>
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
                  {[
                    {
                      id: "hero" as TemplateType,
                      name: "Hero Direct",
                      tag: "Recommended for SaaS",
                      desc: "Centered value proposition with a bold CTA and live proof stats.",
                    },
                    {
                      id: "problem" as TemplateType,
                      name: "Problem / Solution",
                      tag: "Best for B2B Pain Points",
                      desc: "Contrasts painful current workflows against your automated solution.",
                    },
                    {
                      id: "minimal" as TemplateType,
                      name: "Minimalist Focus",
                      tag: "High Conversion",
                      desc: "Ultra-fast loading, distraction-free hero with a single CTA.",
                    },
                    {
                      id: "social-proof" as TemplateType,
                      name: "Social Proof",
                      tag: "Trust-First",
                      desc: "Leads with ratings and testimonials before the call to action.",
                    },
                    {
                      id: "pricing" as TemplateType,
                      name: "Pricing Showcase",
                      tag: "Monetization",
                      desc: "Feature checklist and price framing for paid early access offers.",
                    },
                  ].map((t) => (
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
                      <p className="text-xs text-muted-foreground">{t.desc}</p>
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
          <Card className="border-border/80 shadow-md bg-card overflow-hidden">
            <div className="px-4 py-3 border-b border-border/60 bg-muted/40 flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <div className="w-2.5 h-2.5 rounded-full bg-red-500/70" />
                <div className="w-2.5 h-2.5 rounded-full bg-amber-500/70" />
                <div className="w-2.5 h-2.5 rounded-full bg-emerald-500/70" />
                <span className="text-[11px] font-mono text-muted-foreground ml-2">Live Page Preview</span>
              </div>
              <Badge variant="green" className="text-[10px]">
                Ready to Publish
              </Badge>
            </div>

            <CardContent className="p-6 space-y-6">
              {/* Browser Address Bar Preview */}
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-muted/50 border border-border/40 text-xs font-mono text-muted-foreground">
                <Globe className="w-3.5 h-3.5 text-primary shrink-0" />
                <span className="truncate">
                  yourdomain.com/p/<span className="text-foreground font-semibold">{previewVariant === "A" ? activeSlug : `${activeSlug}-b`}</span>
                </span>
              </div>

              {/* Variant tabs */}
              <div className="flex items-center gap-1.5">
                {(["A", "B"] as const).map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setPreviewVariant(v)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-all cursor-pointer ${
                      previewVariant === v
                        ? "bg-primary/10 border-primary/40 text-primary"
                        : "border-border/60 text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Variant {v}
                  </button>
                ))}
                <span className="ml-auto text-[10px] text-muted-foreground capitalize">
                  {selectedTemplate.replace("-", " ")} template
                </span>
              </div>

              {/* Real template render (scaled, non-interactive) */}
              <LivePagePreview page={previewPage} />

              {/* Founder Checklist Summary */}
              <div className="space-y-2 pt-2 text-xs border-t border-border/40">
                <div className="font-semibold text-foreground text-[11px]">Included with 1-Click Launch:</div>
                <div className="flex items-center gap-2 text-muted-foreground">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                  <span>Custom public URL with UTM tracking</span>
                </div>
                <div className="flex items-center gap-2 text-muted-foreground">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                  <span>Meta, Google & LinkedIn ad webhook ready</span>
                </div>
                <div className="flex items-center gap-2 text-muted-foreground">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                  <span>Willingness-to-pay intent analytics</span>
                </div>
              </div>
            </CardContent>
          </Card>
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
