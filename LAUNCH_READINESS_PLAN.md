# PoD Engine — Launch Readiness Plan (Paid Launch, Vercel + Turso, ASAP P0)

**Decisions locked:** Deploy = **Vercel + Turso/LibSQL** · Scope = **paid launch** (live Stripe, quotas enforced, real pre-orders) · Timeline = **ASAP ship-blockers only** (polish deferred to P1/P2)
**Goal:** A paying founder can sign up → onboard → launch an experiment → publish a public page → capture tracked leads/pre-orders → upgrade via Stripe → get an AI verdict, without data loss, cross-tenant leakage, or a broken build.

---

## 0. Current State — Updated 2026-12-10

| Check | Result |
|---|---|
| Git tree | **Uncommitted launch-hardening diff** (Phases 0/2/4/5 + walkthrough fixes pending): ~25 files, +`.nvmrc`, +`tests/api/security-matrix.test.ts`, +this plan. Nothing committed yet |
| Local verification | ✅ Node 22 baseline green: lint ✅, **174/174 tests** (24 files), production build ✅ (locally via `ALLOW_LOCAL_DB=1`). Dev server runs locally (Clerk *test* app generated via `clerk init` into untracked `.env`) |
| Live walkthrough | ✅ Full user journey executed in-browser 2026-12-10 (see "UX Walkthrough Findings" below) — core loop works via AI Generator; wizard funnel, verdicts, and team invites have P0 defects |
| Codebase | 167 TS/TSX files, 32 API routes, 17 Prisma models, 25 test files, CI exists (`.github/workflows/ci.yml`) |
| Known defects | See walkthrough P0s below; plus `vercel.json` vs `DEPLOYMENT.md` build-command conflict, Dockerfile copies non-existent `public/`, stale README |

**Definition of launch-ready (Go/No-Go):** every P0 item below has an acceptance test passing in production/staging. No P0 items open = go.

---

## Phase 0 — Baseline (½ day) ⛔ Gate G0 ✅ DONE 2026-12-09

*Nothing else counts until the app builds and tests green from a clean install.*

- [x] `npm install` — **Node 22 pinned** (`.nvmrc` + `engines`; system Node 26 fails native `better-sqlite3` build). Fixed root cause: direct dep `better-sqlite3@^13.0.3` (no prebuilds, unused in source) → `^12.11.1` matching `@prisma/adapter-better-sqlite3`'s bundled version
- [x] `npx prisma migrate deploy` (non-interactive, CI-style; `migrate dev` hangs on prompt in non-TTY) + `npm run db:seed` against local SQLite. Fixed root cause: `.env.example` shipped `NODE_ENV="production"` which trips the prod DB guard locally → now `"development"` with comment
- [x] `npm run lint` ✅ · `npm test` ✅ **161/161 at the time (174/174 after Phase 4/5 additions)** · `npm run build` ✅ (locally requires `ALLOW_LOCAL_DB=1`; on Vercel the Turso env vars must exist **at build time** — see Phase 1)
- [ ] Run Playwright: `npm run test:e2e` (requires dev server) — pending, needs running server + browser install
- **Gate G0:** lint + unit/integration tests + production build all pass locally. *(Met, except Playwright.)*

## Phase 1 — Deploy Pipeline Correctness: Vercel + Turso (½–1 day) ⛔ Gate G1

Resolve the known conflict first: `vercel.json` buildCommand runs `db:push:turso` on **every** build (incl. previews), while `DEPLOYMENT.md` says build = `prisma generate && next build` only, and git history shows a revert of build-time push "until Turso credentials are repaired". Pick **one** strategy:

- [ ] **Recommended:** remove `db:push:turso` from the Vercel buildCommand (`build:vercel` script already = `prisma generate && next build`). Apply migrations **once per release** via `npm run db:push:turso` against prod Turso, then deploy. Script is re-runnable/idempotent and fails loudly on genuine migration errors (`scripts/push-turso.ts`)
- [ ] Provision **two** Turso databases: `pod-staging` + `pod-production` (separate tokens). Previews must never touch prod DB
- [ ] Vercel env vars set per-environment (Production/Staging/Preview) — see Env Matrix below; `ALLOW_LOCAL_DB` must **not** be `1` in prod (`lib/prisma.ts` correctly throws otherwise)
- [ ] Verify prod boot: deploy → `GET /api/health` → `{"status":"healthy"}` (503 `degraded` = no-go)
- [ ] Align `DEPLOYMENT.md` + `vercel.json` + README to the final strategy; mark Railway/Docker paths archived (Dockerfile's `COPY /app/public` fails — no `public/` exists)
- **Gate G1:** fresh Vercel preview (staging env) deploys green with zero manual steps; prod deploy green; `/api/health` healthy on both. *Effort: S–M*

## Phase 2 — P0 Functional Bug: Plan Quota Status Mismatch (~½ day)

**Bug:** `lib/plan-limits.ts` (×4) and `app/api/experiments/route.ts:73` treat statuses `["active","testing"]` as active, but the canonical `ExperimentStatus` in `lib/types.ts` is `draft|running|paused|completed|winner`. Quotas likely **never trigger** for real experiments — fatal for a paid launch.

- [x] Define one canonical active set in `lib/plan-limits.ts`: `ACTIVE_EXPERIMENT_STATUSES = ["running","testing","active"]` + `isActiveExperimentStatus()`; updated all 4 quota queries, `POST /api/experiments`, and `PATCH /api/experiments/[id]` promote-gate
- [x] Audit **all** quota enforcement points: landing-pages POST ✓ (402), experiments `[id]` PATCH ✓ (now canonical), members route ✓ (`checkWorkspaceLimit(id,"teamMembers")` exists — verify owner/admin gate in Phase 4), AI gating bool (Phase 5 decision)
- [x] Regression tests in `tests/api/billing-and-ai.test.ts`: count query includes `"running"`; wizard payload `status:"running"` → 402 at trial limit; `isActiveExperimentStatus` unit coverage. Targeted run: 27/27 ✅
- [ ] Manual: trial account hits limit → quota-guard modal appears (`components/billing/quota-guard-modal.tsx`) — quota *display* verified live in walkthrough (Billing `1/1 At Limit` ✅); modal appearance on blocked create still to verify in Phase 7
- **Gate G2:** quota tests green *(met)*; manual modal check pending server. *Effort: S*

## Phase 3 — Paid Launch Billing Hardening (1 day) ⛔ Gate G3

Code is structurally sound (`lib/stripe.ts` returns `null` → 503 when unconfigured; on-the-fly `price_data` fallback exists) — for live money, harden config:

- [ ] Create real Stripe Products/Prices (Self-Serve $99/mo, Studio $999/mo, Sprint $2,500 one-time) and set `STRIPE_PRICE_ID_SELF_SERVE/STUDIO/SPRINT` — **disable reliance on dynamic `price_data` in prod** so prices are auditable in Dashboard
- [ ] Stripe live keys + webhook secret in Vercel prod env; register webhook endpoint on the prod domain for: `checkout.session.completed`, `customer.subscription.created/updated/deleted`, `invoice.payment_failed`, sprint payment success
- [ ] Verify every handler is **idempotent** (replayed webhook = no duplicate plan grants/pre-order marks) and updates `Workspace.plan`/`stripeCustomerId`/`stripeSubscriptionId`/`currentPeriodEnd`
- [ ] Verify checkout/portal return URLs use `NEXT_PUBLIC_APP_URL` on the prod domain (not localhost) — test from the deployed URL
- [ ] Pre-order flow end-to-end with test card `4242 4242 4242 4242`: public page → deposit → `Lead.isPreorder` → dashboard Demand shows it → webhook dispatched
- [x] Replace all `alert()`-based error surfacing (billing checkout/portal, pricing) with inline/toast errors and sanitized messages — ✅ done 2026-12-10 (W5 pass): billing alerts → rendered error banner (state was previously never rendered), pricing gets inline checkout error, checkout/portal API routes return generic errors (full detail server-logged only) and pin return origin to `NEXT_PUBLIC_APP_URL` first. Verified live: upgrade click → inline banner, no dialog, no key leakage
- **Gate G3:** test-mode purchase upgrades plan → quotas rise (`/api/billing/usage`) → cancel/downgrade via portal reverts to trial limits. *Effort: M*

## Phase 4 — Auth & Security Audit (½–1 day) ⛔ Gate G4 ✅ CODE DONE 2026-12-09 (live curl matrix pending Phase 7)

Full 32-route audit performed. **Criticals found & fixed:**
- 🔴 `GET /api/insights` was **unauthenticated & unscoped** (all tenants' insights) → auth + workspace-scoped query
- 🔴 `POST /api/workspaces` accepted client-supplied `plan` (free "studio") and `PATCH /api/workspaces/[id]` allowed plan self-upgrade → plan now changes only via Stripe webhook
- 🔴 SSRF: `POST /api/webhooks/test` fetched arbitrary URLs + echoed responses → admin-only + `isSafeWebhookUrl()` (public https only; blocks localhost/private/link-local/metadata IPs); same validator on webhook registration, stored dispatch (`dispatchAdWebhooks`), and survey dispatch. *Residual: DNS-rebinding → P1*
- 🔴 `POST /api/demo/seed` reachable in prod by any member (quota bypass + fake data) → 404 in production
- 🔴 `POST /api/stripe/preorder`: simulated-success fallback in prod (fake reservations) → 503 in prod, never mock; + per-IP rate limit (10/min), env-pinned return origin, `preorderEnabled` guard. `IntentModal` now aborts tracking/success UI on checkout errors
- ⚠️ `/api/notifications` auto-seeded **fictional demo notifications** for every new user → disabled in production
- ⚠️ `POST /api/signals/survey` public intake had no rate limit → 30/min/IP (mirrors `/api/track`)
- ✅ Verified sound: workspaces/members RBAC (owner/admin gates, owner-delete protection), notifications ownership checks, survey GET scoping, Stripe webhook signature, `/api/health` minimalism, experiments/leads/landing-pages workspace scoping

- [x] **Route-by-route auth matrix** (32 routes classified: authed / signature / public+ratelimited)
- [x] **IDOR/RBAC code fixes + regression tests** — new `tests/api/security-matrix.test.ts` (12 tests: insights 401+scope, plan self-assign ×2, demo-seed prod 404, preorder prod 503/no-mock + disabled-page 403, SSRF validator table, member-role 403s). Full suite **174/174**, lint ✅, build ✅
- [ ] Clerk **production** instance + prod redirect URLs — ops task (Phase 1 env)
- [ ] Live unauth curl matrix against staging — Phase 7
- **Gate G4:** code complete; live verification pending staging deploy.

## Phase 5 — AI Cost & Reliability Guardrails (½ day) ✅ CODE DONE 2026-12-09 (live key/cap = ops)

- 🔴 `POST /api/ai/smoke-test` created `running` experiments with **no quota check and no rate limit** (quota bypass + LLM cost) → active-experiments quota gate (402) + 10/min/workspace rate limit *before* any LLM call; regression test added
- 🔴 `POST /api/ai` let clients set `body.model` (premium-model cost abuse) → model pinned to `OPENAI_MODEL` env server-side
- [x] Upstream fetch now has 25s timeout + try/catch → heuristic fallback instead of 500; fallback honestly labelled via `X-PoD-AI-Source: heuristic|llm` response header
- [x] `canUseAIAnalyst` now enforced in `/api/ai` (403 + `upgradeRequired`); defaults remain `true` on all plans (incl. trial) — **intentional for launch** given 20/min/workspace rate limit; flip trial to `false` in `lib/plan-limits.ts` if abuse appears. Provider spend cap/alert remains an ops task (Phase 1)
- [ ] Live verification on staging (key set → LLM answer; key removed → heuristic, no 500)
- **Gate G5:** code complete; live checks pending staging.

## UX Walkthrough Findings (2026-12-10) — New P0s from live user testing

A complete first-time-user journey was executed in a real browser against the local dev server (fresh Clerk test account → onboarding wizard → AI Generator → public page as visitor → Demand → Overview → AI Analyst → Billing → Traffic/Team/Settings/History → notifications/⌘K/dark-mode). **Core loop works** (AI Generator → live page → survey/preorder → intent-98 lead in Demand, all verified live, zero console errors on those paths). The following defects were found — items 1–5 are launch blockers and must close before Gate G7:

### 🔴 Broken paths / dead ends (P0)
- [x] **W1. Onboarding "Launch" creates no landing page.** ✅ **Fixed 2026-12-10:** `POST /api/projects` now also creates a quota-checked draft landing page (slugified product name + collision suffix, headline from one-liner, price parsed from expected price); failure/quota-exhaustion is non-fatal (`landingPage: null`). Experiment detail "View Live" becomes status-aware Preview/View-Live with the real slug, Create-Smoke-Page CTAs added (header, variants tab header, empty variants card, traffic tab guard). Regression tests in `tests/api/multi-tenancy.test.ts` (creation + quota-skip). Verified live: wizard → POST 201 → detail "Preview Landing Page" → `/p/w1-verify-widget` renders. *Follow-up (P1): draft pages render for anyone holding the slug despite the "only you can see it" banner — gate draft GETs to the owning workspace session.*
- [x] **W2. Sign-up lands on `/`, not `/onboarding`.** ✅ **Fixed 2026-12-10:** explicit `fallbackRedirectUrl` props (`/onboarding` sign-up, `/dashboard` sign-in — props win over env) + fallback env vars added to `.env.example` and local `.env`. Verified live: signed-in hit on `/sign-up` now redirects to `/onboarding`. Re-verify fresh email + Google flows at Phase 7.
- [x] **W3. Team invites unreachable in UI.** ✅ **Fixed 2026-12-10:** removed the unconditional mount redirect in `app/dashboard/team/page.tsx` (page restored), honest invite copy ("Member added — gets access when they sign up with this email"; no email is actually sent), capitalized role badges, Team & Members discovery card in Settings + link in the dashboard user menu. Bonus fix found during walkthrough: the workspace switcher was cosmetic-only (local state, never persisted/sent) — it now sets a `pod-workspace-id` cookie that `lib/workspace.ts` resolves (membership-validated, spoof-safe) and reloads; regression test in `tests/api/multi-tenancy.test.ts`. Verified live: invite → POST 201 + member listed → remove (confirm) → DELETE 200, back to 1 Member.
- [x] **W4. Dead navigation & missing legal pages.** ✅ **Fixed 2026-12-10:** `#validation-method` anchor added to the Signal Ladder section; "For Startup Studios" → `/pricing`; dead "Resources" nav item removed. Footer rewritten with only real destinations (Product anchors/`/pricing`, Company About/Contact mailto, Legal Privacy/Terms) — dead Documentation/Blog/Case-Studies/API/Careers placeholders removed. New `/privacy` + `/terms` pages (real content: data collection incl. visitor telemetry, processors, retention/rights; billing/reservation/AI terms). Verified live: footer = 8 resolving links (zero `#`), anchor scrolls to section, `/privacy` + `/terms` 200.
- [x] **W5. Pricing page advertises removed features & inconsistent price.** ✅ **Fixed 2026-12-10:** new pure-data `lib/plan-catalog.ts` is the single source for names/amounts/modes/periods; Stripe `PRICE_MAP`, marketing `PRICING_TIERS`, and Billing price displays all derive from it (Studio now shows **$999** everywhere, was "Custom" on marketing vs $999 at checkout). Feature lists aligned to enforced `plan-limits` entitlements; removed "Portfolio dashboard"/"FirstMileDevs integration". Regression tests `tests/lib/plan-catalog.test.ts` (catalog↔PRICE_MAP↔tiers consistency, nav hrefs resolve). Verified live on `/pricing` ($999, no FirstMile/Portfolio/"Custom").

### ⚠️ Data integrity / trust (P0)
- [x] **W6. Survey beacon fires 3× per visitor.** ✅ **Fixed 2026-12-10:** step-navigation beacons removed from `IntentModal` — survey sends once on final submit (with email/name enrichment). Verified live: exactly **1** `POST /api/signals/survey` per completed funnel (network-verified).
- [x] **W7. Contradictory/fabricated verdicts.** ✅ **Fixed 2026-12-10:** new shared `lib/scoring.ts` (`computePodScore` sample-weighted 0–100, `sampleConfidence` from traffic, `verdictFromScore` incl. explicit `insufficient_data`). Overview + AI Analyst now compute from identical real aggregates — no 78/84/1240 fallbacks, no 88/64/45 inventions. Overview banner is verdict-aware ("EARLY PAID SIGNAL … PoD Score 56 (Needs Iteration)" instead of simultaneous STRONG/Weak). AI Analyst: honest GO/PIVOT/KILL/INSUFFICIENT headline, "Sample Confidence" (was fake Bayesian 84%), dynamic WTP card (deposits/pre-orders, was hardcoded $49–$79), PDF strip fixed likewise, and the model badge now reflects the real `X-PoD-AI-Source` header (Live only when LLM actually served). Unit tests `tests/lib/scoring.test.ts`; page test updated to computed PIVOT. Verified live: both screens agree (PoD 56, PIVOT/Needs Iteration, 6% sample confidence on 4 visitors, $1/1 pre-order). *Note: DB `Project.podScore/confidence` fields are now legacy/unused by UI — persist computed values server-side as a P1 cleanup.*
- [x] **W8. Experiment vs variant counter divergence.** ✅ **Fixed 2026-12-10:** added nullable `LandingPage.variantId` (migration `20261210000000_add_landingpage_variant_id`, applied locally; Turso push script applies it in prod). AI smoke-test now publishes **one page per variant** (B gets own slug/copy, landing-quota gate for 2 pages added). `/api/track` + survey resolve variant (client → page link, validated against the experiment), bump Variant counters per event, and store honest `variantId` (`""` when unattributed; leads fall back to page id). Regression tests: variant attribution/bump in `preorder-and-ai-generator.test.ts`, dual-page creation assertions, survey `variantId: ""` expectation. Verified live: visitor on Variant B page → B: 2 visitors/2 conv/4 high-intent, A: 0. *(Note: dev StrictMode double-fires page_view locally; production single-fires.)*

### 🎨 UX polish (P1 unless noted)
- Billing/pricing errors use native **`alert()` with raw upstream messages** (walkthrough: checkout 500 → alert leaking `sk_test_…` prefix from the placeholder local key). Replace with inline/toast errors + sanitized messages. *(Error-format part is P0 for Phase 3; visuals P1.)*
- Overview "Copy Link" copies a **relative** `/p/…` path — copy absolute `origin + /p/…`.
- Pricing CTA fires a doomed checkout POST (console 401) before redirecting logged-out users to sign-up — check session first.
- Preorder success copy claims *"Confirmation receipt sent"* — no email is ever sent in any flow.
- Stale labels: "Traffic & Ad Kit" tab (ad kit removed), palette "Ad Webhooks Studio", Settings "FirstMileDevs API".
- A11y: icon-only buttons without accessible names (AI send button, notification toggles); hero heading words merge for screen readers (`somethingnobody`).
- Untested in walkthrough: mobile viewport, PDF executive brief, CSV download, quota-guard modal appearance (Billing quota *display* verified live: trial `1/1 At Limit` ✅).

## Phase 6 — Data Integrity & Ops (½ day) ⛔ Gate G6 — local drill ✅ done 2026-12-10 (Turso-side items pending account)

- [ ] Turso prod: enable point-in-time backups/branching; document restore + token rotation (runbook section below) — *Turso account ready + `pod-internal` DB provisioned with migrations via MCP (2026-12-11, org `anselme23`); backup/branch enablement + restore proof still pending*
- [x] Migration drill: ran `scripts/push-turso.ts` against a **fresh scratch DB** → all **12 migrations applied cleanly** (incl. new `variant_id`), schema verified (20 tables, `LandingPage.variantId` present), production build booted against it → `/api/health` healthy. Scratch artifacts removed after.
- [x] Confirm prod never seeds demo data: `/api/demo/seed` returns 404 in production (Phase 4); `db:seed` is a local-only script; `scripts/clean-mock-data.ts` now **refuses to run when `NODE_ENV=production`** (guard added 2026-12-10)
- [ ] Error visibility: error boundaries exist (`app/error.tsx`, `app/dashboard/error.tsx`); Vercel log review + drain/alerting decision pending staging deploy
- **Gate G6:** local drill ✅; Turso backup/restore proof pending Phase 1 provisioning.

## Phase 7 — Golden-Path Smoke Test (½ day) ⛔ Launch Gate G7

Scripted, on the **staging URL with test-mode money**, then repeated in prod with live keys before announcing.
*(2026-12-10 local pre-run in walkthrough: steps 3–4 pass via AI-Generator-created page; step 1 lands on `/` ❌ W2; step 2's wizard path 404s ❌ W1; step 5 blocked by placeholder-key alert/500 ⚠️; step 6 backend reply works+persisted but header verdict is fabricated ❌ W7; step 7 impossible via UI ❌ W3. Re-run fully after W-fixes.)*

1. Sign up (new Clerk user) → lands in `/onboarding` → workspace auto-created (trial) — ✅ fixed locally (W2); re-verify fresh sign-up on staging
2. Complete wizard → project + experiment created → landing page published → open public `/p/[slug]` — ✅ fixed locally (W1, draft preview); publish-live transition still to verify in-app
3. Second browser/incognito: view page, click CTA, pricing toggle, submit micro-survey + lead → signals/leads appear in Demand & Signals — ✅ verified locally (with W6 duplicate-survey caveat)
4. Stripe test pre-order deposit → lead marked preorder, intent 98, notification in dashboard bell — ✅ verified locally in dev-mock mode; live test-card still pending (Phase 3)
5. Upgrade via checkout (test card) → plan = self-serve → create 2nd experiment (previously 402 on trial) → portal opens, cancel → plan reverts — ⚠️ quota display verified (`1/1 At Limit`); checkout itself pending real test keys
6. AI Analyst: ask a pricing question → grounded answer citing experiment data; PDF/report export works (`jspdf`) — ⚠️ chat answer verified (heuristic, persisted); PDF export untested
7. Invite team member (within trial seat limit) → RBAC: member cannot open Billing — ❌ no UI path exists (W3)
8. `/api/health` = healthy throughout; Vercel function logs error-free

**Gate G7 (launch):** all 8 steps pass in prod config. *Effort: S*

## Phase 8 — Docs & Repo Hygiene (2 hours, parallelizable)

- [x] `README.md`: rewritten 2026-12-10 — TS 5.9, 188 tests, Clerk/Stripe/Turso stack, Node 20/22 requirement, accurate structure/features/status, links to this plan + `DEPLOYMENT.md` + roadmap docs
- [x] `DEPLOYMENT.md` aligned: `vercel.json` buildCommand now `prisma generate && next build` (no schema push at build; migrations once per release via `db:push:turso`, separate Preview/Staging Turso DBs); env reference corrected (fallback redirect vars, `TURSO_DATABASE_URL`, `ALLOW_LOCAL_DB` must-unset warning, canonical `STRIPE_PRICE_ID_*`, real AI vars only — removed unimplemented Anthropic/Groq/Google keys); `docs/DEPLOYMENT.md` consolidated into a pointer to root doc. Rollback procedure: see Rollback section below
- [x] `.env.example` audit: every `process.env` var in code is present or commented (`ALLOW_LOCAL_DB` added); test-vs-live guidance in section headers
- [x] CI (`.github/workflows/ci.yml`): fixed env so the build step can pass — `ALLOW_LOCAL_DB=1` (prod-build DB guard) + format-valid dummy Clerk keys; removed unused legacy `AUTH_*` vars. *First real Actions run still pending push — verify green there*
- [ ] Delete or archive dead code flagged in scan (do **after** launch if risky): `StudioConcept`/`PortfolioSummary` types, legacy redirect stubs — P1, not P0

---

## Environment Matrix (Vercel)

| Var | Staging | Production | Notes |
|---|---|---|---|
| `TURSO_DATABASE_URL` / `DATABASE_URL` | `libsql://pod-staging-…` | `libsql://pod-production-…` | Separate DBs per env — non-negotiable |
| `TURSO_AUTH_TOKEN` | staging token | prod token | Rotate if ever committed/logged |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` | test instance | **live** instance | Redirect URLs set in Clerk dashboard per env |
| `STRIPE_SECRET_KEY`, `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | `sk_test_…` | `sk_live_…` | Never mix test keys into prod env |
| `STRIPE_WEBHOOK_SECRET` | staging endpoint secret | prod endpoint secret | One endpoint per env/domain |
| `STRIPE_PRICE_ID_*` | test prices | live prices | Set explicitly for paid launch (Phase 3) |
| `OPENAI_API_KEY`, `OPENAI_MODEL` | set, low cap | set, capped + alert | Fallback exists but must be a choice, not an accident |
| `NEXT_PUBLIC_APP_URL` | staging URL | prod domain | Drives Stripe return URLs + links |
| `NEXT_PUBLIC_CLERK_SIGN_IN_URL` / `SIGN_UP_URL` / `AFTER_*` | `/sign-in` etc. | same | Per `.env.example` |
| `NEXT_PUBLIC_CLERK_SIGN_UP_FALLBACK_REDIRECT_URL` / `SIGN_IN_FALLBACK_REDIRECT_URL` | `/onboarding` / `/dashboard` | same | **Clerk v7 uses fallback vars over legacy `AFTER_*`** — omission lands new users on `/` (walkthrough W2). Set explicitly per env; also set `forceRedirectUrl` in code |
| `ALLOW_LOCAL_DB` | unset | **unset** | Prod local-SQLite boot must keep throwing |

## P1 — Fast Follows (first 2 weeks post-launch, not blockers)

- Canonicalize experiment statuses everywhere (`running` only); remove `active/testing` legacy strings + dead dashboard types
- Migrate deprecated `middleware.ts` → Next 16 `proxy.ts` convention (build warning observed 2026-12-09; verify Clerk `clerkMiddleware` compatibility/runtime first — do not blind-codemod auth)
- SSRF residual: DNS-rebinding on webhook fetches (validator blocks literal private IPs/hostnames; resolution-aware fetching is the complete fix)
- Preorder semantics: `IntentModal` fires `preorder_placed` tracking (intent-98 lead) *before* Stripe redirect, so checkouts abandoned on Stripe still count as preorders in-dashboard until webhook reconciliation — move definitive capture to the `preorder_success` return and treat the pre-redirect event as `checkout_initiate`-grade signal
- Remove duplicate font loading (layout `<link>` vs CSS `@import`); lazy-load Recharts/`jspdf`; code-split the 600–730-line dashboard pages (`leads`, `ai-analyst`, `page`, `billing`)
- Fix or delete `Dockerfile`/`railway.json` confusion (either make Docker build pass with a real `public/` or archive)
- Email notifications (currently in-app only: `lib/notifications.ts`); Slack/email sprint digests using existing types
- Accessibility + SEO pass on public `/p/[slug]` pages; per-landing-page OG meta
- Per-workspace AI usage quotas in `plan-limits.ts` (replace boolean `canUseAIAnalyst`)
- Mobile/responsive audit (walkthrough was desktop-only) + verify PDF executive brief & CSV export end-to-end
- A11y: accessible names for icon-only buttons (AI send, notification toggles); hero heading screen-reader text; focus-visible states on public pages

## P2 — Deferred

- Postgres migration (schema uses SQLite JSON-as-string fields; only revisit if Turso limits bite) — see `docs/db-comparison.md`
- Portfolio/studio multi-concept features (removed in streamlining; types remain as residue)
- Native email/Slack digest delivery (`DigestDeliveryConfig` types exist, no sender)

## Suggested ASAP Sequence

| Day | Work | Gate |
|---|---|---|
| 0–1 | Phase 0 baseline → Phase 1 deploy strategy + staging Turso/Vercel | G0, G1 |
| 1–2 | Phase 2 quota bug + Phase 4 security matrix (parallel) | G2, G4 |
| 2–3 | Phase 3 Stripe test-mode E2E → live config; Phase 5 AI caps | G3, G5 |
| 3–4 | **Walkthrough P0 fixes W1–W8** ✅ all done locally 2026-12-10 (onboarding→live page, survey dedupe, verdict single-source, team UI, nav/legal/pricing accuracy) — re-verify at Phase 7 staging | W1–W8 |
| 4 | Phase 6 fresh-DB drill; Phase 7 golden path on staging | G6 |
| 3–4 | Prod env promotion, Phase 7 in prod, Phase 8 docs, **launch** | G7 |

## Rollback

Vercel: instant rollback to previous deployment if G7/prod smoke fails. DB: Turso branch restore (Phase 6) — migrations are additive/re-runnable, so code rollback rarely needs DB rollback; confirm no destructive migration shipped in that release before relying on this.
