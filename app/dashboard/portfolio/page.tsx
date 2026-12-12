"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { Search, ArrowUpRight, RefreshCw, AlertCircle, Layers, Trash2 } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

interface PortfolioRow {
  projectId: string;
  name: string;
  description: string;
  status: string;
  experiments: number;
  traffic: number;
  conversions: number;
  leads: number;
  preorders: number;
  depositTotal: number;
  score: number;
  verdict: string;
  verdictStatus: "strong" | "promising" | "needs_iteration" | "weak" | "insufficient_data";
  latestExperimentId: string | null;
  lastActivity: string;
}

const verdictFilters = [
  { key: "all", label: "All" },
  { key: "strong", label: "GO" },
  { key: "promising", label: "Pivot" },
  { key: "needs_iteration", label: "Iterate" },
  { key: "weak", label: "Kill" },
  { key: "insufficient_data", label: "No data" },
] as const;

function verdictBadgeVariant(status: PortfolioRow["verdictStatus"]): "green" | "blue" | "amber" | "red" | "default" {
  switch (status) {
    case "strong":
      return "green";
    case "promising":
      return "blue";
    case "needs_iteration":
      return "amber";
    case "weak":
      return "red";
    default:
      return "default";
  }
}

function clientFromRow(row: PortfolioRow): string {
  const fromDescription = row.description.match(/Client:\s*([^\n\\]+)/);
  if (fromDescription) return fromDescription[1].trim();
  const dash = row.name.split(" — ");
  return dash.length > 1 ? dash[0] : "—";
}

function conceptFromRow(row: PortfolioRow): string {
  const dash = row.name.split(" — ");
  return dash.length > 1 ? dash.slice(1).join(" — ") : row.name;
}

function relativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const days = Math.floor(diff / 86400000);
  if (days > 0) return `${days}d ago`;
  const hours = Math.floor(diff / 3600000);
  if (hours > 0) return `${hours}h ago`;
  return "just now";
}

export default function PortfolioPage() {
  const [rows, setRows] = useState<PortfolioRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<(typeof verdictFilters)[number]["key"]>("all");
  const [query, setQuery] = useState("");
  const [confirmDelete, setConfirmDelete] = useState<PortfolioRow | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const handleDelete = async () => {
    if (!confirmDelete) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      const res = await fetch(`/api/projects/${confirmDelete.projectId}`, { method: "DELETE" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setDeleteError(json.error || "Failed to delete project");
        return;
      }
      setConfirmDelete(null);
      await load();
    } catch {
      setDeleteError("Failed to delete project");
    } finally {
      setDeleting(false);
    }
  };

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/portfolio");
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error || "Failed to load portfolio");
        setRows([]);
        return;
      }
      setRows(Array.isArray(json.data) ? json.data : []);
    } catch {
      setError("Failed to load portfolio");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => {
      if (filter !== "all" && r.verdictStatus !== filter) return false;
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        clientFromRow(r).toLowerCase().includes(q) ||
        conceptFromRow(r).toLowerCase().includes(q)
      );
    });
  }, [rows, filter, query]);

  const counts = useMemo(() => {
    return {
      total: rows.length,
      go: rows.filter((r) => r.verdictStatus === "strong").length,
      kill: rows.filter((r) => r.verdictStatus === "weak").length,
      traffic: rows.reduce((s, r) => s + r.traffic, 0),
      preorders: rows.reduce((s, r) => s + r.preorders, 0),
    };
  }, [rows]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Portfolio</h1>
          <p className="text-sm text-text-secondary">
            Stage-gate view of every client concept — verdicts computed from the same scoring engine as Overview and AI Analyst.
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={load} disabled={loading} className="gap-1.5 self-start">
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      </div>

      {error && (
        <Card className="border-red/30 bg-red/5">
          <CardContent className="p-4 flex items-center gap-3">
            <AlertCircle className="w-5 h-5 text-red-400" />
            <p className="text-sm text-red-300">{error}</p>
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: "Concepts", value: counts.total.toLocaleString() },
          { label: "GO verdicts", value: counts.go.toLocaleString() },
          { label: "Kill verdicts", value: counts.kill.toLocaleString() },
          { label: "Total preorders", value: counts.preorders.toLocaleString() },
        ].map((m) => (
          <Card key={m.label}>
            <CardContent className="p-4">
              <p className="text-xs text-text-tertiary">{m.label}</p>
              <p className="text-2xl font-bold font-mono mt-1">{m.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="flex items-center gap-1.5 flex-wrap">
          {verdictFilters.map((f) => (
            <button
              key={f.key}
              onClick={() => setFilter(f.key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                filter === f.key
                  ? "bg-blue text-white"
                  : "bg-surface-elevated text-text-tertiary hover:text-text-secondary"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
        <div className="relative sm:ml-auto sm:w-64">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-text-tertiary" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search client or concept…"
            className="w-full pl-9 pr-3 py-2 rounded-lg bg-surface-elevated border border-border text-sm text-text-primary placeholder:text-text-tertiary focus:outline-none focus:border-blue"
          />
        </div>
      </div>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-text-tertiary border-b border-border">
                <th className="px-4 py-3 font-medium">Client</th>
                <th className="px-4 py-3 font-medium">Concept</th>
                <th className="px-3 py-3 font-medium text-right">Tests</th>
                <th className="px-3 py-3 font-medium text-right">Visitors</th>
                <th className="px-3 py-3 font-medium text-right">Leads</th>
                <th className="px-3 py-3 font-medium text-right">Preorders</th>
                <th className="px-3 py-3 font-medium text-right">Score</th>
                <th className="px-3 py-3 font-medium">Verdict</th>
                <th className="px-4 py-3 font-medium text-right">Activity</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((row, i) => (
                <motion.tr
                  key={row.projectId}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.03 }}
                  className="border-b border-border/60 last:border-0 hover:bg-surface-elevated/50"
                >
                  <td className="px-4 py-3 text-text-primary font-medium">{clientFromRow(row)}</td>
                  <td className="px-4 py-3">
                    {row.latestExperimentId ? (
                      <Link
                        href={`/dashboard/experiments/${row.latestExperimentId}`}
                        className="text-blue hover:underline inline-flex items-center gap-1"
                      >
                        {conceptFromRow(row)}
                        <ArrowUpRight className="w-3 h-3" />
                      </Link>
                    ) : (
                      <span className="text-text-secondary">{conceptFromRow(row)}</span>
                    )}
                  </td>
                  <td className="px-3 py-3 text-right font-mono text-text-secondary">{row.experiments}</td>
                  <td className="px-3 py-3 text-right font-mono text-text-secondary">{row.traffic.toLocaleString()}</td>
                  <td className="px-3 py-3 text-right font-mono text-text-secondary">{row.leads.toLocaleString()}</td>
                  <td className="px-3 py-3 text-right font-mono text-text-secondary">{row.preorders.toLocaleString()}</td>
                  <td className="px-3 py-3 text-right font-mono text-text-primary font-semibold">{row.score}</td>
                  <td className="px-3 py-3">
                    <Badge variant={verdictBadgeVariant(row.verdictStatus)} className="text-[10px]">
                      {row.verdict}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 text-right text-xs text-text-tertiary">
                    <div className="flex items-center justify-end gap-2">
                      {relativeTime(row.lastActivity)}
                      <button
                        type="button"
                        onClick={() => { setDeleteError(null); setConfirmDelete(row); }}
                        className="p-1 rounded text-text-tertiary hover:text-red-500 hover:bg-surface-elevated transition-colors"
                        title="Delete project and all its data"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </motion.tr>
              ))}
              {!loading && visible.length === 0 && (
                <tr>
                  <td colSpan={9} className="px-4 py-12 text-center">
                    <Layers className="w-7 h-7 text-text-tertiary mx-auto mb-2" />
                    <p className="text-sm text-text-secondary">
                      {rows.length === 0
                        ? "No projects yet — create your first validation experiment."
                        : "No concepts match this filter."}
                    </p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {loading && (
        <p className="text-xs text-text-tertiary text-center">Loading portfolio…</p>
      )}

      {confirmDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm" onClick={() => !deleting && setConfirmDelete(null)}>
          <div className="bg-surface rounded-2xl border border-border p-6 max-w-md w-full shadow-2xl space-y-4" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-bold text-text-primary">Delete this project?</h3>
            <p className="text-sm text-text-secondary">
              <span className="font-medium text-text-primary">{confirmDelete.name}</span> will be permanently removed along with
              all its experiments, landing pages, leads, signal events, and AI insights. This cannot be undone.
            </p>
            {deleteError && (
              <p className="text-sm text-red-500 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2" role="alert">
                {deleteError}
              </p>
            )}
            <div className="flex gap-3 justify-end">
              <Button variant="secondary" onClick={() => setConfirmDelete(null)} disabled={deleting}>
                Cancel
              </Button>
              <Button
                className="bg-red-600 hover:bg-red-500 text-white"
                onClick={handleDelete}
                disabled={deleting}
              >
                {deleting ? "Deleting…" : "Delete permanently"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
