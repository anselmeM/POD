import type { Metadata } from "next";
import Link from "next/link";
import { verifyReportToken } from "@/lib/report-token";
import { buildClientReport } from "@/lib/report-data";
import { getReportBranding } from "@/lib/agency-brand";
import { ReportPrintButton, ReportViewTracker } from "@/components/report/report-actions";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Validation Report",
  robots: { index: false, follow: false },
};

function verdictColor(label: string): string {
  switch (label) {
    case "Strong Demand":
      return "text-emerald-600 bg-emerald-500/10 border-emerald-500/30";
    case "Promising":
      return "text-blue bg-blue/10 border-blue/30";
    case "Needs Iteration":
      return "text-amber-600 bg-amber-500/10 border-amber-500/30";
    case "Weak Demand":
      return "text-red-600 bg-red-500/10 border-red-500/30";
    default:
      return "text-text-secondary bg-surface-elevated border-border";
  }
}

export default async function ClientReportPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const branding = getReportBranding();
  const verified = verifyReportToken(decodeURIComponent(token));

  if (!verified) {
    return (
      <main className="min-h-screen flex items-center justify-center px-4">
        <div className="max-w-md w-full bg-surface border border-border rounded-2xl p-8 text-center space-y-3">
          <h1 className="text-xl font-bold text-text-primary">Report unavailable</h1>
          <p className="text-sm text-text-secondary">
            This report link is invalid or has expired. Ask your {branding.name} contact for a fresh link.
          </p>
          <Link href="/" className="inline-block text-sm text-blue hover:underline">
            {branding.name}
          </Link>
        </div>
      </main>
    );
  }

  const report = await buildClientReport(verified.projectId, verified.version);
  if (!report) {
    return (
      <main className="min-h-screen flex items-center justify-center px-4">
        <div className="max-w-md w-full bg-surface border border-border rounded-2xl p-8 text-center space-y-3">
          <h1 className="text-xl font-bold text-text-primary">Report unavailable</h1>
          <p className="text-sm text-text-secondary">This project could not be found.</p>
        </div>
      </main>
    );
  }

  const { totals } = report;

  return (
    <main className="report-print min-h-screen bg-background px-4 py-12">
      <ReportViewTracker token={decodeURIComponent(token)} />
      <div className="max-w-4xl mx-auto space-y-8">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-sm font-bold text-text-primary">{branding.name}</p>
            <p className="text-xs text-text-tertiary">{branding.tagline}</p>
          </div>
          <ReportPrintButton />
        </div>

        <header className="space-y-2 border-t border-border pt-6">
          <p className="text-xs font-mono uppercase tracking-wider text-text-tertiary">
            Validation Report{branding.agency ? ` · Prepared for ${report.projectName}` : ` · ${branding.name}`}
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-text-primary">{report.projectName}</h1>
          <p className="text-xs text-text-tertiary">
            Generated {new Date(report.generatedAt).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })}
          </p>
        </header>

        <section className={`rounded-2xl border p-6 ${verdictColor(totals.verdict)}`}>
          <p className="text-xs font-semibold uppercase tracking-wider opacity-80">Demand verdict</p>
          <div className="flex flex-wrap items-baseline gap-3 mt-1">
            <h2 className="text-2xl font-bold">{totals.verdict}</h2>
            <span className="text-sm font-mono opacity-80">PoD Score {totals.score}/100</span>
          </div>
          <p className="text-sm mt-2 leading-relaxed opacity-90">{totals.verdictDescription}</p>
        </section>

        <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { label: "Visitors", value: totals.traffic.toLocaleString() },
            { label: "Conversions", value: totals.conversions.toLocaleString() },
            { label: "Leads captured", value: totals.leads.toLocaleString() },
            { label: "Refundable preorders", value: totals.preorders.toLocaleString() },
          ].map((m) => (
            <div key={m.label} className="rounded-xl border border-border bg-surface p-4">
              <p className="text-xs text-text-tertiary">{m.label}</p>
              <p className="text-xl font-bold font-mono text-text-primary mt-1">{m.value}</p>
            </div>
          ))}
        </section>

        {totals.adSpend > 0 && (
          <section className="rounded-2xl border border-border bg-surface p-5">
            <h2 className="text-sm font-bold text-text-primary">Traffic investment</h2>
            <p className="text-xs text-text-tertiary">
              Media budget used to drive traffic — separate from FirstMileDev&apos;s service fee.
            </p>
            <div className="grid grid-cols-3 gap-3 mt-4">
              {[
                { label: "Ad spend (media)", value: `$${totals.adSpend.toLocaleString()}` },
                {
                  label: "Cost per lead",
                  value: totals.costPerLead === null ? "—" : `$${totals.costPerLead.toFixed(2)}`,
                },
                {
                  label: "Cost per visitor",
                  value: totals.costPerVisitor === null ? "—" : `$${totals.costPerVisitor.toFixed(2)}`,
                },
              ].map((m) => (
                <div key={m.label} className="rounded-xl border border-border bg-background p-3">
                  <p className="text-xs text-text-tertiary">{m.label}</p>
                  <p className="text-lg font-bold font-mono text-text-primary mt-1">{m.value}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        <section className="rounded-2xl border border-border bg-surface overflow-hidden">
          <div className="px-5 py-4 border-b border-border">
            <h2 className="text-sm font-bold text-text-primary">Experiments</h2>
            <p className="text-xs text-text-tertiary">Aggregated results per validation experiment.</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-text-tertiary border-b border-border">
                  <th className="px-5 py-3 font-medium">Experiment</th>
                  <th className="px-3 py-3 font-medium">Status</th>
                  <th className="px-3 py-3 font-medium text-right">Visitors</th>
                  <th className="px-3 py-3 font-medium text-right">Conv.</th>
                  <th className="px-3 py-3 font-medium text-right">Leads</th>
                  <th className="px-3 py-3 font-medium text-right">Preorders</th>
                  <th className="px-5 py-3 font-medium text-right">Score</th>
                </tr>
              </thead>
              <tbody>
                {report.experiments.map((e) => (
                  <tr key={e.id} className="border-b border-border/60 last:border-0">
                    <td className="px-5 py-3 text-text-primary">{e.name}</td>
                    <td className="px-3 py-3 text-text-secondary capitalize">{e.status}</td>
                    <td className="px-3 py-3 text-right font-mono">{e.traffic.toLocaleString()}</td>
                    <td className="px-3 py-3 text-right font-mono">{e.conversions.toLocaleString()}</td>
                    <td className="px-3 py-3 text-right font-mono">{e.leads.toLocaleString()}</td>
                    <td className="px-3 py-3 text-right font-mono">{e.preorders.toLocaleString()}</td>
                    <td className="px-5 py-3 text-right font-mono">{e.score}</td>
                  </tr>
                ))}
                {report.experiments.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-5 py-8 text-center text-xs text-text-tertiary">
                      No experiments recorded yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        <footer className="text-xs text-text-tertiary leading-relaxed space-y-1">
          <p>
            Scores are sample-weighted: fewer visitors and leads produce lower confidence. Individual lead identities are
            intentionally excluded — only aggregate counts are shown.
          </p>
          <p>
            {branding.agency ? `Prepared by ${branding.name}` : `Shared via ${branding.name}`}
            {branding.contactEmail && (
              <>
                {" · "}
                <a href={`mailto:${branding.contactEmail}`} className="text-blue hover:underline">
                  {branding.contactEmail}
                </a>
              </>
            )}
            {branding.website && <> · {branding.website}</>}
            {" · "}link expires {verified.expiresAt.toLocaleDateString("en-US")}.
          </p>
        </footer>
      </div>
    </main>
  );
}
