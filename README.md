# Ad Quality Guard

A rule-enforcing ad review system the creative team can run themselves. Fictional brand: **Driftwell Sleep**.

> **The agent can't be trusted to follow the rules, so it doesn't have to be:** code enforces hard rules, the judge is measured against people, and a person approves.

*(add: 2-min Loom · live URL)*

## The problem
A creative team shares trial ads and written brand rules, and cannot rely on an AI agent to follow them. The goal is a workflow the team operates alone and that measurably improves ad quality.

## Results (latest eval - read the caveat)
`make eval` on the 50-ad golden set, **mock provider** (offline heuristic stand-in, *not a language model*):

| Metric | Value |
|---|---|
| Hard-rule false passes | **0** |
| Verdict agreement / kappa | 100% / 1.00 |
| Weakest rule | S4 (precision 50%: one false fail, g26) |
| Cost per ad / p95 latency | $0.0005 / ~0.2 s (mock) |

**These numbers prove the pipeline, gate and metrics work. They say nothing about Gemini.** The mock was written against this dataset's style, so 100% is expected. To get real numbers: set `LLM_PROVIDER=gemini`, `GOOGLE_API_KEY`, `MODEL_FAST`, `MODEL_STRONG`, then run `make eval` and replace this table. Targets for the real run: p95 < 12 s, < $0.02/ad, hard false passes = 0.

**Golden-set labels were drafted by an AI assistant and must be reviewed and owned by a human before you trust any metric** (PRD §12.2: the judge is never graded against its own answers). Edit `seed/golden_set.jsonl`; the deterministic checks and mock are never used to generate labels.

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
export LLM_PROVIDER=gemini GOOGLE_API_KEY=... MODEL_FAST=gemini-2.5-flash MODEL_STRONG=gemini-2.5-pro
make eval            # real per-rule accuracy; paste the table into Results above
```
Optional: `CASSETTE_MODE=record make eval` once, commit `seed/cassettes.json`, and CI can replay real responses with no key.

Or `docker compose up --build` (Postgres + API + UI). Copy `.env.example` to `.env` for Gemini.

Roles (top-right selector): `creative_lead` (publish/rollback/evals), `reviewer` (approve/reject/override), `viewer`.
