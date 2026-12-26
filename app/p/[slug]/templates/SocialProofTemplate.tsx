"use client";

import React, { useState } from "react";
import { motion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import type { LandingPage } from "@/lib/types";
import { fadeIn, stagger, getStoredTrackingParams, accentOf } from "./shared";
import { AccentBadge, BrandMark } from "./branding";
import { IntentModal } from "./IntentModal";

/** Layout-only template: all copy comes from the page fields (no fabricated proof). */
export function SocialProofTemplate({ page }: { page: LandingPage }) {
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
        className="max-w-4xl mx-auto px-6 py-24 text-center"
      >
        <BrandMark name={page.brandName} className="text-slate-400" />
        {page.positioning && (
          <motion.div variants={fadeIn} className="mb-8">
            <AccentBadge label={page.positioning} color={accentOf(page)} />
          </motion.div>
        )}
        <motion.h1
          variants={fadeIn}
          className="text-4xl md:text-5xl font-bold mb-6"
        >
          {page.headline}
        </motion.h1>
        <motion.p
          variants={fadeIn}
          className="text-xl text-slate-300 mb-10 max-w-2xl mx-auto"
        >
          {page.subheadline}
        </motion.p>
        <motion.div variants={fadeIn}>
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
