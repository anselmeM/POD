# PoD Engine — Internal Validation Journey (FirstMileDev)

This is how the FirstMileDev team uses PoD to take a client concept from intake to an evidence-backed decision and client report.

## 1. Intake — create the engagement

- **Website intake:** FirstMileDev's site posts `{ clientName, contactName, contactEmail, concept, source }` to `POST /api/internal/intake` with the `x-internal-secret` header. PoD creates a Project (`ClientName — ConceptName`), a draft Experiment and a draft LandingPage. Duplicate submissions within 10 minutes return the existing project.
- **Manual:** create the project/experiment from **Experiments → New Experiment** (or the AI Smoke Test generator from Overview).
- **Engagement details:** complete stage, client contact, contract ref, service fee/paid date, sprint dates, ad spend and retention date in **Portfolio → edit**.

## 2. Build the smoke test

- **Experiments → New Experiment** (3 steps): client concept + headline, offer model and CTA text, page copy/branding/survey questions, then a template. Launching sets the experiment to Running with a 7-day end date and publishes **two public variant pages** (`/p/<slug>` and `/p/<slug>-b`) linked to Variant A/B.
- **AI Smoke Test** (Overview): type a one-sentence client concept; PoD generates two contrasting positioning variants and publishes two public pages. Without an LLM key it uses a deterministic fallback with neutral, prompt-grounded copy.
- **Add extra page:** **Experiments → [experiment] → Create Smoke Page** (or `/dashboard/landing-pages/new`) attaches an additional page to an existing project/experiment.
- **Custom HTML:** choose the Custom HTML template, then upload a self-contained `index.html` from the page editor. Buttons marked `data-pod-cta` open the intent modal.
- Draft, paused and archived pages are preview-only for signed-in workspace members; only **live** pages are public.

## 3. Instrument traffic

1. Add client ad pixels/tags in **Settings → Integrations** (Meta Pixel, Google Ads/GA4, LinkedIn Partner ID).
2. Generate tracked links in **Traffic & Attribution → UTM Builder** (choose the target page, channel preset, campaign fields) and share only those links.
3. Optionally register outbound ad conversion webhooks in **Traffic → Ad Webhooks & Tracking** (admin-only, SSRF-guarded public https targets).

## 4. Collect evidence (Days 1–6)

- Public pages send first-party events to `POST /api/track` (`page_view`, scroll thresholds, `cta_click`, `pricing_interaction`, `lead_captured`) and micro-survey responses to `POST /api/signals/survey`.
- **Demand → Leads CRM:** search/filter leads, inspect intent score and source, export CSV.
- **Demand → Live Telemetry:** funnel, willingness-to-pay card (shows `—` / "No pricing responses yet" until real answers exist), friction distribution, voice-of-customer responses.
- New waitlist leads create a workspace-scoped in-app notification (and email the owner when Resend env is configured).

## 5. Evaluate

- **Overview** and **AI Verdict & Analyst** compute the same PoD Score/verdict from `lib/scoring.ts` (sample 35 / conversion 25 / high-intent 25 / lead volume 15; zero data = 0 + Insufficient Data; Strong ≥ 80, Promising ≥ 60, Needs Iteration ≥ 40, Weak < 40).
- Use grounded prompts in the AI Analyst; the deterministic fallback and Executive Brief PDF only cite recorded workspace data and real insights (no invented stats/benchmarks).
- Export **Executive Brief (PDF)** when a snapshot is needed.

## 6. Deliver & close out

- **Client Report Link** (experiment detail / Overview): mints a signed aggregate link at `/r/<token>` — FirstMileDev-branded, PII-free, print/save-as-PDF, tracks opens, can be revoked/reissued. Old links stop working immediately after reissue.
- **Portfolio:** track stages, revenue/ad spend/CPL, 5-point deliverables checklist (client identified, live page, ≥1 lead or ≥100 visitors, report sent, follow-up decided), attention queue (pending purges, unpaid fees, due reports).
- When the retention date passes or the client asks for deletion, purge the project with the Portfolio trash action (`DELETE /api/projects/[id]`).

## 7. What "done" looks like per engagement

- [ ] Client & concept identified
- [ ] ≥1 live page collecting page views
- [ ] ≥1 lead OR ≥100 visitors backing the verdict
- [ ] Client report link sent
- [ ] Follow-up decided (MVP proposal / iterate / kill)
- [ ] Project archived or purged after retention
