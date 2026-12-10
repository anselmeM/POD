# PoD Engine

**Proof of Demand** — AI-powered demand validation for founders.

PoD Engine helps founders validate product ideas before writing a single line of code. Run experiments, collect behavioral signals, capture paying intent, and get AI-driven verdicts backed by real visitor data.

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Framework | Next.js 16 (App Router, Turbopack) |
| Language | TypeScript 5.9 (strict) |
| Styling | Tailwind CSS 4 |
| State | Zustand 5 (API-backed stores) |
| Database | SQLite via Prisma 7 — local `better-sqlite3`, production Turso/LibSQL |
| Auth | Clerk (multi-tenant workspaces, RBAC) |
| Payments | Stripe (subscriptions, sprint one-time, visitor preorder deposits) |
| AI | OpenAI-compatible endpoint with deterministic statistical fallback |
| Charts | Recharts 3 |
| Animation | Framer Motion 13 |
| Icons | Lucide React |
| Testing | Vitest + Testing Library, Playwright E2E |

Requires **Node 20.19+ or 22** (see `.nvmrc` — native `better-sqlite3` prebuilds don't cover newer majors).

## Getting Started

```bash
git clone https://github.com/anselmeM/POD.git
cd POD
npm install                 # Node 20.19+ / 22 (nvm use)
cp .env.example .env        # fill Clerk keys (or run: npx clerk@latest init for local test keys)
npx prisma migrate deploy   # apply migrations to local ./dev.db
npm run db:seed             # demo data
npm run dev                 # http://localhost:3000
```

Local dev with the placeholder keys in `.env.example` won't boot auth — Clerk keys must be format-valid (`pk_test_…`). `npx clerk@latest init` generates a local test Clerk app non-interactively.

## Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Dev server (Turbopack) |
| `npm run build` | Production build (needs Turso env, or `ALLOW_LOCAL_DB=1` locally) |
| `npm run build:vercel` | `prisma generate && next build` |
| `npm start` | Production server |
| `npm run lint` | ESLint + `tsc --noEmit` |
| `npm test` | Vitest unit/integration suite |
| `npm run test:e2e` | Playwright E2E (needs running server) |
| `npm run db:seed` | Seed demo data |
| `npm run db:reset` | Reset + re-seed |
| `npm run db:push:turso` | Apply migrations to Turso target |

## Project Structure

```
├── app/
│   ├── api/              # 32 route handlers (experiments, leads, signals, track, ai, stripe, workspaces…)
│   ├── dashboard/        # Overview · Tests · Demand · Traffic · AI Analyst · Billing · Team · Settings
│   ├── onboarding/       # 6-step wizard → project + experiment + draft smoke page
│   ├── p/[slug]/         # Public smoke-test pages (5 templates + intent modal)
│   ├── pricing/ · privacy/ · terms/
│   └── sign-in/ · sign-up/  # Clerk catch-all auth pages
├── components/
│   ├── marketing/        # Landing page sections, nav, footer
│   ├── dashboard/ · billing/
│   └── ui/               # Primitives (button, card, command palette…)
├── lib/
│   ├── prisma.ts         # Dual-driver client (local SQLite / Turso), fail-closed in prod
│   ├── auth.ts · workspace.ts · rbac.ts   # Clerk bridge, tenant resolution, roles
│   ├── scoring.ts        # Single-source PoD score/verdict/confidence
│   ├── plan-catalog.ts · plan-limits.ts · stripe.ts   # Pricing single source, quotas, Stripe
│   ├── store.ts          # Zustand stores (wizard, experiments, leads, landing pages)
│   └── types.ts · stats.ts · webhooks.ts · rate-limit.ts …
├── prisma/               # schema.prisma (17 models), migrations, seed
└── tests/                # Vitest (unit/api/pages/billing/features) + Playwright e2e
```

## Features

- **Onboarding Wizard** — 6-step guided setup; creates project + experiment + draft smoke page
- **AI Smoke-Test Generator** — one sentence → experiment, 2 variants, 2 live pages/formats
- **Landing Pages** — 5 templates on public `/p/[slug]`, preorder deposits, micro-surveys
- **Behavioral Telemetry** — page views, scroll, CTA/pricing interactions, UTM/click-ID attribution (`/api/track`)
- **Leads & Preorders** — intent scoring (98 paid / 90 waitlist), CSV export, Stripe deposit holds
- **AI Analyst** — grounded chat over workspace data (LLM with labelled statistical fallback), verdicts, PDF briefs
- **Traffic & Attribution** — UTM builder, channel performance, Meta/Google/LinkedIn webhook dispatch (SSRF-guarded)
- **Billing** — Stripe subscriptions/sprint with enforced plan quotas (402 + upgrade prompts)
- **Multi-tenancy** — Clerk auth, workspace switcher (cookie-backed), owner/admin/member RBAC

## Current Status

Local launch hardening is complete; production deploy is the remaining step:

- ✅ Baseline green: lint, **188 tests** (Vitest), production build, CI workflow
- ✅ Release-hardening: quota enforcement (canonical active statuses), fail-closed DB/Stripe/AI paths, SSRF-guarded webhooks, tenant-isolation audit, workspace-plan self-assignment closed
- ✅ Live user walkthrough + fixes W1–W8 (onboarding→live page, signup redirects, team UI, survey dedupe, verdict single-source, variant counter attribution, nav/legal pages, pricing single-source)
- ⏳ Pending: Vercel + Turso provisioning, Clerk/Stripe production config, fresh-DB migration drill, staging golden-path re-run — see [`LAUNCH_READINESS_PLAN.md`](LAUNCH_READINESS_PLAN.md) and [`DEPLOYMENT.md`](DEPLOYMENT.md)

## Documentation

- [`LAUNCH_READINESS_PLAN.md`](LAUNCH_READINESS_PLAN.md) — launch gates, env matrix, walkthrough findings
- [`DEPLOYMENT.md`](DEPLOYMENT.md) — Vercel/Turso deployment, env reference, rollback
- [`STREAMLINE_TASKS.md`](STREAMLINE_TASKS.md) — dashboard consolidation history
- [`FEATURE_ROADMAP.md`](FEATURE_ROADMAP.md) — product roadmap

## License

Private — All rights reserved.
