"use client";

import React, { useState } from "react";
import { motion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import type { LandingPage } from "@/lib/types";
import { fadeIn, stagger, getStoredTrackingParams, accentOf } from "./shared";
import { AccentBadge, BrandMark } from "./branding";
import { IntentModal } from "./IntentModal";

/** Layout-only template: problem copy comes from the page fields (no hardcoded claims). */
export function ProblemTemplate({ page }: { page: LandingPage }) {
  const [modalOpen, setModalOpen] = useState(false);

  const handleCta = () => {
    fetch("/api/track", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        slug: page.slug,
        eventType: "cta_click",
        metadata: getStoredTrackingParams(),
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
        className="max-w-3xl mx-auto px-6 py-24"
      >
        <BrandMark name={page.brandName} className="text-center text-slate-400" />
        <motion.div variants={fadeIn} className="text-center mb-16">
          <AccentBadge
            label={page.positioning || "Problem"}
            color={accentOf(page)}
            className="mb-6"
          />
          <h1 className="text-4xl md:text-5xl font-bold mb-6">{page.headline}</h1>
          <p className="text-xl text-slate-300">{page.subheadline}</p>
        </motion.div>
        <motion.div variants={fadeIn} className="text-center">
          <button
            onClick={handleCta}
            style={{ backgroundColor: accentOf(page) }}
            className="px-8 py-4 hover:opacity-90 text-white font-semibold rounded-xl text-lg transition-all cursor-pointer"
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
