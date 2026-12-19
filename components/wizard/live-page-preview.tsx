"use client";

import React from "react";
import type { LandingPage } from "@/lib/types";
import { templateRenderers } from "@/app/p/[slug]/templates";

/**
 * Renders the real public template component (the same one served at
 * /p/[slug]) inside a scaled, non-interactive viewport, so the wizard preview
 * always matches what the client will actually see.
 */
export function LivePagePreview({ page }: { page: LandingPage }) {
  const Renderer = templateRenderers[page.template] || templateRenderers.hero;
  const scale = 0.46;

  return (
    <div className="relative h-[520px] w-full overflow-hidden rounded-xl border border-border/60 bg-slate-950">
      <div
        className="pointer-events-none origin-top-left"
        style={{
          width: 900,
          height: Math.round(520 / scale),
          transform: `scale(${scale})`,
        }}
      >
        <Renderer page={page} />
      </div>
    </div>
  );
}
