"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Globe,
  Megaphone,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { LaunchedSmokeTest } from "@/lib/smoke-test";

interface LaunchSuccessProps {
  launch: LaunchedSmokeTest;
  copiedLink: "A" | "B" | null;
  onCopyLink: (variant: "A" | "B") => void;
}

/** Post-launch screen with the two live variant URLs and next-step links. */
export function LaunchSuccess({ launch, copiedLink, onCopyLink }: LaunchSuccessProps) {
  const variantLinks = [
    { key: "A" as const, label: "Variant A", slug: launch.slug },
    { key: "B" as const, label: "Variant B", slug: launch.slugB },
  ];

  return (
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
            {launch.name} is Live!
          </h2>
          <p className="text-sm text-muted-foreground max-w-md mx-auto">
            Your public smoke-test landing page is published and ready to capture visitor intent and willingness-to-pay.
          </p>
        </div>

        <div className="space-y-2">
          {variantLinks.map((item) => (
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
                  onClick={() => onCopyLink(item.key)}
                  className="text-xs h-9 gap-1.5 flex-1 sm:flex-none cursor-pointer"
                >
                  {copiedLink === item.key ? (
                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedLink === item.key ? "Copied" : "Copy Link"}</span>
                </Button>
                <Link href={`/p/${item.slug}`} target="_blank" className="flex-1 sm:flex-none">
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

        <div className="grid sm:grid-cols-2 gap-3 pt-4 border-t border-border/50">
          <Link href="/dashboard/traffic">
            <Button variant="secondary" className="w-full justify-center gap-2 text-xs py-5 cursor-pointer">
              <Megaphone className="w-4 h-4 text-primary" />
              <span>Start Google Ads Campaign</span>
            </Button>
          </Link>
          <Link href={`/dashboard/experiments/${launch.experimentId}`}>
            <Button className="w-full justify-center gap-2 text-xs py-5 bg-card hover:bg-muted border border-border text-foreground cursor-pointer">
              <span>View Experiment Analytics</span>
              <ArrowRight className="w-4 h-4" />
            </Button>
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}
