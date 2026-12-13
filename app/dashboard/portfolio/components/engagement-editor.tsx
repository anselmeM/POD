"use client";

import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  followUpLabels,
  STAGES,
  stageLabels,
  type EditorState,
  type Stage,
} from "../types";

const inputClass =
  "w-full px-3 py-2 rounded-lg bg-surface-elevated border border-border text-sm text-text-primary placeholder:text-text-tertiary focus:outline-none focus:border-blue";

interface EngagementEditorProps {
  editor: EditorState;
  saving: boolean;
  saveError: string | null;
  onChange: (next: EditorState) => void;
  onSave: () => void;
  onClose: () => void;
}

/**
 * Engagement money/dates/deliverables editor. Pure presentation: the page owns
 * the draft state, saving and API calls.
 */
export function EngagementEditor({
  editor,
  saving,
  saveError,
  onChange,
  onSave,
  onClose,
}: EngagementEditorProps) {
  const checklist = [
    {
      key: "intake",
      label: "Client & concept identified",
      done: editor.clientName.trim().length > 0,
      derived: true,
    },
    {
      key: "page",
      label: "Landing page live and collecting signals",
      done: editor.deliverables.pageLive,
      derived: true,
    },
    {
      key: "evidence",
      label: "Evidence: ≥1 lead or ≥100 visitors",
      done: editor.deliverables.evidence,
      derived: true,
    },
    { key: "report", label: "Client report link sent", done: editor.reportSent, derived: false },
    {
      key: "followup",
      label: "Follow-up decided",
      done: editor.followUpOutcome !== "",
      derived: false,
    },
  ];
  const checklistDone = checklist.filter((item) => item.done).length;

  const adSpendCents = Math.round(Number(editor.adSpend || 0) * 100);
  const costPerLeadCents =
    adSpendCents > 0 && editor.leads > 0 ? Math.round(adSpendCents / editor.leads) : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
      onClick={() => !saving && onClose()}
    >
      <div
        className="bg-surface rounded-2xl border border-border p-6 max-w-lg w-full shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div>
          <h3 className="text-lg font-bold text-text-primary">Engagement</h3>
          <p className="text-xs text-text-secondary">{editor.name}</p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-text-secondary">Client name</label>
            <input
              className={inputClass}
              value={editor.clientName}
              onChange={(e) => onChange({ ...editor, clientName: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-text-secondary">Client email</label>
            <input
              className={inputClass}
              value={editor.clientEmail}
              onChange={(e) => onChange({ ...editor, clientEmail: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-text-secondary">Stage</label>
            <select
              className={inputClass}
              value={editor.stage}
              onChange={(e) => onChange({ ...editor, stage: e.target.value as Stage })}
            >
              {STAGES.map((s) => (
                <option key={s} value={s}>
                  {stageLabels[s]}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-text-secondary">Contract / PO ref</label>
            <input
              className={inputClass}
              value={editor.contractRef}
              onChange={(e) => onChange({ ...editor, contractRef: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-text-secondary">Service fee (USD)</label>
            <input
              type="number"
              min="0"
              className={inputClass}
              value={editor.amount}
              onChange={(e) => onChange({ ...editor, amount: e.target.value })}
              placeholder="2000"
            />
            <p className="text-[11px] text-text-tertiary">What the client pays FirstMileDev — your revenue.</p>
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-text-secondary">Ad spend — media (USD)</label>
            <input
              type="number"
              min="0"
              className={inputClass}
              value={editor.adSpend}
              onChange={(e) => onChange({ ...editor, adSpend: e.target.value })}
              placeholder="0"
            />
            <p className="text-[11px] text-text-tertiary">
              Traffic cost, separate from your fee
              {costPerLeadCents === null
                ? " — CPL appears once there is spend and a lead."
                : ` · ≈ $${(costPerLeadCents / 100).toFixed(2)} per lead (${editor.leads} lead${
                    editor.leads === 1 ? "" : "s"
                  })`}
            </p>
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-text-secondary">Sprint start</label>
            <input
              type="date"
              className={inputClass}
              value={editor.sprintStart}
              onChange={(e) => onChange({ ...editor, sprintStart: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-text-secondary">Sprint end</label>
            <input
              type="date"
              className={inputClass}
              value={editor.sprintEnd}
              onChange={(e) => onChange({ ...editor, sprintEnd: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-text-secondary">Data retention until</label>
            <input
              type="date"
              className={inputClass}
              value={editor.retention}
              onChange={(e) => onChange({ ...editor, retention: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-text-secondary">Payment</label>
            <label className="flex items-center gap-2 text-sm text-text-secondary px-1 py-2">
              <input
                type="checkbox"
                checked={editor.paid}
                onChange={(e) => onChange({ ...editor, paid: e.target.checked })}
              />
              Paid
            </label>
            {editor.paid && (
              <input
                type="date"
                className={inputClass}
                value={editor.paidDate}
                onChange={(e) => onChange({ ...editor, paidDate: e.target.value })}
              />
            )}
          </div>
        </div>

        <div className="space-y-2 border-t border-border pt-4">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-bold text-text-primary">Deliverables</h4>
            <span
              className={`text-xs font-mono ${
                checklistDone === checklist.length ? "text-emerald-500" : "text-text-tertiary"
              }`}
            >
              {checklistDone}/{checklist.length}
            </span>
          </div>
          {checklist.map((item) => (
            <div key={item.key} className="flex items-start gap-2.5">
              <span
                className={`mt-0.5 flex h-4 w-4 flex-shrink-0 items-center justify-center rounded-full border ${
                  item.done
                    ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-500"
                    : "border-border text-transparent"
                }`}
              >
                <Check className="h-3 w-3" />
              </span>
              <div className="flex-1 min-w-0">
                <p className={`text-sm ${item.done ? "text-text-secondary" : "text-text-primary"}`}>
                  {item.label}
                  {item.derived && (
                    <span className="ml-2 text-[10px] uppercase tracking-wider text-text-tertiary">auto</span>
                  )}
                </p>
                {item.key === "report" && (
                  <div className="mt-1.5 flex flex-wrap items-center gap-2">
                    <label className="flex items-center gap-2 text-xs text-text-tertiary">
                      <input
                        type="checkbox"
                        checked={editor.reportSent}
                        onChange={(e) => onChange({ ...editor, reportSent: e.target.checked })}
                      />
                      Sent
                    </label>
                    {editor.reportSent && (
                      <input
                        type="date"
                        className={`${inputClass} !w-auto`}
                        value={editor.reportSentDate}
                        onChange={(e) => onChange({ ...editor, reportSentDate: e.target.value })}
                      />
                    )}
                    {editor.reportViews > 0 && (
                      <span className="text-[11px] text-text-tertiary">
                        opened {editor.reportViews}×
                        {editor.reportLastViewed
                          ? ` · last ${new Date(editor.reportLastViewed).toLocaleDateString()}`
                          : ""}
                      </span>
                    )}
                  </div>
                )}
                {item.key === "followup" && (
                  <select
                    className={`${inputClass} mt-1.5`}
                    value={editor.followUpOutcome}
                    onChange={(e) => onChange({ ...editor, followUpOutcome: e.target.value })}
                  >
                    {Object.entries(followUpLabels).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>
          ))}
        </div>

        {saveError && (
          <p className="text-sm text-red-500 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2" role="alert">
            {saveError}
          </p>
        )}

        <div className="flex gap-3 justify-end">
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={onSave} disabled={saving}>
            {saving ? "Saving…" : "Save engagement"}
          </Button>
        </div>
      </div>
    </div>
  );
}
