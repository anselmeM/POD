"use client";

import React from "react";
import { Globe, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { LivePagePreview } from "@/components/wizard/live-page-preview";
import type { LandingPage } from "@/lib/types";

interface PreviewPanelProps {
  page: LandingPage;
  slug: string;
  variant: "A" | "B";
  onVariantChange: (variant: "A" | "B") => void;
}

const PREVIEW_VARIANTS = ["A", "B"] as const;

/** Right-hand live preview card in the smoke-test wizard. */
export function PreviewPanel({ page, slug, variant, onVariantChange }: PreviewPanelProps) {
  const previewSlug = variant === "A" ? slug : `${slug}-b`;

  return (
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
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-muted/50 border border-border/40 text-xs font-mono text-muted-foreground">
          <Globe className="w-3.5 h-3.5 text-primary shrink-0" />
          <span className="truncate">
            Public URL /p/<span className="text-foreground font-semibold">{previewSlug}</span>
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {PREVIEW_VARIANTS.map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => onVariantChange(option)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-all cursor-pointer ${
                variant === option
                  ? "bg-primary/10 border-primary/40 text-primary"
                  : "border-border/60 text-muted-foreground hover:text-foreground"
              }`}
            >
              Variant {option}
            </button>
          ))}
          <span className="ml-auto text-[10px] text-muted-foreground capitalize">
            {page.template.replace("-", " ")} template
          </span>
        </div>

        <LivePagePreview page={page} />

        <div className="space-y-2 pt-2 text-xs border-t border-border/40">
          <div className="font-semibold text-foreground text-[11px]">Included with 1-Click Launch:</div>
          {[
            "Two public variant URLs with UTM tracking",
            "Optional ad webhooks configurable in Settings",
            "Micro-survey price & friction analytics",
          ].map((item) => (
            <div key={item} className="flex items-center gap-2 text-muted-foreground">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
              <span>{item}</span>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
