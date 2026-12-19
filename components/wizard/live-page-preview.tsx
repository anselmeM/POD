"use client";

import React from "react";
import type { LandingPage } from "@/lib/types";
import { templateRenderers } from "@/app/p/[slug]/templates";

/** Virtual viewport the full-size template is laid out at before scaling. */
const PREVIEW_WIDTH = 900;
const PREVIEW_HEIGHT = 520;
const PREVIEW_SCALE = 0.46;

interface LivePagePreviewProps {
  page: LandingPage;
}

/**
 * Renders the real public template component (the same one served at
 * /p/[slug]) inside a scaled, non-interactive viewport, so the wizard preview
 * always matches what the client will actually see.
 */
export function LivePagePreview({ page }: LivePagePreviewProps) {
  const Renderer = templateRenderers[page.template] || templateRenderers.hero;

  return (
    <div
      className="relative w-full overflow-hidden rounded-xl border border-border/60 bg-slate-950"
      style={{ height: PREVIEW_HEIGHT }}
    >
      <div
        className="pointer-events-none origin-top-left"
        style={{
          width: PREVIEW_WIDTH,
          height: Math.round(PREVIEW_HEIGHT / PREVIEW_SCALE),
          transform: `scale(${PREVIEW_SCALE})`,
        }}
      >
        <Renderer page={page} />
      </div>
    </div>
  );
}
