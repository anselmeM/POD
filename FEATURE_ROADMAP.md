# PoD Engine — Feature Roadmap (FirstMileDev internal)

_Last aligned with code: 2026-12-26_

PoD is FirstMileDev's internal demand-validation engine for client engagements. It is **not** an external SaaS product: accounts are provisioned by an administrator, there is no billing/payments, and every client-facing surface is evidence-first (no fabricated metrics, testimonials, discounts, or seeded demo data).

## Shipped (current internal build)

| Area | What works | Where |
|---|---|---|
| Internal access | FirstMileDev landing, Better Auth email/password sign-in, admin-provisioned accounts, closed public sign-up | `components/internal/internal-landing.tsx`, `lib/auth-server.ts`, `proxy.ts` |
| Experiments & pages | 3-step experiment wizard, optional AI smoke-test generator (two variant pages), page templates, custom HTML upload, draft preview tokens, one-click publish, add extra page to an existing project/experiment | `app/dashboard/experiments/`, `app/dashboard/landing-pages/new/`, `app/p/[slug]/`, `app/api/ai/smoke-test` |
| First-party telemetry | Page views, scroll depth, CTA/pricing interactions, UTM/click-ID capture, waitlist lead capture, micro-survey responses | `app/api/track`, `app/api/signals/survey`, `lib/survey.ts` |
| Demand Hub | Leads CRM (intent score, status/source, CSV export), live funnel telemetry, micro-survey friction & price analytics with honest empty states | `app/dashboard/leads/`, `app/api/signals/survey` |
| Verdicts & AI Analyst | Single scoring source (`lib/scoring.ts`), Overview + AI Verdict alignment, grounded chat with labelled deterministic fallback, real-insights-only Executive Brief PDF | `lib/scoring.ts`, `lib/ai-fallback.ts`, `app/dashboard/ai-analyst/` |
| Client reports | Signed, revocable aggregate report links with FirstMileDev branding, open tracking, print/save-as-PDF, zero lead PII | `app/r/[token]/`, `lib/report-data.ts`, `lib/report-token.ts` |
| Portfolio & engagement ops | Stages, client/fee/ad-spend/sprint dates, retention purge, 5-point checklist, attention queue, cost-per-lead/visitor | `app/dashboard/portfolio/`, `app/api/portfolio`, `lib/engagement.ts` |
| Intake | Shared-secret website lead intake creates project + draft experiment + draft page with idempotency | `app/api/internal/intake` |
| Traffic & attribution | UTM builder, channel attribution (winner only after 5+ visitors), optional SSRF-guarded ad conversion webhooks | `app/dashboard/traffic/`, `app/api/traffic/attribution`, `lib/webhooks.ts` |
| Workspace & ops | Workspace settings, team membership/RBAC, webhook/pixel settings, in-app notifications + Resend lead/reset emails, activity log, logical backup/restore scripts | `app/dashboard/settings/`, `app/dashboard/team/`, `scripts/backup.mts`, `scripts/restore.mts` |

## Removed / deliberately not built

- **Payments, pre-orders, subscriptions, plans and quotas** — Stripe integration and all billing/plan fields were removed; public pages capture waitlist intent only. No lead is ever charged.
- **Self-serve founder onboarding and external SaaS marketing surfaces** — accounts are admin-provisioned; onboarding wizard removed.
- **Demo seed data and fabricated fallbacks** — no demo dataset seeder, no auto-seeded notifications/activity, no invented PDF insights, no fake audience personas, no default top channel / default price.
- **Founder/solo growth tooling** — ad campaign creation/bidding is not built (attribution and optional webhook dispatch only); founder-oriented dashboards/copy removed.
- **Audience segment auto-personas** — removed (the API invented reach metrics); segment analytics are not planned until based on real first-party data.
- **Slack / scheduled sprint digests** — not implemented; the app sends in-app notifications and optional Resend lead-alert/reset emails only.

## Next steps (pilot-gated)

1. **Run 3 real client engagements** through intake → publish → traffic → evidence → client report, and log friction in the local engagement conventions doc.
2. **Fix only friction surfaced by pilots** (no speculative features).
3. **Owner ops hygiene**: set `RESEND_API_KEY`/`EMAIL_FROM`, `INTERNAL_SECRET` + website intake call, rotate the Turso token, consider point-in-time restore if the plan supports it.
4. **External spin-out decision** stays deferred until pilot data justifies it; current code and docs target the internal FirstMileDev deployment only.

## Non-negotiable rules

- Scoring/verdicts come only from `lib/scoring.ts`; never hardcode scores, benchmarks, prices or verdicts in UI/API.
- Empty data stays empty (no fabricated averages, winners, testimonials, discounts or seeded rows).
- Client reports contain aggregates only — never lead emails, names or session IDs.
- Public landing copy comes only from client-entered page fields and configured survey options.
- Any schema change requires a committed migration and explicit approval.
