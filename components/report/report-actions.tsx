"use client";

import { useEffect } from "react";
import { Printer } from "lucide-react";

/** Records a report open (best effort, never blocks rendering). */
export function ReportViewTracker({ token }: { token: string }) {
  useEffect(() => {
    fetch(`/api/report/${encodeURIComponent(token)}/view`, {
      method: "POST",
      keepalive: true,
    }).catch(() => {});
  }, [token]);
  return null;
}

/** Browser print → "Save as PDF". Hidden when printing. */
export function ReportPrintButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="no-print inline-flex items-center gap-2 rounded-lg border border-border bg-surface px-3 py-2 text-xs font-semibold text-text-secondary hover:text-text-primary hover:border-blue/40 transition-colors"
    >
      <Printer className="h-3.5 w-3.5" />
      Print / Save as PDF
    </button>
  );
}
