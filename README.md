# PoD Engine

**Proof of Demand** — FirstMileDev's internal demand-validation engine.

PoD runs client validation sprints: create smoke-test landing pages, drive real traffic, capture behavioral signals and waitlist leads, and share evidence-backed verdicts and client-safe reports.

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Framework | Next.js 16 (App Router, Turbopack) |
| Language | TypeScript 5.9 (strict) |
| Styling | Tailwind CSS 4 |
| State | Zustand 5 (API-backed stores) |
| Database | SQLite via Prisma 7 — local `better-sqlite3`, production Turso/LibSQL |
| Auth | Better Auth (email/password, admin-provisioned accounts; production sign-up closed) |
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
cp .env.example .env        # configure local auth/database values
npx prisma migrate deploy   # apply migrations to local ./dev.db
npm run dev                 # http://localhost:3000
```

Production deployments disable public sign-up. Provision team accounts with:

```bash
npx tsx scripts/create-user.mts
```

See `scripts/create-user.mts` for the required environment variables and target-database warning. Local development keeps the Better Auth sign-up endpoint available for Playwright E2E provisioning.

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
| `npm run db:push:turso` | Apply migrations to Turso target |
| `npm run db:backup` | Logical NDJSON backup of a database target |
| `npm run db:restore` | Restore a logical backup into an empty database |

## Project Structure

```
├── app/
│   ├── api/              # Route handlers (experiments, leads, signals, track, ai, workspaces, intake, reports, webhooks)
│   ├── dashboard/        # Overview · Experiments · Demand · Traffic · Portfolio · AI Analyst · History · Team · Settings · Help
│   ├── p/[slug]/         # Public smoke-test pages (templates + intent modal + custom HTML)
│   ├── r/[token]/        # Client-safe aggregate report view
│   ├── sign-in/          # Better Auth sign-in screen
│   ├── forgot-password/  # Password reset request
│   └── reset-password/   # Token-based password reset
├── components/
│   ├── internal/         # Internal FirstMileDev landing
│   ├── dashboard/        # Dashboard widgets (AI generator, custom HTML panel)
│   ├── wizard/           # Experiment wizard pieces (survey builder, preview, launch success)
│   ├── report/           # Client report print/view tracking actions
│   └── ui/               # Primitives (button, card, command palette, etc.)
├── lib/
│   ├── prisma.ts         # Dual-driver client (local SQLite / Turso), fail-closed in prod
│   ├── auth-server.ts    # Better Auth server (production sign-up disabled)
│   ├── workspace.ts      # Tenant resolution and workspace context
│   ├── rbac.ts           # Owner/admin/member roles
│   ├── scoring.ts        # Single-source PoD score/verdict/confidence
│   ├── projects.ts       # Shared project + experiment + draft page creation
│   ├── report-data.ts    # PII-free report aggregation
│   ├── webhooks.ts       # SSRF-guarded ad conversion webhook dispatch
│   ├── leads-csv.ts      # Lead CSV export builder
│   ├── ai-fallback.ts    # Deterministic AI Analyst fallback helpers
│   └── store.ts          # Zustand stores (experiments, leads, landing pages)
├── prisma/               # schema.prisma + migrations
├── scripts/              # Admin provisioning, DB backup/restore, Turso push
└── tests/                # Vitest (unit/api/pages/features) + Playwright E2E
```

## Features

- **Internal Landing** — team entrance and sign-in for FirstMileDev
- **Experiments Wizard** — create a project, experiment and two variant smoke pages with intent survey and branding; optional AI smoke-test generator from a one-sentence concept
- **Landing Pages** — public `/p/[slug]` templates, custom HTML upload, waitlist capture, micro-surveys; add extra pages to an existing project/experiment
- **Behavioral Telemetry** — page views, scroll, CTA/pricing interactions, UTM/click-ID attribution (`/api/track`)
- **Demand Hub** — leads CRM with intent scoring and CSV export, live telemetry, micro-survey friction & price signals
- **Portfolio & Engagement Ops** — client pipeline, stage-gate checklist, service fees/ad spend, retention purge, attention queue
- **Client Reports** — revocable signed aggregate links at `/r/[token]`, FirstMileDev-branded, print/PDF
- **Website Intake** — `POST /api/internal/intake` converts FirstMileDev site leads into projects
- **AI Analyst** — grounded chat over workspace data (LLM with labelled statistical fallback), shared verdicts, Executive Brief PDF
- **Traffic & Attribution** — UTM builder, channel performance, Meta/Google/LinkedIn webhook dispatch (SSRF-guarded)
- **Workspace Access** — Better Auth sign-in, read-only workspace badge, owner/admin/member RBAC

## Documentation

- [`DEPLOYMENT.md`](DEPLOYMENT.md) — Vercel/Turso deployment, env reference, backups, smoke-test checklist
- [`FEATURE_ROADMAP.md`](FEATURE_ROADMAP.md) — current internal scope, removed features and pilot-gated next steps
- [`USER_JOURNEY.md`](USER_JOURNEY.md) — internal FirstMileDev workflow from intake to client report

## License

Private - All rights reserved.
