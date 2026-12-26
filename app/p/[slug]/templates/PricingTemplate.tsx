"use client";

import React, { useState } from "react";
import { motion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import type { LandingPage } from "@/lib/types";
import { fadeIn, stagger, getStoredTrackingParams, accentOf } from "./shared";
import { AccentBadge, BrandMark } from "./branding";
import { IntentModal } from "./IntentModal";

/** Layout-only template: pricing claims come from page fields, not hardcoded offers. */
export function PricingTemplate({ page }: { page: LandingPage }) {
  const [modalOpen, setModalOpen] = useState(false);

  const handleCta = (tierName: string) => {
    fetch("/api/track", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        slug: page.slug,
        eventType: "pricing_interaction",
        metadata: { tier: tierName, ...getStoredTrackingParams() },
      }),
    }).catch(() => {});
    setModalOpen(true);
  };

  return (
    <div className="min-h-screen bg-slate-950 text-white">
      <motion.div
        initial="hidden"
        animate="visible"
        variants={stagger}
        className="max-w-2xl mx-auto px-6 py-24 text-center"
      >
        <BrandMark name={page.brandName} className="text-slate-400" />
        <motion.div variants={fadeIn} className="mb-8">
          <AccentBadge
            label={page.positioning || "Pricing"}
            color={accentOf(page, "#22c55e")}
          />
        </motion.div>
        <motion.h1
          variants={fadeIn}
          className="text-4xl md:text-5xl font-bold mb-4"
        >
          {page.headline}
        </motion.h1>
        <motion.p
          variants={fadeIn}
          className="text-xl text-slate-300 mb-10"
        >
          {page.subheadline}
        </motion.p>
        <motion.div
          variants={fadeIn}
          className="p-8 rounded-2xl bg-slate-900/50 border border-slate-800 mb-10"
        >
          <button
            onClick={() => handleCta("Pricing")}
            style={{ backgroundColor: accentOf(page) }}
            className="px-8 py-4 hover:opacity-90 text-white font-semibold rounded-xl text-lg transition-all w-full cursor-pointer"
          >
            {page.cta}
            <ArrowRight className="inline-block ml-2 w-5 h-5" />
          </button>
        </motion.div>
      </motion.div>
      <IntentModal page={page} isOpen={modalOpen} onClose={() => setModalOpen(false)} />
    </div>
  );
}
