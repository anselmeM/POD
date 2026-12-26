"use client";

import { useEffect, useState } from "react";
import { Building2 } from "lucide-react";

interface Workspace {
  id: string;
  name: string;
  role: string;
}

/**
 * Read-only workspace badge for the single-workspace internal build.
 * Honors the `pod-workspace-id` cookie so it reflects whichever workspace
 * `lib/workspace.ts` resolves for API requests.
 */
export function WorkspaceBadge() {
  const [workspace, setWorkspace] = useState<Workspace | null>(null);

  useEffect(() => {
    const rawCookieId = document.cookie.match(/(?:^|;\s*)pod-workspace-id=([^;]+)/)?.[1];
    const cookieId = rawCookieId ? decodeURIComponent(rawCookieId) : null;
    fetch("/api/workspaces")
      .then((r) => (r.ok ? r.json() : { data: [] }))
      .then((j) => {
        const list: Workspace[] = Array.isArray(j.data) ? j.data : [];
        const fromCookie = cookieId ? list.find((w) => w.id === cookieId) : null;
        setWorkspace(fromCookie ?? list[0] ?? null);
      })
      .catch(() => {});
  }, []);

  if (!workspace) return null;

  return (
    <div
      className="flex items-center gap-1.5 sm:gap-2 px-2.5 py-1.5 rounded-lg bg-surface-elevated border border-border shrink-0 max-w-[140px] sm:max-w-[200px]"
      title={workspace.name}
    >
      <Building2 className="w-3.5 h-3.5 text-text-tertiary shrink-0" />
      <span className="text-xs font-semibold text-[var(--dash-text-primary)] hidden sm:block truncate">{workspace.name}</span>
    </div>
  );
}
