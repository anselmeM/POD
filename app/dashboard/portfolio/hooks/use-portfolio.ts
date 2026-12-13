"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { apiGet, ApiError } from "@/lib/api-client";
import {
  clientFromRow,
  conceptFromRow,
  type PortfolioRow,
  type Stage,
  verdictFilters,
} from "../types";

export interface AttentionItem {
  row: PortfolioRow;
  label: string;
  detail: string;
  severity: "amber" | "red";
}

/**
 * Portfolio data + view state. Keeps fetching, filters, aggregate cards and
 * the derived attention queue out of the page component.
 */
export function usePortfolio() {
  const [rows, setRows] = useState<PortfolioRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<(typeof verdictFilters)[number]["key"]>("all");
  const [stageFilter, setStageFilter] = useState<"all" | Stage>("all");
  const [query, setQuery] = useState("");
  const [nowMs, setNowMs] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const json = await apiGet<{ data?: PortfolioRow[] }>("/api/portfolio");
      setRows(Array.isArray(json.data) ? json.data : []);
      setNowMs(Date.now());
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Failed to load portfolio");
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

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
    const adSpend = rows.reduce((s, r) => s + r.adSpendCents, 0);
    const leads = rows.reduce((s, r) => s + r.leads, 0);
    return {
      total: rows.length,
      go: rows.filter((r) => r.verdictStatus === "strong").length,
      kill: rows.filter((r) => r.verdictStatus === "weak").length,
      paidRevenue: paid.reduce((s, r) => s + r.amountCents, 0),
      pipelineValue: pipeline.reduce((s, r) => s + r.amountCents, 0),
      adSpend,
      blendedCostPerLeadCents: adSpend > 0 && leads > 0 ? Math.round(adSpend / leads) : null,
    };
  }, [rows]);

  /** Ops nags derived from engagement dates — no cron or email required. */
  const attention = useMemo<AttentionItem[]>(() => {
    if (!nowMs) return [];
    const now = nowMs;
    const items: AttentionItem[] = [];
    for (const row of rows) {
      if (row.stage === "archived") continue;
      const retention = row.retentionDeleteAfter
        ? new Date(row.retentionDeleteAfter).getTime()
        : null;
      if (retention !== null && retention < now) {
        items.push({
          row,
          label: "Pending purge",
          detail: "Retention date passed — delete client data",
          severity: "red",
        });
        continue;
      }
      if (row.amountCents > 0 && !row.paidAt && !["intake", "proposal"].includes(row.stage)) {
        items.push({
          row,
          label: "Unpaid fee",
          detail: "Fee set but not marked paid",
          severity: "amber",
        });
        continue;
      }
      const sprintEnd = row.sprintEnd ? new Date(row.sprintEnd).getTime() : null;
      const reportDue =
        row.stage === "report_due" ||
        (sprintEnd !== null && sprintEnd < now && !["delivered", "archived"].includes(row.stage));
      if (reportDue) {
        items.push({
          row,
          label: "Report due",
          detail: "Sprint ended — send the client report",
          severity: "amber",
        });
      }
    }
    return items.slice(0, 6);
  }, [rows, nowMs]);

  return {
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
  };
}
