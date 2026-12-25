"use client";

import React, { useRef, useState } from "react";
import { AlertCircle, CheckCircle2, FileText, Loader2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CUSTOM_PAGE_MAX_BYTES } from "@/lib/custom-page";
import type { LandingPage } from "@/lib/types";

interface CustomHtmlPanelProps {
  page: LandingPage;
  /** Called after a successful upload so the caller can refresh page state. */
  onUploaded?: () => void | Promise<void>;
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Upload/replace panel for a landing page's single self-contained custom HTML
 * document (template: "custom"). Marking CTA elements with `data-pod-cta` lets
 * the injected bridge open the standard PoD intent modal (survey + lead
 * capture + preorder) while page views and scroll depth are tracked
 * automatically by the parent shell.
 */
export function CustomHtmlPanel({ page, onUploaded }: CustomHtmlPanelProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const uploadFile = async (file: File | undefined) => {
    if (!file || uploading) return;
    setError("");
    setSuccess("");

    if (!/\.html?$/i.test(file.name)) {
      setError("Please choose a single .html file (for example index.html).");
      return;
    }
    if (file.size > CUSTOM_PAGE_MAX_BYTES) {
      setError(
        `"${file.name}" is ${formatBytes(file.size)} — the limit is 2 MB. Inline or trim assets and try again.`
      );
      return;
    }

    setUploading(true);
    try {
      const html = await file.text();
      const res = await fetch(`/api/landing-pages/${page.id}/custom-html`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ html }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error || "Upload failed. Please try again.");
        return;
      }
      setSuccess(`"${file.name}" uploaded. Your page now serves this custom HTML.`);
      await onUploaded?.();
    } catch {
      setError("Upload failed. Check your connection and try again.");
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  return (
    <div className="space-y-4">
      {page.hasCustomHtml ? (
        <div className="flex items-center gap-3 rounded-lg border border-border bg-surface-elevated/60 px-4 py-3">
          <FileText className="h-4 w-4 shrink-0 text-text-tertiary" />
          <div className="min-w-0 text-sm">
            <p className="font-medium">index.html</p>
            <p className="text-xs text-text-tertiary">
              {formatBytes(page.customHtmlSize || 0)}
              {page.customHtmlUpdatedAt
                ? ` · uploaded ${new Date(page.customHtmlUpdatedAt).toLocaleString()}`
                : ""}
            </p>
          </div>
        </div>
      ) : (
        <p className="text-sm text-text-secondary">
          No custom HTML uploaded yet. Upload a single self-contained{" "}
          <code className="rounded bg-surface-elevated px-1.5 py-0.5 text-xs">index.html</code>{" "}
          to publish this page.
        </p>
      )}

      <label
        htmlFor={`custom-html-upload-${page.id}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          const file = e.dataTransfer?.files?.[0];
          if (file) void uploadFile(file);
        }}
        className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed px-6 py-8 text-center transition-colors focus-within:ring-2 focus-within:ring-blue ${
          dragging
            ? "border-blue bg-blue/5"
            : "border-border bg-surface-elevated/40 hover:border-blue/50"
        } ${uploading ? "pointer-events-none opacity-60" : ""}`}
      >
        <input
          ref={inputRef}
          id={`custom-html-upload-${page.id}`}
          type="file"
          accept=".html,.htm,text/html"
          className="sr-only"
          disabled={uploading}
          onChange={(e) => void uploadFile(e.target.files?.[0])}
        />
        {uploading ? (
          <Loader2 className="h-6 w-6 animate-spin text-blue" />
        ) : (
          <Upload className="h-6 w-6 text-text-tertiary" />
        )}
        <p className="text-sm font-medium">
          {uploading
            ? "Uploading…"
            : page.hasCustomHtml
              ? "Drop a new index.html to replace it"
              : "Drop your index.html here, or click to choose"}
        </p>
        <p className="text-xs text-text-tertiary">
          One self-contained HTML file (HTML + CSS), up to 2 MB
        </p>
      </label>

      {page.hasCustomHtml && !uploading && (
        <div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => inputRef.current?.click()}
          >
            <Upload className="h-3 w-3" />
            Replace HTML
          </Button>
        </div>
      )}

      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-red/30 bg-red/10 px-3 py-2.5 text-sm text-red">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="flex items-start gap-2 rounded-lg border border-green/30 bg-green/10 px-3 py-2.5 text-sm text-green">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{success}</span>
        </div>
      )}

      <div className="space-y-2 rounded-lg border border-border bg-surface-elevated/40 p-4 text-xs text-text-secondary">
        <p className="font-medium text-text-primary">How interactions work</p>
        <p>
          Mark your CTA button or link with{" "}
          <code className="rounded bg-surface-elevated px-1.5 py-0.5">data-pod-cta</code> — for
          example{" "}
          <code className="rounded bg-surface-elevated px-1.5 py-0.5">
            {'<button type="button" data-pod-cta>Get early access</button>'}
          </code>
          . Clicking it records a conversion and opens the PoD intent modal, which handles the
          survey, email capture, and optional preorder.
        </p>
        <p>
          Page views and scroll depth are tracked automatically. The page runs sandboxed (its own
          scripts work, but cookies and localStorage are unavailable).
        </p>
        <p>
          Keep the file self-contained: inline CSS or a{" "}
          <code className="rounded bg-surface-elevated px-1.5 py-0.5">&lt;style&gt;</code> block,
          and external fonts/images/scripts via full URLs. Local root paths like{" "}
          <code className="rounded bg-surface-elevated px-1.5 py-0.5">/style.css</code> will not
          resolve.
        </p>
        <p>
          The Page Content fields (headline, CTA label, survey and preorder settings) still power
          the modal, page metadata, and lead notifications.
        </p>
      </div>
    </div>
  );
}
