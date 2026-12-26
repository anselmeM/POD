"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { LandingPage } from "@/lib/types";
import {
  buildCustomPageRawUrl,
  CUSTOM_PAGE_IFRAME_SANDBOX,
  parseCustomPageMessage,
} from "@/lib/custom-page";
import { IntentModal } from "./templates/IntentModal";
import { getStoredTrackingParams } from "./templates/shared";

/** Anonymous visitor ID shared with the parent shell / intent modal. */
function getVisitorId(): string {
  try {
    const existing = localStorage.getItem("pod_vid");
    if (existing) return existing;
    const created = `vis-${Math.random().toString(36).slice(2, 9)}`;
    localStorage.setItem("pod_vid", created);
    return created;
  } catch {
    return `vis-${Math.random().toString(36).slice(2, 9)}`;
  }
}

/**
 * Hosts an uploaded custom HTML page (template: "custom") inside a sandboxed,
 * opaque-origin iframe. The bridge script injected into the raw document
 * reports CTA clicks and scroll depth via postMessage; this trusted parent
 * shell fires the same tracking calls and opens the same IntentModal as the
 * built-in templates.
 */
export function CustomPageFrame({ page }: { page: LandingPage }) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const trackedScrolls = useRef<Record<number, boolean>>({});
  const [modalOpen, setModalOpen] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const handleMessage = (event: MessageEvent) => {
      const frame = iframeRef.current;
      // Only accept messages from this page's own iframe content window.
      if (!frame || event.source !== frame.contentWindow) return;
      const message = parseCustomPageMessage(event.data);
      if (!message) return;

      const visitorId = getVisitorId();
      const trackingParams = getStoredTrackingParams();

      if (message.type === "cta") {
        fetch("/api/track", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            slug: page.slug,
            variantId: page.variantId || undefined,
            eventType: "cta_click",
            visitorId,
            metadata: {
              ...trackingParams,
              ...(message.label ? { cta: message.label } : {}),
            },
          }),
        }).catch(() => {});
        setModalOpen(true);
        return;
      }

      if (message.type === "scroll" && !trackedScrolls.current[message.depth]) {
        trackedScrolls.current[message.depth] = true;
        fetch("/api/track", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            slug: page.slug,
            variantId: page.variantId || undefined,
            eventType: `scroll_${message.depth}`,
            visitorId,
            metadata: { depth: message.depth, ...trackingParams },
          }),
        }).catch(() => {});
      }
    };

    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, [page.slug, page.variantId]);

  if (!page.hasCustomHtml) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center px-6 py-24 text-center">
        <h1 className="text-xl font-bold mb-2">Custom HTML not uploaded yet</h1>
        <p className="text-sm text-text-secondary mb-6">
          Upload an index.html file from the landing page editor to publish this page.
        </p>
        <Link href="/dashboard/experiments?view=pages" className="text-sm text-blue hover:underline">
          Go to dashboard
        </Link>
      </div>
    );
  }

  const src = buildCustomPageRawUrl(page);

  return (
    <div className="relative flex-1 bg-white">
      <iframe
        ref={iframeRef}
        src={src}
        title={page.name || "Landing page"}
        sandbox={CUSTOM_PAGE_IFRAME_SANDBOX}
        className="absolute inset-0 h-full w-full border-0"
      />
      <IntentModal page={page} isOpen={modalOpen} onClose={() => setModalOpen(false)} />
    </div>
  );
}
