"use client";

import { useState } from "react";
import { Share2, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { apiGet, apiSend, ApiError } from "@/lib/api-client";
import { copyText } from "@/lib/clipboard";

interface ReportLinkActionsProps {
  projectId: string | null | undefined;
}

/**
 * Copy / revoke client report links. Owns the transient button state and the
 * error line so the experiment page only needs to pass the project id.
 */
export function ReportLinkActions({ projectId }: ReportLinkActionsProps) {
  const [busy, setBusy] = useState(false);
  const [revoking, setRevoking] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [manualUrl, setManualUrl] = useState<string | null>(null);

  const flashCopied = () => {
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const deliver = async (url: string) => {
    const ok = await copyText(url);
    if (ok) {
      setManualUrl(null);
      flashCopied();
    } else {
      setManualUrl(url);
      setError("Link created — clipboard is blocked. Copy it from the field below.");
    }
  };

  const copyLink = async () => {
    if (!projectId) return;
    setBusy(true);
    setError(null);
    try {
      const json = await apiGet<{ url?: string }>(
        `/api/internal/report-link?projectId=${encodeURIComponent(projectId)}`
      );
      if (!json.url) throw new Error("Client report links are not configured.");
      await deliver(json.url);
    } catch (e) {
      setManualUrl(null);
      setError(e instanceof ApiError ? e.message : "Could not create the report link. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const revokeAndReissue = async () => {
    if (!projectId) return;
    if (
      !window.confirm(
        "Revoke the current client report link? Anyone with the old link will lose access immediately."
      )
    ) {
      return;
    }
    setRevoking(true);
    setError(null);
    try {
      const json = await apiSend<{ url?: string }>("/api/internal/report-link", "POST", {
        projectId,
      });
      if (!json.url) throw new Error("Could not revoke the report link.");
      await deliver(json.url);
    } catch (e) {
      setManualUrl(null);
      setError(e instanceof ApiError ? e.message : "Could not revoke the report link. Try again.");
    } finally {
      setRevoking(false);
    }
  };

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex items-center gap-2">
        <Button
          variant="secondary"
          onClick={copyLink}
          disabled={busy || revoking}
          className="gap-2 text-xs cursor-pointer"
          title="Copy a client-safe report link (aggregates only, no lead PII)"
        >
          <Share2 className="w-3.5 h-3.5" />
          <span>{copied ? "Link copied!" : busy ? "Creating…" : "Client Report Link"}</span>
        </Button>
        <Button
          variant="secondary"
          onClick={revokeAndReissue}
          disabled={busy || revoking}
          className="text-xs cursor-pointer px-2"
          title="Revoke old report links and copy a fresh one"
        >
          <RotateCcw className={`w-3.5 h-3.5 ${revoking ? "animate-spin" : ""}`} />
        </Button>
      </div>
      {error && <p className="text-[11px] text-amber-500 max-w-[280px] text-right">{error}</p>}
      {manualUrl && (
        <input
          readOnly
          value={manualUrl}
          onFocus={(e) => e.currentTarget.select()}
          aria-label="Client report link"
          className="w-[280px] rounded-lg border border-border bg-surface-elevated px-2 py-1 text-[10px] text-text-secondary"
        />
      )}
    </div>
  );
}
