"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { motion } from "framer-motion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from "recharts";
import { AlertCircle, RefreshCw, ArrowLeft, ArrowRight, Beaker, Layout, BarChart3, ExternalLink, Copy, Check, Megaphone, Share2, Sparkles, Globe, CreditCard, Rocket, RotateCcw } from "lucide-react";


import type { Experiment, AIInsight, FunnelStage } from "@/lib/types";
import { wilsonCI, significance, formatPValue, sampleSize } from "@/lib/stats";

interface ExperimentLead {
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

interface ExperimentLandingPage {
  id: string;
  slug: string;
  status: string;
}

interface ExperimentDetail extends Experiment {
  project?: { id: string; name: string };
  leads?: ExperimentLead[];
  landingPages?: ExperimentLandingPage[];
}

function StatusBadge({ status }: { status: string }) {
  const map: Record<string, { variant: "green" | "blue" | "amber" | "default"; label: string }> = {
    running: { variant: "blue", label: "RUNNING" }, completed: { variant: "green", label: "COMPLETED" },
    winner: { variant: "green", label: "WINNER" }, paused: { variant: "amber", label: "PAUSED" }, draft: { variant: "default", label: "DRAFT" },
  };
  const s = map[status] || map.draft;
  return <Badge variant={s.variant}>{s.label}</Badge>;
}

function DetailSkeleton() {
  return (
    <div className="space-y-8 animate-pulse">
      <div className="flex items-center gap-4">
        <div className="h-8 bg-surface-elevated rounded w-48" />
        <div className="h-6 bg-surface-elevated rounded w-20" />
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        {Array.from({ length: 5 }).map((_, i) => (
          <Card key={i}><CardContent className="p-4"><div className="h-4 bg-surface-elevated rounded w-16 mx-auto mb-2" /><div className="h-8 bg-surface-elevated rounded w-12 mx-auto" /></CardContent></Card>
        ))}
      </div>
      <Card><CardContent className="p-6"><div className="h-64 bg-surface-elevated rounded" /></CardContent></Card>
    </div>
  );
}

export default function ExperimentDetailPage() {
  const params = useParams();
  const id = params.id as string;

  const [experiment, setExperiment] = useState<ExperimentDetail | null>(null);
  const [insights, setInsights] = useState<AIInsight[]>([]);
  const [funnel, setFunnel] = useState<FunnelStage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"performance" | "variants" | "traffic">("performance");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [publishingPage, setPublishingPage] = useState(false);
  const [reportLinkBusy, setReportLinkBusy] = useState(false);
  const [reportRevoking, setReportRevoking] = useState(false);
  const [reportLinkCopied, setReportLinkCopied] = useState(false);
  const [reportLinkError, setReportLinkError] = useState<string | null>(null);

  const handleCopyReportLink = async () => {
    const projectId = experiment?.projectId || experiment?.project?.id;
    if (!projectId) return;
    setReportLinkBusy(true);
    setReportLinkError(null);
    try {
      const res = await fetch(`/api/internal/report-link?projectId=${encodeURIComponent(projectId)}`);
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.url) {
        setReportLinkError(json.error || "Client report links are not configured.");
        return;
      }
      await navigator.clipboard.writeText(json.url);
      setReportLinkCopied(true);
      setTimeout(() => setReportLinkCopied(false), 2000);
    } catch {
      setReportLinkError("Could not create the report link. Try again.");
    } finally {
      setReportLinkBusy(false);
    }
  };

  const handleRotateReportLink = async () => {
    const projectId = experiment?.projectId || experiment?.project?.id;
    if (!projectId) return;
    if (
      !window.confirm(
        "Revoke the current client report link? Anyone with the old link will lose access immediately."
      )
    ) {
      return;
    }
    setReportRevoking(true);
    setReportLinkError(null);
    try {
      const res = await fetch("/api/internal/report-link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectId }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.url) {
        setReportLinkError(json.error || "Could not revoke the report link.");
        return;
      }
      await navigator.clipboard.writeText(json.url);
      setReportLinkCopied(true);
      setTimeout(() => setReportLinkCopied(false), 2000);
    } catch {
      setReportLinkError("Could not revoke the report link. Try again.");
    } finally {
      setReportRevoking(false);
    }
  };

  const handlePublishPrimaryPage = async (pageId: string) => {
    setPublishingPage(true);
    try {
      const res = await fetch(`/api/landing-pages/${pageId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "live" }),
      });
      if (res.ok) await fetchData();
    } finally {
      setPublishingPage(false);
    }
  };

  const copyUrl = (variantId: string) => {
    if (typeof window !== "undefined") {
      const primarySlug = experiment?.landingPages?.[0]?.slug;
      if (!primarySlug) return;
      const url = `${window.location.origin}/p/${primarySlug}`;
      navigator.clipboard.writeText(url);
      setCopiedId(variantId);
      setTimeout(() => setCopiedId(null), 2000);
    }
  };

  const fetchData = async () => {
    if (!id || id === "undefined") return;
    setLoading(true);
    setError(null);
    try {
      // 1. Primary experiment record fetch
      const expRes = await fetch(`/api/experiments/${id}`);
      const expText = await expRes.text();
      let expJson: { data?: ExperimentDetail; error?: string } | null = null;
      try {
        expJson = expText ? (JSON.parse(expText) as { data?: ExperimentDetail; error?: string }) : null;
      } catch (err) {
        console.error("Failed to parse experiment JSON:", err, expText);
      }

      if (!expRes.ok) {
        if (expRes.status === 404) {
          setError("Experiment not found");
        } else {
          setError(expJson?.error || "Failed to fetch experiment");
        }
        return;
      }

      if (expJson?.data) {
        setExperiment(expJson.data);
      }

      // 2. Non-blocking secondary metrics (insights & funnel stages)
      Promise.allSettled([
        fetch(`/api/insights?experimentId=${id}`).then(async (res) => {
          if (res.ok) {
            const txt = await res.text();
            return txt ? JSON.parse(txt) : null;
          }
          return null;
        }),
        fetch(`/api/funnel?experimentId=${id}`).then(async (res) => {
          if (res.ok) {
            const txt = await res.text();
            return txt ? JSON.parse(txt) : null;
          }
          return null;
        }),
      ]).then(([insResult, funnelResult]) => {
        if (insResult.status === "fulfilled" && insResult.value?.data) {
          setInsights(insResult.value.data);
        }
        if (funnelResult.status === "fulfilled" && funnelResult.value?.data) {
          const raw = funnelResult.value.data;
          const list = Array.isArray(raw)
            ? raw
            : Array.isArray(raw?.stages)
            ? raw.stages
            : [];
          setFunnel(list);
        }
      }).catch((auxErr) => {
        console.warn("Secondary metrics fetch error (non-fatal):", auxErr);
      });
    } catch (e) {
      setError((e as Error).message || "Failed to fetch experiment");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (id && id !== "undefined") {
      fetchData();
    }
  }, [id]);

  if (loading) {
    return (
      <div className="space-y-6">
        <Link href="/dashboard/experiments" className="inline-flex items-center gap-1.5 text-sm text-text-tertiary hover:text-text-secondary transition-colors">
          <ArrowLeft className="w-4 h-4" />Back to Experiments
        </Link>
        <DetailSkeleton />
      </div>
    );
  }

  if (error || !experiment) {
    return (
      <div className="space-y-6">
        <Link href="/dashboard/experiments" className="inline-flex items-center gap-1.5 text-sm text-text-tertiary hover:text-text-secondary transition-colors">
          <ArrowLeft className="w-4 h-4" />Back to Experiments
        </Link>
        <Card className="border-red/30 bg-red/5">
          <CardContent className="p-6 flex items-center gap-3">
            <AlertCircle className="w-5 h-5 text-red" />
            <p className="text-sm text-red">{error || "Experiment not found"}</p>
            <Button size="sm" variant="secondary" onClick={fetchData} className="ml-auto"><RefreshCw className="w-3 h-3" /></Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const safeVariants = Array.isArray(experiment?.variants) ? experiment.variants : [];
  const winnerIdx = safeVariants.length > 0
    ? safeVariants.reduce((best, v, i, arr) => (v?.conversionRate || 0) > (arr[best]?.conversionRate || 0) ? i : best, 0)
    : 0;
  const safeFunnel = Array.isArray(funnel) ? funnel : [];
  const safeLeads = experiment.leads ?? [];
  const payingLeads = safeLeads.filter((l) => l.isPreorder || (l.depositAmount && l.depositAmount > 0));
  const waitlistLeads = safeLeads.filter((l) => !l.isPreorder && (!l.depositAmount || l.depositAmount === 0));
  const preorderRevenueCents = payingLeads.reduce((sum, l) => sum + (l.depositAmount || 0), 0);
  const preorderRevenueDollars = (preorderRevenueCents / 100).toFixed(2);
  const totalBackers = safeLeads.length;
  const wtpRatio = totalBackers > 0 ? Math.round((payingLeads.length / totalBackers) * 100) : 0;

  const primaryLandingPage = experiment.landingPages?.[0] ?? null;
  const primarySlug: string | null = primaryLandingPage?.slug ?? null;

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Link href="/dashboard/experiments" className="inline-flex items-center gap-1.5 text-sm text-text-tertiary hover:text-text-secondary transition-colors">
            <ArrowLeft className="w-4 h-4" />Back
          </Link>
          <h1 className="text-2xl font-bold">{experiment.name}</h1>
          <StatusBadge status={experiment.status} />
        </div>
        <div className="flex flex-col items-end gap-1">
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            onClick={handleCopyReportLink}
            disabled={reportLinkBusy || reportRevoking}
            className="gap-2 text-xs cursor-pointer"
            title="Copy a client-safe report link (aggregates only, no lead PII)"
          >
            <Share2 className="w-3.5 h-3.5" />
            <span>{reportLinkCopied ? "Link copied!" : reportLinkBusy ? "Creating…" : "Client Report Link"}</span>
          </Button>
          <Button
            variant="secondary"
            onClick={handleRotateReportLink}
            disabled={reportLinkBusy || reportRevoking}
            className="text-xs cursor-pointer px-2"
            title="Revoke old report links and copy a fresh one"
          >
            <RotateCcw className={`w-3.5 h-3.5 ${reportRevoking ? "animate-spin" : ""}`} />
          </Button>
          {primarySlug && primaryLandingPage?.status !== "live" && (
            <Button
              onClick={() => primaryLandingPage?.id && handlePublishPrimaryPage(primaryLandingPage.id)}
              disabled={publishingPage}
              className="bg-emerald-600 hover:bg-emerald-500 text-white font-semibold gap-2 shadow-sm text-xs cursor-pointer disabled:opacity-50"
            >
              <Rocket className="w-3.5 h-3.5" />
              <span>{publishingPage ? "Publishing…" : "Publish Page"}</span>
            </Button>
          )}
          {primarySlug ? (
            <Link href={`/p/${primarySlug}`} target="_blank">
              <Button className="bg-blue hover:bg-blue/90 text-white font-semibold gap-2 shadow-sm text-xs cursor-pointer">
                <Globe className="w-3.5 h-3.5" />
                <span>{primaryLandingPage?.status === "live" ? "View Live Landing Page" : "Preview Landing Page"}</span>
                <ExternalLink className="w-3.5 h-3.5 opacity-80" />
              </Button>
            </Link>
          ) : (
            <Link href="/dashboard/landing-pages/new">
              <Button className="bg-blue hover:bg-blue/90 text-white font-semibold gap-2 shadow-sm text-xs cursor-pointer">
                <Layout className="w-3.5 h-3.5" />
                <span>Create Smoke Page</span>
              </Button>
            </Link>
          )}
        </div>
        {reportLinkError && (
          <p className="text-[11px] text-amber-500 max-w-[280px] text-right">{reportLinkError}</p>
        )}
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        {[
          { label: "Total Traffic", value: experiment.traffic.toLocaleString(), sub: "Unique Page Views" },
          { label: "Skin-In-The-Game", value: `$${preorderRevenueDollars}`, sub: `${payingLeads.length} Paid Deposits`, highlight: true },
          { label: "Conversion Rate", value: `${experiment.conversionRate}%`, sub: `${experiment.conversions} Total Signups` },
          { label: "WTP Conviction", value: `${wtpRatio}%`, sub: `${payingLeads.length} Paid / ${waitlistLeads.length} Free` },
          { label: "High Intent", value: experiment.highIntentActions.toString(), sub: "Pricing & Checkout Clicks" },
        ].map((m) => (
          <Card key={m.label} className={m.highlight ? "border-emerald-500/30 bg-emerald-500/5" : ""}>
            <CardContent className="p-4 text-center">
              <p className="text-xs text-text-tertiary">{m.label}</p>
              <p className={`text-2xl font-bold font-mono ${m.highlight ? "text-emerald-400" : ""}`}>{m.value}</p>
              <p className="text-[10px] text-text-tertiary mt-0.5">{m.sub}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Pillar 2: View Switcher (Performance vs Smoke Pages vs Traffic) */}
      <div className="flex items-center gap-2 p-1 rounded-xl bg-surface-elevated/40 border border-border/60 w-fit">
        <button
          type="button"
          onClick={() => setActiveTab("performance")}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all ${
            activeTab === "performance"
              ? "bg-surface-elevated text-blue shadow-xs border border-border"
              : "text-[var(--dash-text-tertiary)] hover:text-[var(--dash-text-secondary)]"
          }`}
        >
          <BarChart3 className="w-3.5 h-3.5" />
          <span>Statistical Performance & Funnel</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("variants")}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all ${
            activeTab === "variants"
              ? "bg-surface-elevated text-blue shadow-xs border border-border"
              : "text-[var(--dash-text-tertiary)] hover:text-[var(--dash-text-secondary)]"
          }`}
        >
          <Layout className="w-3.5 h-3.5" />
          <span>Smoke Pages & Copy Variants ({safeVariants.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("traffic")}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
            activeTab === "traffic"
              ? "bg-surface-elevated text-blue shadow-xs border border-border"
              : "text-[var(--dash-text-tertiary)] hover:text-[var(--dash-text-secondary)]"
          }`}
        >
          <Megaphone className="w-3.5 h-3.5" />
          <span>Traffic & Ad Kit</span>
        </button>
      </div>

      {activeTab === "performance" && (
        <>
          <Card>
            <CardHeader><CardTitle>Variant Performance</CardTitle></CardHeader>

        <CardContent>
          {experiment.variants.length > 0 ? (
            <>
              <div className="h-64 mb-6">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={experiment.variants}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
                    <XAxis dataKey="name" tick={{ fill: "var(--color-text-secondary)", fontSize: 12 }} />
                    <YAxis tick={{ fill: "var(--color-text-secondary)", fontSize: 12 }} />
                    <Tooltip contentStyle={{ backgroundColor: "var(--color-surface)", border: "1px solid var(--color-border)", borderRadius: 8 }} />
                    <Bar dataKey="conversionRate" radius={[4, 4, 0, 0]}>
                      {experiment.variants.map((_, i) => (
                        <Cell key={i} fill={i === winnerIdx ? "#3FB950" : "#58A6FF"} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-border">
                      {["Variant", "Visitors", "CVR", "95% CI", "vs Control", "High Intent", "Cost/Action"].map((h) => (
                        <th key={h} className="text-left text-xs font-medium text-text-tertiary pb-3 pr-4">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {(() => {
                      const control = experiment.variants[0];
                      const winner = experiment.variants[winnerIdx];
                      const winnerSig = control && winner && winner.id !== control.id
                        ? significance({ visitors: control.visitors, conversions: control.conversions, p: control.visitors ? control.conversions/control.visitors : 0 }, { visitors: winner.visitors, conversions: winner.conversions, p: winner.visitors ? winner.conversions/winner.visitors : 0 })
                        : null;
                      return experiment.variants.map((v, i) => {
                        const ci = wilsonCI(v.conversions, v.visitors);
                        const sig = i === 0 || !control ? null : significance({ visitors: control.visitors, conversions: control.conversions, p: control.visitors ? control.conversions/control.visitors : 0 }, { visitors: v.visitors, conversions: v.conversions, p: v.visitors ? v.conversions/v.visitors : 0 });
                        return (
                          <tr key={v.id} className={`border-b border-border/50 ${i === winnerIdx ? "bg-green/5" : ""}`}>
                            <td className="py-3 pr-4">
                              <div className="flex items-center gap-2 flex-wrap">
                                {i === winnerIdx && <Badge variant={winnerSig?.significant ? "green" : "amber"} className="text-[10px]">{winnerSig?.significant ? "Significant winner" : "Winner"}</Badge>}
                                <span className="text-sm font-medium">{v.name}</span>
                              </div>
                            </td>
                            <td className="py-3 pr-4 text-sm font-mono">{v.visitors}</td>
                            <td className="py-3 pr-4 text-sm font-mono">{v.conversionRate}%</td>
                            <td className="py-3 pr-4 text-xs font-mono text-text-tertiary">{(ci.lower*100).toFixed(1)}–{(ci.upper*100).toFixed(1)}%</td>
                            <td className="py-3 pr-4">
                              {i === 0 ? <span className="text-xs text-text-tertiary">— control</span> : sig ? (
                                <span className={`inline-flex items-center gap-1 text-xs px-1.5 py-0.5 rounded-full border ${sig.significant ? "border-green/30 bg-green/10 text-green" : "border-border bg-surface-elevated text-text-tertiary"}`}>
                                  {sig.significant ? "●" : "○"} {formatPValue(sig.pValue)} {sig.lift !== 0 && `(${sig.lift > 0 ? "+" : ""}${(sig.lift*100).toFixed(1)}%)`}
                                </span>
                              ) : <span className="text-xs text-text-tertiary">—</span>}
                            </td>
                            <td className="py-3 pr-4 text-sm font-mono">{v.highIntent}</td>
                            <td className="py-3 pr-4 text-sm font-mono">${v.costPerAction.toFixed(2)}</td>
                          </tr>
                        );
                      });
                    })()}
                  </tbody>
                </table>
              </div>
              {(() => {
                const control = experiment.variants[0];
                const winner = experiment.variants[winnerIdx];
                if (!control || !winner || winner.id === control.id) return null;
                const sig = significance({ visitors: control.visitors, conversions: control.conversions, p: 0 }, { visitors: winner.visitors, conversions: winner.conversions, p: 0 });
                if (sig.significant) return null;
                const p1 = control.visitors ? control.conversions / control.visitors : 0;
                const p2 = winner.visitors ? winner.conversions / winner.visitors : 0;
                if (p1 === 0 || p2 === 0 || p1 === p2) return null;
                const need = sampleSize(Math.min(p1,p2), Math.max(p1,p2));
                return <div className="mt-4 flex items-center gap-2 text-xs text-text-tertiary bg-surface-elevated rounded-lg px-3 py-2 border border-border/50"><Beaker className="w-3.5 h-3.5" />Need ~{need.toLocaleString()} visitors per variant to detect this effect (80% power, α=0.05).</div>;
              })()}
            </>
          ) : (
            <p className="text-sm text-text-tertiary text-center py-8">No variants yet. Add variants to compare performance.</p>
          )}
        </CardContent>
      </Card>

      <div className="grid lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader><CardTitle>Behavioral Funnel</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {safeFunnel.length > 0 ? safeFunnel.map((stage, i) => {
              const colors = ["bg-text-tertiary", "bg-red", "bg-amber", "bg-blue", "bg-blue-bright", "bg-green", "bg-green"];
              return (
                <motion.div key={stage.label} className="flex items-center gap-3" initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.05 }}>
                  <div className={`w-2 h-2 rounded-full ${colors[i]}`} />
                  <span className="text-sm flex-1">{stage.label}</span>
                  <span className="text-sm font-mono">{stage.count.toLocaleString()}</span>
                  <span className="text-xs text-text-tertiary w-12 text-right">{stage.percentage}%</span>
                </motion.div>
              );
            }) : <p className="text-sm text-text-tertiary text-center py-4">No funnel data yet.</p>}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>AI Insights</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            {insights.length > 0 ? (
              insights.slice(0, 3).map((ins) => (
                <div key={ins.id} className="bg-surface-elevated rounded-lg p-4 border border-border/50">
                  <div className="flex items-center gap-2 mb-2">
                    <Badge variant={ins.type === "demand" ? "green" : ins.type === "pricing" ? "amber" : "blue"}>{ins.type}</Badge>
                    <span className="text-xs text-text-tertiary">Confidence: {ins.confidence}%</span>
                  </div>
                  <h4 className="text-sm font-semibold mb-1">{ins.title}</h4>
                  <p className="text-xs text-text-secondary">{ins.content}</p>
                </div>
              ))
            ) : (
              <p className="text-sm text-text-tertiary text-center py-4">No insights yet.</p>
            )}
          </CardContent>
        </Card>
      </div>

      {safeLeads.length > 0 && (
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-sm flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-emerald-400" />
                <span>Verified Backers & Inbound Demand ({safeLeads.length})</span>
              </CardTitle>
              <Badge variant="green" className="text-[10px]">
                ${preorderRevenueDollars} Captured
              </Badge>
            </CardHeader>
            <CardContent className="p-0">
              <div className="divide-y divide-border/60">
                {safeLeads.slice(0, 8).map((lead) => (
                  <div key={lead.id} className="p-3 sm:px-4 flex items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className={`w-2 h-2 rounded-full ${lead.isPreorder ? "bg-emerald-400 animate-pulse" : "bg-blue"}`} />
                      <div className="truncate">
                        <p className="font-semibold text-text-primary truncate">{lead.name || "Anonymous Backer"}</p>
                        <p className="text-[11px] text-text-tertiary truncate">{lead.email}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0 text-right">
                      {lead.source && (
                        <Badge variant="default" className="text-[10px] hidden sm:inline-flex">
                          {lead.source.replace("/p/", "")}
                        </Badge>
                      )}
                      {lead.isPreorder ? (
                        <span className="font-mono font-bold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
                          ${((lead.depositAmount || 100) / 100).toFixed(2)} Hold
                        </span>
                      ) : (
                        <span className="text-[11px] text-text-tertiary bg-surface-elevated px-2 py-0.5 rounded border border-border">
                          Waitlist
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}
      </>
    )}

    {activeTab === "variants" && (
      <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl bg-surface-elevated/40 border border-border/60">
            <div>
              <h3 className="text-sm sm:text-base font-bold text-[var(--dash-text-primary)]">
                Smoke Test Landing Page Variants ({safeVariants.length})
              </h3>
              <p className="text-xs text-[var(--dash-text-secondary)]">
                Review copy, value positioning, and test links for each variant in this experiment.
              </p>
            </div>
            {primarySlug ? (
              <Link href={`/p/${primarySlug}`} target="_blank">
                <Button size="sm" variant="secondary" className="gap-1.5 text-xs w-full sm:w-auto cursor-pointer">
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open Live Test Page</span>
                </Button>
              </Link>
            ) : (
              <Link href="/dashboard/landing-pages/new">
                <Button size="sm" className="gap-1.5 text-xs w-full sm:w-auto cursor-pointer bg-blue hover:bg-blue/90 text-white">
                  <Layout className="w-3.5 h-3.5" />
                  <span>Create Smoke Page</span>
                </Button>
              </Link>
            )}
          </div>

          {safeVariants.length === 0 ? (
            <Card>
              <CardContent className="p-8 text-center space-y-3">
                <p className="text-xs text-text-tertiary">
                  {primaryLandingPage
                    ? `This experiment has a smoke page at /p/${primaryLandingPage.slug}${primaryLandingPage.status !== "live" ? " (draft — use Publish Page above to start collecting signals)" : ""}, but no copy variants yet.`
                    : "No smoke page or variants configured for this experiment yet."}
                </p>
                <div className="flex items-center justify-center gap-2">
                  {primarySlug && (
                    <Link href={`/p/${primarySlug}`} target="_blank">
                      <Button size="sm" variant="secondary" className="gap-1.5 text-xs cursor-pointer">
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Open Page</span>
                      </Button>
                    </Link>
                  )}
                  <Link href="/dashboard/landing-pages/new">
                    <Button size="sm" className="gap-1.5 text-xs cursor-pointer bg-blue hover:bg-blue/90 text-white">
                      <Layout className="w-3.5 h-3.5" />
                      <span>Create Landing Page</span>
                    </Button>
                  </Link>
                </div>
              </CardContent>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {safeVariants.map((v, i) => (
                <Card key={v.id} className="relative overflow-hidden border border-border/80">
                  <CardHeader className="pb-3 border-b border-border/60 bg-surface/50">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-[var(--dash-text-primary)]">{v.name}</span>
                        {i === winnerIdx && (
                          <Badge variant="green" className="text-[10px] py-0">Winner</Badge>
                        )}
                      </div>
                      <Badge variant="blue" className="text-[10px]">
                        {v.trafficAllocation}% Traffic
                      </Badge>
                    </div>
                  </CardHeader>

                  <CardContent className="p-5 space-y-4">
                    {/* Headline */}
                    <div>
                      <span className="text-[10px] font-bold text-[var(--dash-text-tertiary)] uppercase tracking-wider block mb-1">
                        Headline Offer
                      </span>
                      <p className="text-sm font-semibold text-[var(--dash-text-primary)] leading-snug">
                        &quot;{v.headline || "Untitled Headline"}&quot;
                      </p>
                    </div>

                    {/* Positioning Angle */}
                    {v.positioning && (
                      <div>
                        <span className="text-[10px] font-bold text-[var(--dash-text-tertiary)] uppercase tracking-wider block mb-1">
                          Positioning Angle
                        </span>
                        <p className="text-xs text-[var(--dash-text-secondary)]">
                          {v.positioning}
                        </p>
                      </div>
                    )}

                    {/* CTA Preview */}
                    <div>
                      <span className="text-[10px] font-bold text-[var(--dash-text-tertiary)] uppercase tracking-wider block mb-1.5">
                        Conversion Call-to-Action
                      </span>
                      <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-blue/10 border border-blue/20 text-blue text-xs font-bold">
                        <span>{v.cta || "Join Waitlist"}</span>
                        <ArrowRight className="w-3 h-3" />
                      </div>
                    </div>

                    {/* Conversion Metrics Footer */}
                    <div className="pt-3 border-t border-border/60 flex items-center justify-between text-xs text-[var(--dash-text-secondary)]">
                      <div>
                        <span className="font-bold text-[var(--dash-text-primary)]">{v.conversionRate}%</span> CVR
                      </div>
                      <div>
                        <span className="font-bold text-[var(--dash-text-primary)]">{v.visitors}</span> views
                      </div>
                      <div>
                        <span className="font-bold text-[var(--dash-text-primary)]">{v.highIntent}</span> high-intent
                      </div>
                      <button
                        type="button"
                        onClick={() => copyUrl(v.id)}
                        className="text-xs text-blue hover:underline flex items-center gap-1 ml-auto"
                      >
                        {copiedId === v.id ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                        <span>{copiedId === v.id ? "Copied!" : "Copy Link"}</span>
                      </button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === "traffic" && (
        <div className="space-y-6">
          <Card className="border-blue/30 bg-gradient-to-r from-blue/10 via-surface to-surface">
            <CardContent className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <Megaphone className="w-4 h-4 text-blue" />
                  <h3 className="text-base font-bold text-text-primary">
                    Traffic & Attribution
                  </h3>
                </div>
                <p className="text-xs text-text-secondary max-w-xl leading-relaxed">
                  Use the 1-click UTM builder to track inbound traffic and measure conversion channels.
                </p>
              </div>
              <Link href="/dashboard/traffic">
                <Button className="bg-blue hover:bg-blue/90 text-white flex items-center gap-1.5 cursor-pointer">
                  <span>Open Traffic & Attribution</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Button>
              </Link>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-sm flex items-center gap-2">
                <Share2 className="w-4 h-4 text-blue" />
                <span>1-Click Tracked Links for {experiment.name}</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {!primarySlug && (
                <p className="text-xs text-text-tertiary">
                  No landing page yet for this experiment —{" "}
                  <Link href="/dashboard/landing-pages/new" className="text-blue hover:underline">
                    create a smoke page
                  </Link>{" "}
                  first, then tracked links will appear here.
                </p>
              )}
              {[
                { platform: "LinkedIn Ads", source: "linkedin", medium: "sponsored_content", color: "blue" },
                { platform: "Meta Ads (FB/IG)", source: "facebook", medium: "paid_social", color: "purple" },
                { platform: "Google Search (CPC)", source: "google", medium: "cpc", color: "green" },
                { platform: "X / Twitter Ads", source: "twitter", medium: "promoted_tweet", color: "default" },
                { platform: "Email Newsletter", source: "newsletter", medium: "email", color: "amber" },
              ].map((item) => {
                const targetSlug = primarySlug || "";
                if (!targetSlug) return null;
                const linkUrl = typeof window !== "undefined"
                  ? `${window.location.origin}/p/${targetSlug}?utm_source=${item.source}&utm_medium=${item.medium}&utm_campaign=${id}`
                  : `https://pod.engine/p/${targetSlug}?utm_source=${item.source}&utm_medium=${item.medium}&utm_campaign=${id}`;

                return (
                  <div
                    key={item.source}
                    className="p-3 rounded-xl bg-surface-elevated/70 border border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-[160px]">
                      <Badge variant={item.color as never} className="text-[10px]">
                        {item.platform}
                      </Badge>
                    </div>

                    <div className="font-mono text-text-tertiary truncate flex-1 pr-3">
                      {linkUrl}
                    </div>

                    <div className="flex items-center gap-2 flex-shrink-0">
                      <button
                        type="button"
                        onClick={() => copyUrl(item.source)}
                        className="px-3 py-1.5 rounded-lg bg-surface border border-border hover:bg-surface-elevated text-text-primary text-xs font-medium transition-colors flex items-center gap-1 cursor-pointer"
                      >
                        {copiedId === item.source ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-green" />
                            <span>Copied!</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Copy Link</span>
                          </>
                        )}
                      </button>
                      <a
                        href={linkUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-1.5 rounded-lg border border-border text-text-tertiary hover:text-white"
                        title="Open Test Link"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}