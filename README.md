# Ad Quality Guard

**Live:** UI https://ad-quality-guard.vercel.app · API https://aqg-api.onrender.com · DB Neon Postgres

A rule-enforcing ad review system the creative team can run themselves. Fictional brand: **Driftwell Sleep**.

> **The agent can't be trusted to follow the rules, so it doesn't have to be:** code enforces hard rules, the judge is measured against people, and a person approves.

*(add: 2-min Loom · live URL)*

## The problem
A creative team shares trial ads and written brand rules, and cannot rely on an AI agent to follow them. The goal is a workflow the team operates alone and that measurably improves ad quality.

## Results (live Gemini, latest recorded run)
`make eval` on the 50-ad golden set with `gemini-3.1-flash-lite` (fast) and `gemini-3-flash-preview` (strong/vision):

| Metric | Value |
|---|---|
| Hard-rule false passes | **0** |
| Verdict agreement / Cohen's kappa | 92% / 0.84 |
| Hard rules H1-H8 | 100% precision and recall |
| Visual rules V1-V3 | 100% on the ads that completed |
| Weakest rules | **S3 plain language** (recall 33%, precision 12%) and **S2 lead with benefit** (precision 40%) |
| Cost per ad / p95 latency | ~$0.0003 / ~10 s (rate-limited free key) |
| Failed closed | 3 ads (V3 vision calls hit the key's quota -> routed to a person, as designed) |

Honest reading: code-enforced rules are perfect; the soft-tone judge is the weak spot. It over-flags S3 on ads that already fail a hard rule (e.g. medical claims called "hype"), and missed the prompt-injection ad on S3 (the ad still FAILs overall via H2). Next cycle: clarify S3's rubric in the Rulebook page, test the diff, publish. Mock-provider numbers (offline, 100%) are kept only for CI and demos.

CI replays these recorded responses (`seed/cassettes.json`), so the gate runs without an API key. The golden-set labels were drafted by an AI assistant and must be reviewed by a human before the numbers are trusted.

## How it maps to the case-study answer
| # | Case-study row | Implemented as |
|---|---|---|
| 1 | Rules -> typed rules, examples, sign-off | Rule Compiler + rulebook versions (`/rulebooks/compile`, Rulebook page) |
| 2 | Labelled trial ads, baseline | Golden set + baseline from labels (`seed/`, `baseline_from_labels`) |
| 3 | Claims map to approved claims | Claims catalog; code maps judge-extracted claims (H2) |
| 4 | Code check -> tone judge -> rewrite/escalate | LangGraph pipeline (`backend/app/graph/build.py`) |
| 5 | Human approval, log, report, decision rule | Queue, audit log, dashboard, weekly report |
| 6 | Handover: safe rule edits | Edit -> test on golden set -> verdict diff -> publish / rollback |

## Improvements after submitting
Vision check for image ads - per-rule judge accuracy as a number - revision rounds and time-to-approval - fast/strong model routing with cost per ad - "improve before stop" decision rule - fail closed everywhere.

## Architecture
```
Next.js UI -> FastAPI -> LangGraph (checkpointed) -> deterministic checks (pure)
                              |                      -> fast model -> strong model (uncertain rules, vision, rewrite)
                              +-> Postgres (rulebooks, reviews, audit log, evals)
```
Graph: `load_context -> deterministic_checks -> text_judge_fast -> [text_judge_strong] -> vision_judge -> aggregate -> PASS: human_approval | text FAIL (<2 tries): rewrite -> deterministic_checks | visual FAIL / 2 failed rewrites / UNSURE / any error: escalate_to_human -> finalize`.

Decisions and deviations from the PRD: [`docs/decisions.md`](docs/decisions.md). n8n belongs at the edges (triggers, Slack buttons, weekly post); an example webhook flow is in `integrations/n8n/`.

## Safe rule changes
Edit a rule -> a DRAFT copy is created -> **Test this change** runs the golden set on both versions and lists every ad whose verdict flips, with the rule responsible -> Publish (blocked until tested and every rule has pass+fail examples) -> Rollback is one click. (The test suite does this with H7 and "best": `test_safe_rule_change_flow`.)

## Production path
n8n for triggers/Slack approvals/weekly post; results to BigQuery; dashboard in the BI tool; 2 weeks shadow mode before go-live; one team first.

## Limitations & next steps
Synthetic data and images; 50-ad golden set; judge accuracy on real creatives unmeasured; no video; one rulebook per deployment; Postgres/Docker path untested in the build sandbox; demo auth is a role picker with signed tokens (no SSO); in-memory LLM cache.

## Run locally
```bash
make install && make images
make test && make eval          # offline, no keys needed
make dev                        # API on :8000 (SQLite by default); in another shell: cd frontend && npm run dev
```
### Going live with Gemini
```bash
export LLM_PROVIDER=gemini GOOGLE_API_KEY=... MODEL_FAST=gemini-3.1-flash-lite MODEL_STRONG=gemini-3-flash-preview
make eval            # real per-rule accuracy; paste the table into Results above
```
Optional: `CASSETTE_MODE=record make eval` once, commit `seed/cassettes.json`, and CI can replay real responses with no key.

Or `docker compose up --build` (Postgres + API + UI). Copy `.env.example` to `.env` for Gemini.

Roles (top-right selector): `creative_lead` (publish/rollback/evals), `reviewer` (approve/reject/override), `viewer`.
