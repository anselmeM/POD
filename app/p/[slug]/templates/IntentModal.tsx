"use client";

import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowRight, CheckCircle2, X, Sparkles, MessageSquare, DollarSign, ChevronRight
} from "lucide-react";
import type { LandingPage } from "@/lib/types";
import { parseSurveyConfig } from "@/lib/survey";
import { getStoredTrackingParams } from "./shared";

interface IntentModalProps {
  page: LandingPage;
  isOpen: boolean;
  onClose: () => void;
}

export function IntentModal({ page, isOpen, onClose }: IntentModalProps) {
  const surveyEnabled = page.surveyEnabled !== false;
  // Per-client survey copy/options configured in the wizard, with a safe
  // fallback for legacy or malformed values.
  const survey = parseSurveyConfig(page.surveyQuestions);
  const [step, setStep] = useState<1 | 2 | 3>(surveyEnabled ? 1 : 3);
  const [selectedProblem, setSelectedProblem] = useState("");
  const [customProblem, setCustomProblem] = useState("");
  const [selectedPrice, setSelectedPrice] = useState("");
  const [urgency, setUrgency] = useState("");

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [company, setCompany] = useState("");
  const [role, setRole] = useState("");
  const [loading, setLoading] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const effectiveProblem = selectedProblem === "Other" && customProblem ? customProblem : selectedProblem;

  const sendSurveyBeacon = async (problemVal: string, priceVal: string, urgencyVal?: string, userEmail?: string, userName?: string) => {
    try {
      let visitorId = "vis-anon";
      try {
        visitorId = localStorage.getItem("pod_vid") || "";
      } catch {}
      if (!visitorId) {
        visitorId = `vis-${Math.random().toString(36).slice(2, 9)}`;
        try { localStorage.setItem("pod_vid", visitorId); } catch {}
      }

      await fetch("/api/signals/survey", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug: page.slug,
          variantId: page.variantId || undefined,
          visitorId,
          problem: problemVal || "Not specified",
          willingPrice: priceVal || "Not specified",
          customNotes: urgencyVal || "",
          email: userEmail || "",
          name: userName || "",
        }),
      });
    } catch (err) {
      console.warn("Survey beacon failed:", err);
    }
  };

  // NOTE: the survey beacon is intentionally sent ONLY on final submit
  // (handleSubmit). Sending on each step navigation triple-counted the same
  // response (and tripled notifications) — see walkthrough W6.
  const handleStep1Next = () => {
    setStep(2);
  };

  const handleStep2Next = () => {
    setStep(3);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) return;
    setLoading(true);
    setSubmitError("");

    let visitorId = "vis-anon";
    try {
      visitorId = localStorage.getItem("pod_vid") || "";
    } catch {
      visitorId = `vis-${Math.random().toString(36).slice(2, 9)}`;
    }

    const trackingParams = getStoredTrackingParams();
    const leadSource = trackingParams.utm_source ? String(trackingParams.utm_source).toLowerCase() : "/p/" + page.slug;

    try {
      if (surveyEnabled && (effectiveProblem || selectedPrice)) {
        await sendSurveyBeacon(effectiveProblem, selectedPrice, urgency, email, name);
      }

      await fetch("/api/track", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug: page.slug,
          variantId: page.variantId || undefined,
          eventType: "lead_captured",
          visitorId,
          leadData: {
            name: name || "Anonymous Lead",
            email,
            company,
            role,
            source: leadSource,
            pricingInteraction: true,
          },
          metadata: {
            cta: page.cta,
            positioning: page.positioning,
            problemFriction: effectiveProblem,
            willingPrice: selectedPrice,
            urgency,
            ...trackingParams,
          },
        }),
      });

      setSubmitted(true);

      // Fire client-side pixel conversion events
      if (typeof window !== "undefined") {
        const w = window as unknown as {
          fbq?: (cmd: string, event: string, params?: Record<string, unknown>) => void;
          gtag?: (cmd: string, event: string, params?: Record<string, unknown>) => void;
          lintrk?: (cmd: string, params?: Record<string, unknown>) => void;
        };
        try {
          if (typeof w.fbq === "function") {
            w.fbq("track", "Lead", { content_name: page.name });
          }
          if (typeof w.gtag === "function") {
            w.gtag("event", "generate_lead", { event_label: page.slug });
            if (page.trackingPixels?.googleAdsId) {
              w.gtag("event", "conversion", {
                send_to: page.trackingPixels.googleAdsId,
                value: 1,
                currency: "USD",
              });
            }
          }
          if (typeof w.lintrk === "function") {
            w.lintrk("track");
          }
        } catch {}
      }
    } catch (err) {
      console.error("Failed to submit intent:", err);
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
        {/* Backdrop */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="absolute inset-0 bg-black/70 backdrop-blur-sm"
        />

        {/* Modal Window */}
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 20 }}
          className="relative w-full max-w-lg rounded-3xl bg-slate-900 border border-slate-800 p-6 sm:p-8 text-white shadow-2xl z-10"
        >
          <button
            onClick={onClose}
            className="absolute top-5 right-5 p-2 rounded-full text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>

          {!submitted ? (
            <div>
              {surveyEnabled && (
                <div className="flex items-center justify-between border-b border-slate-800 pb-3 mb-5 text-xs">
                  <div className="flex items-center gap-2">
                    <span className={`px-2 py-0.5 rounded-full font-medium ${step === 1 ? "bg-blue/20 text-blue border border-blue/30" : "text-slate-400"}`}>1. Bottleneck</span>
                    <ChevronRight className="w-3 h-3 text-slate-600" />
                    <span className={`px-2 py-0.5 rounded-full font-medium ${step === 2 ? "bg-blue/20 text-blue border border-blue/30" : "text-slate-400"}`}>2. Valuation</span>
                    <ChevronRight className="w-3 h-3 text-slate-600" />
                    <span className={`px-2 py-0.5 rounded-full font-medium ${step === 3 ? "bg-blue/20 text-blue border border-blue/30" : "text-slate-400"}`}>3. Reservation</span>
                  </div>
                  {step < 3 && (
                    <button
                      type="button"
                      onClick={() => setStep(3)}
                      className="text-[11px] text-slate-400 hover:text-white transition-colors cursor-pointer"
                    >
                      Skip questions →
                    </button>
                  )}
                </div>
              )}

              {step === 1 && surveyEnabled && (
                <div>
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue/10 border border-blue/20 text-xs font-semibold text-blue mb-3">
                    <MessageSquare className="w-3.5 h-3.5" /> 30-Second Micro-Survey
                  </div>
                  <h2 className="text-xl font-bold text-white mb-1.5">
                    {survey.problem.label}
                  </h2>
                  <p className="text-xs text-slate-300 mb-5 leading-relaxed">
                    Help us tailor our upcoming release to solve your most critical bottleneck first.
                  </p>

                  <div className="space-y-2 mb-4">
                    {survey.problem.options.map((option) => (
                      <button
                        key={option}
                        type="button"
                        onClick={() => setSelectedProblem(option)}
                        className={`w-full text-left p-3 rounded-xl border text-sm transition-all flex items-center justify-between cursor-pointer ${
                          selectedProblem === option
                            ? "bg-blue/15 border-blue text-white shadow-sm"
                            : "bg-slate-800/60 border-slate-700/80 text-slate-300 hover:bg-slate-800 hover:text-white"
                        }`}
                      >
                        <span>{option}</span>
                        <div
                          className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                            selectedProblem === option ? "border-blue bg-blue" : "border-slate-500"
                          }`}
                        >
                          {selectedProblem === option && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                        </div>
                      </button>
                    ))}
                  </div>

                  {selectedProblem === "Other" && (
                    <div className="mb-4">
                      <label className="block text-xs text-slate-300 mb-1 font-medium">Please specify:</label>
                      <input
                        type="text"
                        placeholder="Describe your biggest friction..."
                        value={customProblem}
                        onChange={(e) => setCustomProblem(e.target.value)}
                        className="w-full px-4 py-2.5 rounded-xl bg-slate-800/80 border border-slate-700 text-white placeholder:text-slate-500 focus:outline-none focus:border-blue text-sm"
                      />
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => setStep(3)}
                      className="text-xs text-slate-400 hover:text-white transition-colors cursor-pointer"
                    >
                      Skip directly to access
                    </button>
                    <button
                      type="button"
                      onClick={handleStep1Next}
                      disabled={!selectedProblem || (selectedProblem === "Other" && !customProblem.trim())}
                      className="py-2.5 px-5 rounded-xl bg-blue hover:bg-blue/90 text-white font-semibold text-sm transition-all disabled:opacity-40 flex items-center gap-1.5 cursor-pointer"
                    >
                      <span>Next: Valuation</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

              {step === 2 && surveyEnabled && (
                <div>
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue/10 border border-blue/20 text-xs font-semibold text-blue mb-3">
                    <DollarSign className="w-3.5 h-3.5" /> Willingness to Pay
                  </div>
                  <h2 className="text-xl font-bold text-white mb-1.5">
                    {survey.price.label}
                  </h2>
                  <p className="text-xs text-slate-300 mb-5 leading-relaxed">
                    Founding members lock in their selected tier for life upon release.
                  </p>

                  <div className="grid grid-cols-2 gap-2.5 mb-4">
                    {survey.price.options.map((price) => (
                      <button
                        key={price}
                        type="button"
                        onClick={() => setSelectedPrice(price)}
                        className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                          selectedPrice === price
                            ? "bg-blue/15 border-blue text-white shadow-sm"
                            : "bg-slate-800/60 border-slate-700/80 text-slate-300 hover:bg-slate-800 hover:text-white"
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className="font-bold text-white">{price}</span>
                          <div
                            className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                              selectedPrice === price ? "border-blue bg-blue" : "border-slate-500"
                            }`}
                          >
                            {selectedPrice === price && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>

                  <div className="mb-5">
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      How urgently do you need this?
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {["Urgent (This week)", "Next 30 days", "Just researching"].map((urg) => (
                        <button
                          key={urg}
                          type="button"
                          onClick={() => setUrgency(urg)}
                          className={`py-2 px-2 text-[11px] rounded-lg border text-center font-medium transition-all cursor-pointer ${
                            urgency === urg
                              ? "bg-blue/20 border-blue text-white"
                              : "bg-slate-800/60 border-slate-700 text-slate-400 hover:text-white"
                          }`}
                        >
                          {urg}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => setStep(1)}
                      className="text-xs text-slate-400 hover:text-white transition-colors cursor-pointer"
                    >
                      ← Back
                    </button>
                    <button
                      type="button"
                      onClick={handleStep2Next}
                      disabled={!selectedPrice}
                      className="py-2.5 px-5 rounded-xl bg-blue hover:bg-blue/90 text-white font-semibold text-sm transition-all disabled:opacity-40 flex items-center gap-1.5 cursor-pointer"
                    >
                      <span>Next: Reserve Access</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

              {(step === 3 || !surveyEnabled) && (
                <div>
                  {surveyEnabled && (effectiveProblem || selectedPrice) && (
                    <div className="mb-4 px-3 py-2 rounded-xl bg-blue/10 border border-blue/20 text-xs text-blue flex items-center justify-between">
                      <span className="truncate max-w-[280px]">
                        Target: {selectedPrice || "Standard"} • {effectiveProblem ? effectiveProblem.slice(0, 24) + "..." : "Early Access"}
                      </span>
                      <button
                        type="button"
                        onClick={() => setStep(1)}
                        className="text-[11px] underline text-blue/80 hover:text-white cursor-pointer ml-2 flex-shrink-0"
                      >
                        Edit
                      </button>
                    </div>
                  )}

                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue/10 border border-blue/20 text-xs font-semibold text-blue mb-4">
                    <Sparkles className="w-3.5 h-3.5" /> Early Access Priority
                  </div>

                  <h2 className="text-2xl font-bold text-white mb-2">
                    Join the Private Beta
                  </h2>
                  <p className="text-sm text-slate-300 mb-6 leading-relaxed">
                    We are onboarding our founding cohort this week. Reserve your spot to lock in 50% lifetime discount pricing.
                  </p>

                  <form onSubmit={handleSubmit} className="space-y-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1.5">
                        Your Name
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="Alex Morgan"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        className="w-full px-4 py-2.5 rounded-xl bg-slate-800/80 border border-slate-700 text-white placeholder:text-slate-500 focus:outline-none focus:border-blue text-sm"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1.5">
                        Work Email <span className="text-red-400">*</span>
                      </label>
                      <input
                        type="email"
                        required
                        placeholder="alex@company.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="w-full px-4 py-2.5 rounded-xl bg-slate-800/80 border border-slate-700 text-white placeholder:text-slate-500 focus:outline-none focus:border-blue text-sm"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-300 mb-1.5">
                          Company (Optional)
                        </label>
                        <input
                          type="text"
                          placeholder="Acme Inc."
                          value={company}
                          onChange={(e) => setCompany(e.target.value)}
                          className="w-full px-4 py-2.5 rounded-xl bg-slate-800/80 border border-slate-700 text-white placeholder:text-slate-500 focus:outline-none focus:border-blue text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-300 mb-1.5">
                          Role (Optional)
                        </label>
                        <input
                          type="text"
                          placeholder="Head of Ops"
                          value={role}
                          onChange={(e) => setRole(e.target.value)}
                          className="w-full px-4 py-2.5 rounded-xl bg-slate-800/80 border border-slate-700 text-white placeholder:text-slate-500 focus:outline-none focus:border-blue text-sm"
                        />
                      </div>
                    </div>

                    {submitError && (
                      <p className="mt-4 rounded-xl bg-red-500/10 border border-red-500/30 px-4 py-3 text-sm text-red-300">
                        {submitError}
                      </p>
                    )}

                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full mt-4 py-3.5 px-6 rounded-xl bg-blue hover:bg-blue/90 text-white font-semibold text-sm transition-all shadow-lg shadow-blue/20 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                    >
                      {loading ? (
                        "Confirming..."
                      ) : (
                        <>
                          <span>{page.cta} — Get Priority Access</span>
                          <ArrowRight className="w-4 h-4" />
                        </>
                      )}
                    </button>
                  </form>
                </div>
              )}
            </div>
          ) : (
            <div className="text-center py-6">
              <div className="w-14 h-14 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center mx-auto mb-4">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <h3 className="text-2xl font-bold text-white mb-2">
                You&apos;re on the priority list!
              </h3>
              <p className="text-sm text-slate-300 mb-6 leading-relaxed max-w-sm mx-auto">
                We&apos;ve recorded your priority reservation for {email}.
              </p>
              <div>
                <button
                  onClick={onClose}
                  className="px-6 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-sm font-medium transition-colors cursor-pointer"
                >
                  Close Window
                </button>
              </div>
            </div>
          )}
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
