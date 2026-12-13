"use client";

import { useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { Search, ArrowUpRight, RefreshCw, AlertCircle, Layers, Trash2, Pencil } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiSend, ApiError } from "@/lib/api-client";
import { usePortfolio } from "./hooks/use-portfolio";
import { EngagementEditor } from "./components/engagement-editor";
import { DeleteProjectDialog } from "./components/delete-project-dialog";
import {
  clientFromRow,
  conceptFromRow,
  followUpBadgeVariant,
  followUpLabels,
  makeEditorState,
  relativeTime,
  STAGES,
  stageBadgeVariant,
  stageLabels,
  toDollars,
  verdictBadgeVariant,
  verdictFilters,
  type EditorState,
  type PortfolioRow,
  type Stage,
} from "./types";

export default function PortfolioPage() {
  const {
    rows,
    loading,
    error,
    filter,
    setFilter,
    stageFilter,
    setStageFilter,
    query,
    setQuery,
    visible,
    counts,
    attention,
    load,
  } = usePortfolio();

  const [confirmDelete, setConfirmDelete] = useState<PortfolioRow | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const openEditor = (row: PortfolioRow) => {
    setSaveError(null);
    setEditor(makeEditorState(row));
  };

  const saveEditor = async () => {
    if (!editor) return;
    setSaving(true);
    setSaveError(null);
    const toCents = (v: string) => (v.trim() === "" ? 0 : Math.round(Number(v) * 100));
    try {
      await apiSend(`/api/projects/${editor.projectId}`, "PATCH", {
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
        reportSentAt: editor.reportSent ? editor.reportSentDate || new Date().toISOString() : null,
        followUpOutcome: editor.followUpOutcome,
      });
      setEditor(null);
      await load();
    } catch (e) {
      setSaveError(e instanceof ApiError ? e.message : "Failed to save engagement");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!confirmDelete) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await apiSend(`/api/projects/${confirmDelete.projectId}`, "DELETE");
      setConfirmDelete(null);
      await load();
    } catch (e) {
      setDeleteError(e instanceof ApiError ? e.message : "Failed to delete project");
    } finally {
      setDeleting(false);
    }
  };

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

      {attention.length > 0 && (
        <Card className="border-amber-500/30 bg-amber-500/5">
          <CardContent className="p-4 space-y-2">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-amber-500" />
              <p className="text-sm font-semibold text-text-primary">
                Needs attention ({attention.length})
              </p>
              <span className="text-xs text-text-tertiary">click a row to fix it</span>
            </div>
            <div className="divide-y divide-border/60">
              {attention.map((item) => (
                <button
                  key={`${item.row.projectId}-${item.label}`}
                  type="button"
                  onClick={() => openEditor(item.row)}
                  className="flex w-full items-center justify-between gap-3 py-1.5 text-left hover:bg-surface-elevated/50 rounded px-1 transition-colors"
                  title={item.detail}
                >
                  <span className="text-sm text-text-secondary truncate">
                    {clientFromRow(item.row)} — {conceptFromRow(item.row)}
                  </span>
                  <span
                    className={`text-[11px] font-semibold flex-shrink-0 ${
                      item.severity === "red" ? "text-red-500" : "text-amber-500"
                    }`}
                  >
                    {item.label}
                  </span>
                </button>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
        {[
          { label: "Paid revenue", value: `$${toDollars(counts.paidRevenue)}` },
          { label: "Pipeline value", value: `$${toDollars(counts.pipelineValue)}` },
          { label: "Ad spend (media)", value: `$${toDollars(counts.adSpend)}` },
          {
            label: "Blended cost / lead",
            value:
              counts.blendedCostPerLeadCents === null
                ? "—"
                : `$${(counts.blendedCostPerLeadCents / 100).toFixed(2)}`,
          },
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
                <th className="px-3 py-3 font-medium text-right" title="Engagement deliverables completed">Done</th>
                <th className="px-3 py-3 font-medium text-right">Score</th>
                <th className="px-3 py-3 font-medium">Verdict</th>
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
                  <td className="px-4 py-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-text-primary font-medium">{clientFromRow(row)}</p>
                        <p className="text-[10px] text-text-tertiary mt-0.5">{relativeTime(row.lastActivity)}</p>
                      </div>
                      <div className="flex items-center gap-1 flex-shrink-0">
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
                    </div>
                  </td>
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
                  <td className="px-3 py-3 text-right font-mono">
                    <span
                      className={
                        row.deliverables.completed === row.deliverables.total
                          ? "text-emerald-500"
                          : "text-text-tertiary"
                      }
                      title={
                        row.deliverables.completed === row.deliverables.total
                          ? "All deliverables complete"
                          : "Open the engagement editor to see the checklist"
                      }
                    >
                      {row.deliverables.completed}/{row.deliverables.total}
                    </span>
                  </td>
                  <td className="px-3 py-3 text-right font-mono text-text-primary font-semibold">{row.score}</td>
                  <td className="px-3 py-3">
                    <div className="flex flex-col items-start gap-1">
                      <Badge variant={verdictBadgeVariant(row.verdictStatus)} className="text-[10px]">
                        {row.verdict}
                      </Badge>
                      {row.followUpOutcome && (
                        <Badge
                          variant={followUpBadgeVariant[row.followUpOutcome] || "default"}
                          className="text-[10px]"
                          title="Follow-up decided"
                        >
                          {followUpLabels[row.followUpOutcome] || row.followUpOutcome}
                        </Badge>
                      )}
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
        <EngagementEditor
          editor={editor}
          saving={saving}
          saveError={saveError}
          onChange={setEditor}
          onSave={saveEditor}
          onClose={() => setEditor(null)}
        />
      )}

      {confirmDelete && (
        <DeleteProjectDialog
          projectName={confirmDelete.name}
          deleting={deleting}
          error={deleteError}
          onCancel={() => setConfirmDelete(null)}
          onConfirm={handleDelete}
        />
      )}
    </div>
  );
}
