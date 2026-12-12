"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { Search, ArrowUpRight, RefreshCw, AlertCircle, Layers, Trash2, Pencil } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

interface PortfolioRow {
  projectId: string;
  name: string;
  description: string;
  status: string;
  stage: string;
  clientName: string;
  clientEmail: string;
  contractRef: string;
  amountCents: number;
  paidAt: string | null;
  sprintStart: string | null;
  sprintEnd: string | null;
  adSpendCents: number;
  retentionDeleteAfter: string | null;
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

const STAGES = ["intake", "proposal", "paid", "sprint", "report_due", "delivered", "archived"] as const;
type Stage = (typeof STAGES)[number];

const stageLabels: Record<Stage, string> = {
  intake: "Intake",
  proposal: "Proposal",
  paid: "Paid",
  sprint: "Sprint live",
  report_due: "Report due",
  delivered: "Delivered",
  archived: "Archived",
};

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

function stageBadgeVariant(stage: string): "green" | "blue" | "amber" | "default" {
  if (stage === "delivered") return "green";
  if (stage === "paid" || stage === "sprint") return "blue";
  if (stage === "report_due") return "amber";
  return "default";
}

function clientFromRow(row: PortfolioRow): string {
  if (row.clientName) return row.clientName;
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

function toDollars(cents: number): string {
  return (cents / 100).toLocaleString(undefined, { maximumFractionDigits: 0 });
}

function dateInputValue(iso: string | null): string {
  if (!iso) return "";
  return new Date(iso).toISOString().slice(0, 10);
}

interface EditorState {
  projectId: string;
  name: string;
  stage: Stage;
  clientName: string;
  clientEmail: string;
  contractRef: string;
  amount: string;
  paid: boolean;
  paidDate: string;
  sprintStart: string;
  sprintEnd: string;
  adSpend: string;
  retention: string;
}

export default function PortfolioPage() {
  const [rows, setRows] = useState<PortfolioRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<(typeof verdictFilters)[number]["key"]>("all");
  const [stageFilter, setStageFilter] = useState<"all" | Stage>("all");
  const [query, setQuery] = useState("");
  const [confirmDelete, setConfirmDelete] = useState<PortfolioRow | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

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
      if (stageFilter !== "all" && r.stage !== stageFilter) return false;
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        clientFromRow(r).toLowerCase().includes(q) ||
        conceptFromRow(r).toLowerCase().includes(q)
      );
    });
  }, [rows, filter, stageFilter, query]);

  const counts = useMemo(() => {
    const paid = rows.filter((r) => r.paidAt);
    const pipeline = rows.filter((r) => !r.paidAt && r.stage !== "archived");
    return {
      total: rows.length,
      go: rows.filter((r) => r.verdictStatus === "strong").length,
      kill: rows.filter((r) => r.verdictStatus === "weak").length,
      paidRevenue: paid.reduce((s, r) => s + r.amountCents, 0),
      pipelineValue: pipeline.reduce((s, r) => s + r.amountCents, 0),
    };
  }, [rows]);

  const openEditor = (row: PortfolioRow) => {
    setSaveError(null);
    setEditor({
      projectId: row.projectId,
      name: row.name,
      stage: (STAGES.includes(row.stage as Stage) ? row.stage : "intake") as Stage,
      clientName: row.clientName,
      clientEmail: row.clientEmail,
      contractRef: row.contractRef,
      amount: row.amountCents ? String(row.amountCents / 100) : "",
      paid: Boolean(row.paidAt),
      paidDate: dateInputValue(row.paidAt) || new Date().toISOString().slice(0, 10),
      sprintStart: dateInputValue(row.sprintStart),
      sprintEnd: dateInputValue(row.sprintEnd),
      adSpend: row.adSpendCents ? String(row.adSpendCents / 100) : "",
      retention: dateInputValue(row.retentionDeleteAfter),
    });
  };

  const saveEditor = async () => {
    if (!editor) return;
    setSaving(true);
    setSaveError(null);
    const toCents = (v: string) => (v.trim() === "" ? 0 : Math.round(Number(v) * 100));
    try {
      const res = await fetch(`/api/projects/${editor.projectId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          stage: editor.stage,
          clientName: editor.clientName,
          clientEmail: editor.clientEmail,
          contractRef: editor.contractRef,
          amountCents: toCents(editor.amount),
          paidAt: editor.paid ? editor.paidDate || new Date().toISOString() : null,
          sprintStart: editor.sprintStart || null,
          sprintEnd: editor.sprintEnd || null,
          adSpendCents: toCents(editor.adSpend),
          retentionDeleteAfter: editor.retention || null,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setSaveError(json.error || "Failed to save engagement");
        return;
      }
      setEditor(null);
      await load();
    } catch {
      setSaveError("Failed to save engagement");
    } finally {
      setSaving(false);
    }
  };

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

  const inputClass =
    "w-full px-3 py-2 rounded-lg bg-surface-elevated border border-border text-sm text-text-primary placeholder:text-text-tertiary focus:outline-none focus:border-blue";

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Portfolio</h1>
          <p className="text-sm text-text-secondary">
            Stage-gate view of every client concept — pipeline, revenue, and verdicts from the same scoring engine as Overview.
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
          { label: "Paid revenue", value: `$${toDollars(counts.paidRevenue)}` },
          { label: "Pipeline value", value: `$${toDollars(counts.pipelineValue)}` },
          { label: "Concepts", value: counts.total.toLocaleString() },
          { label: "GO / Kill", value: `${counts.go} / ${counts.kill}` },
        ].map((m) => (
          <Card key={m.label}>
            <CardContent className="p-4">
              <p className="text-xs text-text-tertiary">{m.label}</p>
              <p className="text-2xl font-bold font-mono mt-1">{m.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="flex flex-col lg:flex-row lg:items-center gap-3">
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
        <div className="flex items-center gap-2 lg:ml-auto">
          <select
            value={stageFilter}
            onChange={(e) => setStageFilter(e.target.value as "all" | Stage)}
            className="px-3 py-2 rounded-lg bg-surface-elevated border border-border text-xs text-text-primary focus:outline-none focus:border-blue"
          >
            <option value="all">All stages</option>
            {STAGES.map((s) => (
              <option key={s} value={s}>
                {stageLabels[s]}
              </option>
            ))}
          </select>
          <div className="relative w-full sm:w-56">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-text-tertiary" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search client or concept…"
              className="w-full pl-9 pr-3 py-2 rounded-lg bg-surface-elevated border border-border text-sm text-text-primary placeholder:text-text-tertiary focus:outline-none focus:border-blue"
            />
          </div>
        </div>
      </div>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-text-tertiary border-b border-border">
                <th className="px-4 py-3 font-medium">Client</th>
                <th className="px-4 py-3 font-medium">Concept</th>
                <th className="px-3 py-3 font-medium">Stage</th>
                <th className="px-3 py-3 font-medium text-right">Fee</th>
                <th className="px-3 py-3 font-medium text-right">Tests</th>
                <th className="px-3 py-3 font-medium text-right">Visitors</th>
                <th className="px-3 py-3 font-medium text-right">Leads</th>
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
                  <td className="px-3 py-3">
                    <Badge variant={stageBadgeVariant(row.stage)} className="text-[10px]">
                      {stageLabels[(row.stage as Stage) in stageLabels ? (row.stage as Stage) : "intake"]}
                    </Badge>
                  </td>
                  <td className="px-3 py-3 text-right font-mono text-text-secondary">
                    {row.amountCents > 0 ? (
                      <span title={row.paidAt ? `Paid ${new Date(row.paidAt).toLocaleDateString()}` : "Not paid yet"}>
                        ${toDollars(row.amountCents)}
                        {!row.paidAt && <span className="text-amber-500 ml-1">•</span>}
                      </span>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="px-3 py-3 text-right font-mono text-text-secondary">{row.experiments}</td>
                  <td className="px-3 py-3 text-right font-mono text-text-secondary">{row.traffic.toLocaleString()}</td>
                  <td className="px-3 py-3 text-right font-mono text-text-secondary">{row.leads.toLocaleString()}</td>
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
                        onClick={() => openEditor(row)}
                        className="p-1 rounded text-text-tertiary hover:text-blue hover:bg-surface-elevated transition-colors"
                        title="Edit engagement"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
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
                  <td colSpan={10} className="px-4 py-12 text-center">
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

      {loading && <p className="text-xs text-text-tertiary text-center">Loading portfolio…</p>}

      {editor && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4" onClick={() => !saving && setEditor(null)}>
          <div className="bg-surface rounded-2xl border border-border p-6 max-w-lg w-full shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div>
              <h3 className="text-lg font-bold text-text-primary">Engagement</h3>
              <p className="text-xs text-text-secondary">{editor.name}</p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-text-secondary">Client name</label>
                <input className={inputClass} value={editor.clientName} onChange={(e) => setEditor({ ...editor, clientName: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-text-secondary">Client email</label>
                <input className={inputClass} value={editor.clientEmail} onChange={(e) => setEditor({ ...editor, clientEmail: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-text-secondary">Stage</label>
                <select className={inputClass} value={editor.stage} onChange={(e) => setEditor({ ...editor, stage: e.target.value as Stage })}>
                  {STAGES.map((s) => (
                    <option key={s} value={s}>{stageLabels[s]}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-text-secondary">Contract / PO ref</label>
                <input className={inputClass} value={editor.contractRef} onChange={(e) => setEditor({ ...editor, contractRef: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-text-secondary">Service fee (USD)</label>
                <input type="number" min="0" className={inputClass} value={editor.amount} onChange={(e) => setEditor({ ...editor, amount: e.target.value })} placeholder="2000" />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-text-secondary">Ad spend (USD)</label>
                <input type="number" min="0" className={inputClass} value={editor.adSpend} onChange={(e) => setEditor({ ...editor, adSpend: e.target.value })} placeholder="0" />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-text-secondary">Sprint start</label>
                <input type="date" className={inputClass} value={editor.sprintStart} onChange={(e) => setEditor({ ...editor, sprintStart: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-text-secondary">Sprint end</label>
                <input type="date" className={inputClass} value={editor.sprintEnd} onChange={(e) => setEditor({ ...editor, sprintEnd: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-text-secondary">Data retention until</label>
                <input type="date" className={inputClass} value={editor.retention} onChange={(e) => setEditor({ ...editor, retention: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-text-secondary">Payment</label>
                <label className="flex items-center gap-2 text-sm text-text-secondary px-1 py-2">
                  <input type="checkbox" checked={editor.paid} onChange={(e) => setEditor({ ...editor, paid: e.target.checked })} />
                  Paid
                </label>
                {editor.paid && (
                  <input type="date" className={inputClass} value={editor.paidDate} onChange={(e) => setEditor({ ...editor, paidDate: e.target.value })} />
                )}
              </div>
            </div>

            {saveError && (
              <p className="text-sm text-red-500 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2" role="alert">{saveError}</p>
            )}

            <div className="flex gap-3 justify-end">
              <Button variant="secondary" onClick={() => setEditor(null)} disabled={saving}>Cancel</Button>
              <Button onClick={saveEditor} disabled={saving}>{saving ? "Saving…" : "Save engagement"}</Button>
            </div>
          </div>
        </div>
      )}

      {confirmDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4" onClick={() => !deleting && setConfirmDelete(null)}>
          <div className="bg-surface rounded-2xl border border-border p-6 max-w-md w-full shadow-2xl space-y-4" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-bold text-text-primary">Delete this project?</h3>
            <p className="text-sm text-text-secondary">
              <span className="font-medium text-text-primary">{confirmDelete.name}</span> will be permanently removed along with
              all its experiments, landing pages, leads, signal events, and AI insights. This cannot be undone.
            </p>
            {deleteError && (
              <p className="text-sm text-red-500 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2" role="alert">{deleteError}</p>
            )}
            <div className="flex gap-3 justify-end">
              <Button variant="secondary" onClick={() => setConfirmDelete(null)} disabled={deleting}>Cancel</Button>
              <Button className="bg-red-600 hover:bg-red-500 text-white" onClick={handleDelete} disabled={deleting}>
                {deleting ? "Deleting…" : "Delete permanently"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
