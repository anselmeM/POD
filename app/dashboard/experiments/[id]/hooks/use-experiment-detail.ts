"use client";

import { useCallback, useEffect, useState } from "react";
import { apiGet, ApiError } from "@/lib/api-client";
import type { Experiment, AIInsight, FunnelStage } from "@/lib/types";

export interface ExperimentLead {
  id: string;
  name: string;
  email: string;
  company: string;
  source: string;
  isPreorder: boolean;
  depositAmount: number;
  intentScore: number;
  status: string;
}

export interface ExperimentLandingPage {
  id: string;
  slug: string;
  status: string;
}

export interface ExperimentDetail extends Experiment {
  project?: { id: string; name: string };
  leads?: ExperimentLead[];
  landingPages?: ExperimentLandingPage[];
}

/**
 * Loads an experiment plus its non-blocking secondary panels (insights and
 * funnel). Returns a stable refetch used by the retry button and after
 * publishing a page.
 */
export function useExperimentDetail(id: string) {
  const [experiment, setExperiment] = useState<ExperimentDetail | null>(null);
  const [insights, setInsights] = useState<AIInsight[]>([]);
  const [funnel, setFunnel] = useState<FunnelStage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    if (!id || id === "undefined") return;
    setLoading(true);
    setError(null);
    try {
      const expJson = await apiGet<{ data?: ExperimentDetail }>(`/api/experiments/${id}`);
      if (expJson.data) {
        setExperiment(expJson.data);
      }

      Promise.allSettled([
        apiGet<{ data?: AIInsight[] }>(`/api/insights?experimentId=${id}`),
        apiGet<{ data?: FunnelStage[] | { stages?: FunnelStage[] } }>(
          `/api/funnel?experimentId=${id}`
        ),
      ])
        .then(([insResult, funnelResult]) => {
          if (insResult.status === "fulfilled" && insResult.value?.data) {
            setInsights(insResult.value.data);
          }
          if (funnelResult.status === "fulfilled" && funnelResult.value?.data) {
            const raw = funnelResult.value.data;
            const list = Array.isArray(raw) ? raw : Array.isArray(raw?.stages) ? raw.stages : [];
            setFunnel(list);
          }
        })
        .catch((auxErr) => {
          console.warn("Secondary metrics fetch error (non-fatal):", auxErr);
        });
    } catch (e) {
      setError(
        e instanceof ApiError ? e.message : (e as Error).message || "Failed to fetch experiment"
      );
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  return { experiment, insights, funnel, loading, error, fetchData };
}
