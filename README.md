# PoD Engine

**Proof of Demand** — FirstMileDev's internal demand-validation engine.

PoD runs client validation sprints: create smoke-test landing pages, drive real traffic, capture behavioral signals and leads/preorders, and share evidence-backed verdicts and client-safe reports.

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Framework | Next.js 16 (App Router, Turbopack) |
| Language | TypeScript 5.9 (strict) |
| Styling | Tailwind CSS 4 |
| State | Zustand 5 (API-backed stores) |
| Database | SQLite via Prisma 7 - local `better-sqlite3`, production Turso/LibSQL |
| Auth | Better Auth (email/password, admin-provisioned accounts; production sign-up closed) |
| Payments | Optional Stripe refundable preorder deposits for public smoke pages (waitlist fallback; no SaaS billing) |
| AI | OpenAI-compatible endpoint with deterministic statistical fallback |
| Charts | Recharts 3 |
| Animation | Framer Motion 13 |
| Icons | Lucide React |
| Testing | Vitest + Testing Library, Playwright E2E |

Requires **Node 20.19+ or 22** (see `.nvmrc` - native `better-sqlite3` prebuilds don't cover newer majors).

## Getting Started

```bash
git clone https://github.com/anselmeM/POD.git
cd POD
npm install                 # Node 20.19+ / 22 (nvm use)
cp .env.example .env        # configure local auth/database values
npx prisma migrate deploy   # apply migrations to local ./dev.db
npm run db:seed             # optional demo data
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
| `npm run db:seed` | Seed demo data |
| `npm run db:reset` | Reset + re-seed |
| `npm run db:push:turso` | Apply migrations to Turso target |

## Project Structure

```
├── app/
│   ├── api/              # Route handlers (experiments, leads, signals, track, ai, preorder, workspaces, intake, reports)
│   ├── dashboard/        # Overview · Tests · Demand · Traffic · Portfolio · AI Analyst · Team · Settings
│   ├── onboarding/       # 6-step wizard: project + experiment + draft smoke page
│   ├── p/[slug]/         # Public smoke-test pages (templates + intent modal)
│   ├── r/[token]/        # Client-safe aggregate report view
│   ├── sign-in/          # Better Auth sign-in screen
│   └── forgot-password/  # Password reset request/flow
├── components/
│   ├── internal/         # Internal landing
│   ├── dashboard/        # Dashboard widgets and editors
│   └── ui/               # Primitives (button, card, command palette, etc.)
├── lib/
│   ├── prisma.ts         # Dual-driver client (local SQLite / Turso), fail-closed in prod
│   ├── auth-server.ts    # Better Auth server (production sign-up disabled)
│   ├── workspace.ts      # Tenant resolution and workspace context
│   ├── rbac.ts           # Owner/admin/member roles
│   ├── scoring.ts        # Single-source PoD score/verdict/confidence
│   ├── stripe.ts         # Optional preorder deposit client/guards
│   ├── projects.ts       # Shared project + experiment + draft page creation
│   ├── report-data.ts    # PII-free report aggregation
│   └── store.ts          # Zustand stores (wizard, experiments, leads, landing pages)
├── prisma/               # schema.prisma, migrations, seed
├── scripts/              # Admin provisioning, DB backup/restore, Turso push
└── tests/                # Vitest (unit/api/pages/features) + Playwright E2E
```

## Features

- **Internal Landing** - team entrance and sign-in for FirstMileDev
- **Onboarding Wizard** - guided setup; creates project + experiment + draft smoke page
- **AI Smoke-Test Generator** - one sentence -> experiment, 2 variants, 2 live pages
- **Landing Pages** - public `/p/[slug]` templates, preorder/waitlist capture, micro-surveys
- **Behavioral Telemetry** - page views, scroll, CTA/pricing interactions, UTM/click-ID attribution (`/api/track`)
- **Leads & Preorders** - intent scoring (98 paid / 90 waitlist), CSV export, optional Stripe deposit holds
- **Portfolio & Engagement Ops** - client pipeline, stage-gate checklist, fees/ad spend, retention purge, attention queue
- **Client Reports** - revocable signed aggregate links at `/r/[token]`
- **Website Intake** - `POST /api/internal/intake` converts FirstMileDev site leads into projects
- **AI Analyst** - grounded chat over workspace data (LLM with labelled statistical fallback), verdicts, PDF briefs
- **Traffic & Attribution** - UTM builder, channel performance, Meta/Google/LinkedIn webhook dispatch (SSRF-guarded)
- **Workspace Access** - Better Auth sign-in, workspace switcher, owner/admin/member RBAC

## Documentation

- [`DEPLOYMENT.md`](DEPLOYMENT.md) - Vercel/Turso deployment, env reference, backups, smoke-test checklist
- [`FIRSTMILEDEV_INTERNAL_PLAN.md`](FIRSTMILEDEV_INTERNAL_PLAN.md) - internal rollout phases and pilot gates
- [`docs/engagement-conventions.md`](docs/engagement-conventions.md) - how client engagements are run and timed

## License

Private - All rights reserved.
