# FirstMileDev Internal PoD — Agent Execution Plan

**Decision (2026-12-11):** PoD becomes FirstMileDev's internal validation engine, deployed as a private web app on the existing Next.js stack. A Rust/Tauri desktop rewrite was evaluated and **rejected for now** (see Decision Record). External self-serve SaaS is paused, not deleted: code paths stay dormant behind the internal-mode flag.

**How an AI agent should use this document:** execute phases in order. Every task has a file anchor and acceptance check. Do not skip ahead. Run `npm run lint && npm test && npm run build` after every phase (Node 20.19+/22; on the owner's Windows machine use the Node 22 portable path from `LAUNCH_READINESS_PLAN.md` Phase 0). Commit per phase with conventional messages. Never commit `.env`.

---

## Ground rules (apply to every phase)

1. **No new dependencies** without noting why in the commit body.
2. **No schema changes** without a committed migration under `prisma/migrations/` (timestamped folder, `ALTER TABLE` SQL) — Turso prod applies via `scripts/push-turso.ts`.
3. **Tenant isolation is sacred:** every data route goes through `getAuthenticatedWorkspace()` (or checks `workspaceId` explicitly). Public routes must be on the allowlist in Phase 1.
4. **Scoring/verdicts only via `lib/scoring.ts`.** Never hardcode a score, verdict, price, or quota outside `lib/scoring.ts` / `lib/plan-catalog.ts` / `lib/plan-limits.ts`.
5. Anonymous/public surface stays minimal: `/p/[slug]`, `/api/track`, `/api/signals/survey`, `/api/stripe/preorder`, `/api/webhooks/stripe`, `/api/health`, `/r/[token]` (Phase 4). Everything else requires auth.

## Phase 0 — Internal-mode switch (½ day) ✅ DONE 2026-12-11

Goal: one env flag turns the public SaaS into a private internal tool, without deleting billing/pricing code (dormant).

- [x] Add `INTERNAL_MODE` handling in new `lib/internal-mode.ts` — implemented as `isInternalMode()` checking `INTERNAL_MODE` **or** `NEXT_PUBLIC_INTERNAL_MODE` === `"1"` (server guard + client components respectively; set both on internal deployments). Documented in `.env.example`.
- [x] Sign-up closed in internal mode: `app/sign-up/[[...sign-up]]/page.tsx` renders the internal notice + Team Sign In link instead of `<SignUp/>` when `isInternalMode()`. *(Clerk dashboard sign-up disable remains a Phase 1 ops step.)*
- [x] Marketing CTAs gated: nav signed-out primary CTA (desktop + mobile) routes to `/sign-in` labeled "Team Sign In" in internal mode. Onboarding page also guards signed-out visitors in internal mode (notice instead of a wizard that fails at submit). Hero CTAs unchanged (they route to `/onboarding`, which is now guarded; hostname-level protection lands in Phase 1).
- [x] Billing page banner in internal mode: "Internal deployment — plan quotas are advisory…" (`app/dashboard/billing/page.tsx`).
- **Acceptance:** ✅ verified — unit tests (`tests/lib/internal-mode.test.ts`, `tests/pages/internal-mode-signup.test.tsx` both modes), full suite 193/193, lint+build clean; live server with `INTERNAL_MODE=1`: `/sign-up` shows notice with no Clerk form, billing banner renders, zero console errors.

## Phase 1 — Private deployment (½ day, needs owner accounts)

- [x] Turso: `pod-internal` created via MCP (org `anselme23`, region aws-us-east-2, host `pod-internal-anselme23.aws-us-east-2.turso.io`); all 12 migrations pushed + verified (20 tables, `LandingPage.variantId` present); `TURSO_DEFAULT_DATABASE=pod-internal` set. Runtime token was MCP-generated for the push — **rotate it in the dashboard when copying into Vercel** (it passed through agent tooling). Existing legacy `pod-engine` DB left untouched.
- [x] Vercel (partial, 2026-12-11): Vercel MCP connected (OAuth). `create_git_project` **reused the existing `pod` project** (`prj_AHbHIE9B0GZAjnEhIrMmmEQPwuWr`, team `team_MPRGQEHVnzpA4RvLYni0Oxr7`, git `anselmeM/POD`, SSO protection enabled) — repurposing it as the internal deployment instead of a second project. Set production+preview env: `INTERNAL_MODE=1`, `NEXT_PUBLIC_INTERNAL_MODE=1`, `TURSO_DATABASE_URL` + `DATABASE_URL` → `pod-internal`. **Agent completed the Turso secret swap:** fresh `pod-internal` DB token generated via MCP and written directly into Vercel `TURSO_AUTH_TOKEN` (production) inside one script — value never printed/returned (rotate again later if desired; it transited agent tooling). **Not deployed yet** — pending below. Legacy env inventory: Clerk keys (production-only, likely test-era), unused `AUTH_*`/`NEXTAUTH_URL`, Stripe/OpenAI vars, plus a duplicate production-only `DATABASE_URL` entry (id `N904gEfVkyrXZ7qG`) — Vercel MCP has **no env-delete tool** (full 300-tool catalog scanned), and value edits conflict, so it was **retargeted to development-only** via `edit_project_env` with the `pod-internal` value: production now resolves exactly one `DATABASE_URL` (the canonical prod+preview entry). Dashboard deletion of the parked entry is now optional cleanup, not a deploy blocker.
- [x] Auth provider: **migrated Clerk → Better Auth** (2026-12-11, owner decision after Clerk prod required a custom domain + DNS). Self-hosted email/password via Prisma adapter (`lib/auth-server.ts`, `disableSignUp` tied to internal mode), custom sign-in/up forms, Next 16 `proxy.ts` cookie guard, `lib/auth.ts` bridge contract unchanged. Schema: `auth_session`/`auth_account`/`auth_verification` tables (legacy NextAuth tables avoided) + mapped `emailVerifiedStatus` column; migration applied locally **and** to `pod-internal`. `BETTER_AUTH_SECRET`/`BETTER_AUTH_URL` set in Vercel env via MCP. Verified live: sign-up → `/onboarding` → dashboard (workspace auto-heal) → sign-out → sign-in cycle. Team accounts are now provisioned directly in the DB (sign-up disabled in internal mode) — a small admin create-user script is a Phase 6 convenience TODO.
- [ ] Stripe: **test mode is enough** unless client preorder deposits will be charged during pilots (Phase 5 decides). Keep live keys out until then.
- [ ] Before deploy (owner, Vercel dashboard): replace `TURSO_AUTH_TOKEN` with a **fresh `pod-internal` DB token** (dashboard → pod-internal → Tokens; revokes the MCP-generated one), replace Clerk keys with **production instance** keys (next item), delete the duplicate production-only `DATABASE_URL` entry. Then agent pushes code + deploys and verifies below.
- [ ] Verify: `/api/health` healthy; anonymous hit on `/dashboard` → 307 to sign-in; anonymous hit on `/sign-up` → internal notice.
- **Acceptance:** a teammate can sign in on the internal hostname; a stranger cannot create an account.

## Phase 2 — Engagement model (conventions, minimal code) (2–4 h)

One workspace per internal team is existing behavior. Model client engagements as **Projects** inside the FirstMileDev workspace:

- [ ] Naming convention (document in `docs/engagement-conventions.md`): Project = `ClientName — ConceptName`; experiments are sprints/variants underneath.
- [ ] Add `clientName` + `source` free-text **only if** trivial: prefer using existing `Project.description` prefix (`Client: X\nSource: website-lead`) — no schema change in this phase.
- [ ] Wizard default: after W1 fix the wizard already creates project + experiment + draft page. Confirm the draft→publish flow is one click from experiment detail (promote page status to `live`); if not trivial, add a "Publish page" button in `app/dashboard/landing-pages/page.tsx` row actions using the existing PATCH endpoint.
- **Acceptance:** a consultant can go lead → project → live smoke page in under 10 minutes of clicking (time it; write the elapsed time into the conventions doc).

## Phase 3 — FirstMileDev intake integration (1 day)

Goal: a lead from the FirstMileDev website becomes a PoD project without copy-paste.

- [ ] New endpoint `POST /api/internal/intake` (auth: shared secret header `x-internal-secret` compared with `INTERNAL_SECRET` env using `timingSafeEqual`; reject when env unset → 503):
  - Body: `{ clientName, contactName, contactEmail, concept, source }` (validate all present → 400).
  - Creates Project (`name: "${clientName} — ${concept}"`, description includes contact/source) + draft Experiment + draft LandingPage (reuse the creation logic shape from `POST /api/projects` — extract a shared helper `createInitialValidation` in `lib/projects.ts` used by both routes; keep responses compatible).
  - Returns `{ projectId, experimentId, landingPageSlug, dashboardUrl }` (dashboardUrl from `NEXT_PUBLIC_APP_URL`).
- [ ] Rate-limit the endpoint per IP (reuse `lib/rate-limit.ts`, 10/min).
- [ ] Tests: `tests/api/internal-intake.test.ts` — 503 when secret unset, 401 on wrong secret, 201 creates project+experiment+page linked correctly, 400 on missing fields. Mock `@/lib/prisma` like `tests/api/security-matrix.test.ts`.
- [ ] FirstMileDev-site side (separate repo, manual step for owner): add the intake POST to the lead-capture handler after the existing Resend email. Spec for that repo: same payload + `x-internal-secret` header from its env. Do not block PoD phases on it.
- **Acceptance:** curl with the secret creates a visible project in the dashboard; without/wrong secret → 401/503; no anonymous creation path.

## Phase 4 — Client-safe report view (1 day)

Goal: send clients a results link that shows evidence without exposing the internal console.

- [ ] Signed report tokens: `lib/report-token.ts` — HMAC-SHA256 over `projectId` using `REPORT_TOKEN_SECRET` (node `crypto`, base64url, 30-day expiry embedded as `exp` claim segment `payloadB64.sigB64`; verify with `timingSafeEqual`; reject expired/tampered).
- [ ] `GET /api/internal/report-link?projectId=…` (auth + workspace-scoped like other routes): returns `/r/<token>` for a project in the caller's workspace.
- [ ] Public page `app/r/[token]/page.tsx` (server component): verify token → load project + computed score/verdict (via `lib/scoring.ts`), experiments, funnel aggregates, variant table, lead/preorder counts. **Never expose:** emails of individual leads (aggregate counts only), other projects, internal notes, other-token data. Draft/internal insights excluded unless status is final.
- [ ] Add "Copy client report link" button on experiment detail + dashboard overview (uses the endpoint; disabled when secret env unset with tooltip text).
- [ ] Tests: token round-trip/tamper/expiry unit tests (`tests/lib/report-token.test.ts`); route test that a token for project A cannot read project B (swap payload → 404); page test that lead emails are absent from SSR HTML.
- **Acceptance:** consultant sends link → client sees verdict/score/funnel with zero PII and zero access to `/dashboard`.

## Phase 5 — Portfolio / stage-gate view (1–2 days)

Goal: restore the studio lens that streamlining removed — many client concepts, one screen, BUILD/ITERATE/KILL from the shared verdict.

- [ ] Replace the redirect stub at `app/dashboard/portfolio/page.tsx`: table of projects (all workspaces the user belongs to — internal mode is effectively one) showing Client (from naming convention/description), experiments count, traffic, leads, preorders, computed PoD score, verdict badge (shared `verdictFromScore`), last activity.
- [ ] Data source: `GET /api/projects` (already workspace-scoped) enriched client-side with `/api/experiments` + `/api/leads` aggregates — or a new `GET /api/internal/portfolio` if N+1 pain appears (prefer client aggregation first; keep it simple).
- [ ] Filters: verdict status chips (All / GO / PIVOT / KILL / Insufficient), search by client/concept. Row click → project experiments.
- [ ] "Capital preserved" metric: sum over KILL/weak projects of a documented constant (e.g. avoided MVP build estimate from FirstMileDev calculator median) — label clearly as an internal estimate, or omit the metric until the owner defines it. **Do not invent numbers silently** (W7 lesson).
- **Acceptance:** portfolio verdicts match Overview/AI Analyst for the same projects (spot-check two projects against their detail pages).

## Phase 6 — Pilot & hardening (½ day + elapsed time)

- [ ] Run 3 real FirstMileDev leads end-to-end (intake → sprint → client report link). Log cycle time and friction in `docs/engagement-conventions.md`. Fix only P0 friction found.
- [ ] Decide preorder deposits for pilots: if consultants want real $1 holds, set Stripe **test** keys on the internal instance and run one test-card funnel; live keys only when the first paying pilot approves.
- [ ] Backups: enable Turso point-in-time restore/branching on `pod-internal`; write restore steps into `DEPLOYMENT.md` ops notes.
- [ ] Turn off/on drill: `INTERNAL_MODE` unset must restore prior behavior (regression: sign-up page renders `<SignUp/>` again).
- **Acceptance:** 3 pilot engagements completed through the tool; timing notes recorded; no client data in any public route test.

## Phase 7 — Revisit external SaaS (decision point, not a coding phase)

After ≥3 pilots, answer with data: Do clients ask to keep/self-serve the tool? Is sprint demand inbound enough to productize? If yes, external launch reuses everything built here by flipping `INTERNAL_MODE` off and re-running `LAUNCH_READINESS_PLAN.md` Phases 1/3/7. If no, PoD remains a cost-effective internal asset — the correct outcome either way.

---

## Decision Record — Rust desktop evaluated & rejected (for now)

**Proposal considered:** rewrite as a Rust desktop app (Tauri) for FirstMileDev internal use.

**Why rejected:**
1. **Public tier is mandatory.** Smoke pages (`/p/[slug]`), visitor telemetry, preorder webhooks, and Stripe callbacks must be reachable from the public internet 24/7. A desktop app on a consultant's laptop cannot host these (NAT/no inbound). Any Rust design still needs the hosted web backend → two systems to build and maintain.
2. **No offline requirement exists.** Sprint work is collaborative and client-facing (links, webhooks, emails) — connectivity is the point, not a constraint.
3. **Stack economics.** The team's working stack (and where AI agents are fastest) is TypeScript/Next.js — already built, tested (188 tests), and live-verified here. A Tauri rewrite discards that and adds: new React shell (components don't port for free), Rust API/auth design (token auth vs current cookie sessions), code signing/notarization for macOS + Windows, and an updater story.
4. **Distribution cost.** Internal web deployment = a URL + Clerk accounts. Desktop = signing certificates, per-OS builds, update channel.

**What would change the decision (revisit triggers):**
- A client requires on-prem/offline delivery (NDA/air-gap) for validation data.
- Consultants demonstrably need offline field work (client-site workshops with no connectivity) as a core workflow.
- A native capability becomes central (local file processing at scale, hardware integrations) that a browser genuinely cannot do.
- If a desktop presence is ever wanted for convenience only, the cheap move is a **Tauri shell wrapping the deployed web app** (no rewrite) — evaluated then, not now.

**Alternative considered:** Electron — same objections as Tauri for this use case, plus a heavier runtime. Rejected without prototype.

## Definition of done (whole plan)

Internal deployment live; sign-ups closed; intake endpoint tested; client report links leak nothing; portfolio matches detail-page verdicts; 3 pilots completed and timed; `npm run lint && npm test && npm run build` green at every phase; each phase committed separately.
