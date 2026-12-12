import Link from "next/link";
import { ArrowRight, FlaskConical, Globe2, ShieldCheck, FileCheck2, Users } from "lucide-react";
import { BRAND } from "@/lib/constants";

/**
 * Internal landing page (INTERNAL_MODE=1) — replaces the public SaaS
 * marketing page with a team entrance: what the tool does for FirstMileDev,
 * and a single sign-in action. No pricing, no sign-up, no marketing sections.
 */
export function InternalLanding() {
  const steps = [
    {
      icon: FlaskConical,
      title: "Create a validation sprint",
      body: "One project per client concept. The wizard sets up the experiment and a draft smoke page.",
    },
    {
      icon: Globe2,
      title: "Publish and drive traffic",
      body: "Live pages collect real behavioral signals and refundable preorder holds — publish in one click.",
    },
    {
      icon: FileCheck2,
      title: "Share the verdict",
      body: "Sample-weighted PoD scores and GO / PIVOT / KILL verdicts, plus a client-safe report link.",
    },
  ];

  return (
    <div className="min-h-screen bg-background text-text-primary">
      <div className="mx-auto max-w-5xl px-6 py-20">
        <div className="flex items-center gap-2.5">
          <div className="relative w-9 h-9">
            <div className="absolute inset-0 rounded-lg bg-gradient-to-br from-blue to-purple opacity-90" />
            <div className="absolute inset-[2px] rounded-[7px] bg-background flex items-center justify-center">
              <span className="text-blue font-bold text-sm">P</span>
            </div>
          </div>
          <span className="text-lg font-bold tracking-tight">{BRAND.productName}</span>
          <span className="ml-2 inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-elevated px-2.5 py-1 text-[11px] font-medium text-text-secondary">
            <ShieldCheck className="w-3 h-3 text-emerald-500" />
            FirstMileDev internal
          </span>
        </div>

        <h1 className="mt-14 text-4xl sm:text-5xl font-bold tracking-tight leading-[1.1] max-w-3xl">
          Validate client ideas before anyone writes code.
        </h1>
        <p className="mt-5 max-w-2xl text-lg leading-relaxed text-text-secondary">
          The internal demand-validation engine behind FirstMileDev engagements: smoke-test pages, behavioral
          telemetry, refundable preorder holds, and evidence-backed build / pivot / kill verdicts — in one workspace.
        </p>

        <div className="mt-9 flex flex-wrap items-center gap-3">
          <Link
            href="/sign-in"
            className="inline-flex items-center gap-2 rounded-xl bg-blue hover:bg-blue-bright px-5 py-3 text-sm font-semibold text-white transition-colors"
          >
            Team Sign In
            <ArrowRight className="w-4 h-4" />
          </Link>
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 rounded-xl border border-border bg-surface px-5 py-3 text-sm font-semibold text-text-primary hover:bg-surface-elevated transition-colors"
          >
            Open Dashboard
          </Link>
          <span className="inline-flex items-center gap-1.5 text-xs text-text-tertiary">
            <Users className="w-3.5 h-3.5" />
            Accounts are provisioned by an administrator
          </span>
        </div>

        <div className="mt-16 grid gap-4 sm:grid-cols-3">
          {steps.map((step) => {
            const Icon = step.icon;
            return (
              <div key={step.title} className="rounded-2xl border border-border bg-surface p-5">
                <div className="w-9 h-9 rounded-lg bg-blue/10 flex items-center justify-center">
                  <Icon className="w-4 h-4 text-blue" />
                </div>
                <h2 className="mt-4 text-sm font-bold">{step.title}</h2>
                <p className="mt-1.5 text-xs leading-relaxed text-text-secondary">{step.body}</p>
              </div>
            );
          })}
        </div>

        <p className="mt-16 text-xs text-text-tertiary">
          {BRAND.name} · internal deployment · {new Date().getFullYear()}
        </p>
      </div>
    </div>
  );
}
