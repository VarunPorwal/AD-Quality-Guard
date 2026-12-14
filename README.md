# Ad Quality Guard

An AI agent that reviews paid-social ads before they go live. It takes ads from the website, from Slack or from a Google Sheet, enforces the hard brand and legal rules in code, uses a model only for tone and imagery, writes a minimal fix when something breaks, re-checks the fix, and waits for a person to approve. Decisions made in any of those places are written back to all of them.

**[Watch the 2-minute demo](https://youtu.be/JFcszuhffIk)** · [Open the live app](https://ad-quality-guard.vercel.app)

[![CI](https://github.com/VarunPorwal/AD-Quality-Guard/actions/workflows/ci.yml/badge.svg?branch=claude/gifted-galileo-bmopcs)](https://github.com/VarunPorwal/AD-Quality-Guard/actions/workflows/ci.yml)

| | |
|---|---|
| Application | https://ad-quality-guard.vercel.app |
| API | https://aqg-api.onrender.com ([health](https://aqg-api.onrender.com/health)) |
| Database | Neon Postgres |
| Integrations | Slack (`/checkad`, live updates, approve in Slack) · Google Sheets (rows checked and written back) |
| Demo video | [Watch on YouTube (1:49)](https://youtu.be/JFcszuhffIk) · [video file](docs/demo/ad-quality-guard-demo.mp4) · [script](docs/demo/script.md) |
| Documents | [PRD](PRD.md) · [Design decisions](docs/decisions.md) · [Deployment](DEPLOY.md) |

Prepared for the Puffy *AI Agent Engineer, Internal Workflows* case study. Seed data uses a fictional brand, Driftwell Sleep. No Puffy names, logos or photography are used. The interface uses a navy and blue palette with a light and a dark mode.

## Two-minute tour

| Where | Do this | What happens |
|---|---|---|
| Website | Open **Check an ad**, paste *"Our mattress cures back pain. Try it for 100 nights."* and press Check | Each step of the run lights up live. The code rules catch the health claim, the agent rewrites only that phrase, every rule runs again on the fix, and **Approve with suggested fix** appears. Approved ads land on **Approved ads**, ready to copy or export as CSV |
| Slack | Type `/checkad` in the review channel | A form opens. The agent posts one message and edits it as each step finishes, then shows **Approve** and **Send back**. Clicking a button resumes the paused review |
| Google Sheets | Add a row to the **Ad drafts** tab and leave Status empty | Within about 20 seconds the row is checked and the status, problems and suggested fix are written back. The same ad is posted to Slack. Once approved, the row turns Approved and the final copy is added to **Ready to publish** |

## Why this is an agent and not a prompt

| Property | How it shows up |
|---|---|
| Acts through tools | A rules engine, two model tiers, a vision model, a rewrite step, the Slack Web API and the Google Sheets API |
| Starts work on its own | Watches the sheet for new rows and listens for Slack commands, in addition to the website |
| Keeps state | Every review is a LangGraph thread checkpointed in Postgres; it pauses at the human step and resumes from Slack, the sheet's approval or the website, even after a restart |
| Bounded | One loop with at most two rewrites, each re-checked from the first rule; a rewrite may only touch the fields that contain a quoted problem |
| Safe by construction | The verdict is computed in code, a failing hard rule can never be approved, errors route to a person, and every action is written to an append-only log |

## Problem

The creative team works from written brand rules and a set of trial ads, and a general-purpose AI agent cannot be relied on to apply those rules consistently. Rules such as "no medical claims" must hold on every ad, not on most of them. The system therefore does not depend on the model following instructions: every rule that can be expressed as code is enforced by code, the model is limited to tone and imagery, its judgements are evaluated against labelled examples, and a reviewer approves every ad.

## Results

Evaluation on 50 labelled ads using `gemini-3.1-flash-lite` (default) and `gemini-3-flash-preview` (second opinion, images). Suggested fixes use the fast model and are not part of this evaluation. The responses are recorded and replayed in CI, so the same result is re-verified on every push.

| Metric | Result |
|---|---|
| Ads breaking a hard rule that were passed | **0 of 50** |
| Verdict agreement with reviewers | **92%** (46 of 50) |
| Cohen's kappa | **0.84** |
| Hard rules (8, code) | 100% precision and recall |
| Image rules (3, vision model) | 100% agreement on 12 image ads |
| Cost per ad | **$0.0003** (26% of ads used the stronger model) |
| Time per ad, single pass | ~3 s on the live API |
| Ads routed to a person due to errors | 3 of 50 (API quota), none passed |
| Baseline from labels | 36% first-pass rate, 0.64 revision rounds per ad |

**Per rule**

| Rule | Method | Ads | Precision | Recall | Agreement |
|---|---|:-:|:-:|:-:|:-:|
| H1 No medical or health claims | Code | 47 | 100% | 100% | 100% |
| H2 Every claim maps to an approved claim | Code | 47 | 100% | 100% | 100% |
| H3 Discount requires "Terms apply" | Code | 47 | 100% | 100% | 100% |
| H4 Discount must not exceed 50% | Code | 47 | 100% | 100% | 100% |
| H5 Length limits (40 / 125 / 20) | Code | 47 | 100% | 100% | 100% |
| H6 No competitor brand names | Code | 47 | 100% | 100% | 100% |
| H7 No unsupported superlatives | Code | 47 | 100% | 100% | 100% |
| H8 Urgency only during a promotion | Code | 47 | 100% | 100% | 100% |
| S1 Warm, calm, confident tone | Model | 47 | 100% | 100% | 100% |
| S2 Lead with a customer benefit | Model | 47 | 40% | 100% | 94% |
| S3 Plain language | Model | 47 | 12% | 33% | 81% |
| S4 Exactly one call to action | Model | 47 | 100% | 100% | 100% |
| V1 Logo in a corner | Vision | 12 | 100% | 100% | 100% |
| V2 Product clearly visible | Vision | 12 | 100% | 100% | 100% |
| V3 On-image text under ~20% | Vision | 12 | n/a | n/a | 100% |

Precision and recall are measured on the "fail" class. n/a: no ad in the set failed that rule.

**Interpretation**

- The rules enforced in code are exact. The weakness is the tone judge: S3 and S2 over-flag ads that already fail a hard rule. Overall verdicts remain correct because the hard rule decides, but the extra flags add noise for reviewers. The next step is to tighten the S3 rubric through the rule-change process below and re-measure.
- Production volume is too low to judge impact yet (about 15 live checks). The decision rule on the Impact page reports "collecting data".
- Live checks that need a rewrite take longer: each rewrite is a full second pass, and the API runs on a free tier that sleeps when idle. Rewrites were moved to the fast model with low thinking after a 42 s check was observed with the strong model.
- The labels in `seed/golden_set.jsonl` were drafted with an AI assistant and must be reviewed by the team before these figures are used for a go-live decision.

## Review pipeline

```mermaid
flowchart LR
    A[Ad submitted<br/>website, Slack or sheet] --> B[Code checks<br/>8 hard rules]
    B --> C[Tone check<br/>fast model]
    C -->|unsure| D[Second opinion<br/>strong model]
    C --> E[Image check<br/>vision model]
    D --> E
    E --> F{Verdict<br/>computed in code}
    F -->|pass| G[Reviewer approves or sends back<br/>on the website or in Slack]
    F -->|text fails, under 2 attempts| H[Suggested rewrite]
    H -->|full re-check| B
    F -->|image fails, attempts used,<br/>unsure, or any error| I[Escalated to reviewer]
```

| Guarantee | Implementation | Tests |
|---|---|---|
| The model proposes, code decides, a person approves | Verdict computed by `aggregate_verdict`; approval of an ad with a failing hard rule is refused in the graph and in the API | `test_approve_refused_when_hard_rule_failing`, `test_hard_fail_cannot_be_approved` |
| Every model failure cites evidence | A "fail" must quote an exact substring of the ad, otherwise it is downgraded to "unsure" | `test_evidence_downgrade`, `test_h1_evidence_is_substring` |
| Claims are matched in code | Model-extracted claims are fuzzy-matched to the approved list and must contain identical numbers ("200-night" never matches "100-night") | `test_claim_mapping` |
| Fail closed | Errors, timeouts, quota limits and invalid output route to a reviewer, never to a pass; completed checks are kept for the reviewer | `test_llm_error_fails_closed`, `test_transient_error_retries_then_fails_closed`, `test_fail_closed_keeps_finished_code_checks` |
| Bounded autonomy | One loop, at most two rewrites, each re-checked from the first step; a rewrite may only change fields that contain a quoted problem | `test_fix_keeps_fields_without_a_problem`, `test_text_fail_rewrites_then_passes`, `test_two_failed_rewrites_escalate` |
| Durable state | Each step is checkpointed in Postgres; a review awaiting approval survives an API restart | Verified locally against Postgres 16 |

## Rule changes

A rule edit creates a draft; the live rules are unchanged. "Test this change" runs all 50 labelled ads against both the draft and the live version and lists every ad whose verdict changes, with the rule responsible. Publishing is blocked until the exact current draft (by hash) has been tested and every rule has a passing and a failing example. The previous version is archived and can be restored in one step. Covered by `test_safe_rule_change_flow`.

## Quality gate

Each push runs the backend test suite (72 tests) and the 50-ad evaluation twice: once with the offline provider and once replaying the recorded Gemini responses. The build fails if any of the following holds:

| Condition | Threshold |
|---|---|
| Ads breaking a hard rule that were passed | more than 0 |
| Overall verdict agreement | below 85% |
| Recall on any rule versus the stored baseline | drops by more than 10 points |

A scheduled workflow (`.github/workflows/eval.yml`) runs the same evaluation against the live models daily when an API key is configured.

## Rollout decision

Tracked on the Impact page against the baseline derived from the labels:

| State | Condition |
|---|---|
| Expand | First-pass rate above the 36% baseline and reviewer overrides below 15%, for two consecutive weeks |
| Improve | Not yet better: refine rules or prompts and re-test on the labelled ads |
| Stop | No improvement after two improvement cycles |

## Application

| Page | Audience | Purpose |
|---|---|---|
| Home | All | Start a check, see pending decisions and the most common rule failures |
| Check an ad | Marketers, reviewers | Submit copy and an optional image; watch each check run live; receive a verdict, the exact words at issue and a suggested fix; reviewers can approve or send back on the spot |
| Waiting for you | Reviewers | Inbox of checked ads; approve, send back or report an incorrect result |
| Approved ads | All | Every approved ad with its final copy, approver and rules version; copy the text or download a CSV for the ad platform (`GET /approved`) |
| Rules | All | Each rule in plain language with passing and failing examples; editing for leads |
| Impact | Leads | Performance against the baseline and the rollout decision |
| Accuracy | Leads | Per-rule agreement and every disagreement with quoted evidence |
| Activity | Leads | Append-only log of checks, decisions, rule changes and evaluations |
| How it works | All | Interactive view of the review graph |

## Integrations

The same review agent takes work from three places and reports decisions back to all of them. Each integration turns on when its settings are present, and an outage in Slack or Google never changes a review's result.

| App | What it does | Settings |
|---|---|---|
| Slack | `/checkad` opens a form. The agent posts one message per ad in the review channel and edits it live as each step runs, then shows Approve and Send back buttons that resume the paused review. Ads checked on the website or in the sheet are posted too, and a decision made anywhere updates the message. Requests are verified with Slack's signing secret. | `SLACK_BOT_TOKEN`, `SLACK_SIGNING_SECRET`, `SLACK_CHANNEL_ID` |
| Google Sheets | New rows in the Ad drafts tab are picked up within about 20 seconds, checked, and the status, problems and suggested fix are written back to the row. Approved ads are added to the Ready to publish tab. The tabs are created on first run. | `GOOGLE_SHEET_ID` and the service account key as the secret file `google-service-account.json` |

Endpoints: `POST /integrations/slack/commands`, `POST /integrations/slack/interactions`, `GET /integrations/status`, `POST /integrations/sheets/sync`. The Home page shows which apps are connected.

## Architecture

| Layer | Technology | Notes |
|---|---|---|
| Interface | Next.js 15, Tailwind, React Flow | Hosted on Vercel |
| API | FastAPI, Pydantic v2 | Signed role tokens, idempotency keys on decisions; hosted on Render (`render.yaml`) |
| Workflow | LangGraph | Single bounded graph with a human interrupt and Postgres checkpoints |
| Hard rules | Python | Banned terms, patterns, length limits, approved-claims matching; 8 of 15 rules need no model |
| Models | Google Gemini | Fast model for all soft rules in one call; strong model only for uncertain rules and images; minimal-edit rewrites on the fast model |
| Model interface | Provider abstraction with record and replay | Model changes are evaluated before they are adopted; CI needs no key |
| Data | Neon Postgres (SQLite locally) | Rulebooks, reviews, results, append-only audit log, evaluation runs, checkpoints |
| Integrations | Slack Web API, Google Sheets API | Signed Slack requests, a service account for the sheet, a background watcher for new rows; best effort, never changes a verdict. An n8n example is kept in `integrations/n8n/` |

```
backend/app/
  checks/deterministic.py   code-enforced rules
  graph/build.py            review graph: routing, verdict, rewrite loop, human interrupt
  llm/                      provider interface (Gemini, offline, record/replay) and router
  evals/                    evaluation harness and CI gate
  integrations/             Slack and Google Sheets clients and the hub that connects them to reviews
  services.py               reviews, decisions, rule changes, audit log
  main.py                   API
backend/tests/              72 tests
frontend/app/               application pages
prompts/                    versioned prompts
seed/                       rulebook, approved claims, 50 labelled ads, images, recorded responses
```

## Running locally

```bash
make install
```

```bash
make test
```

```bash
make eval
```

```bash
make dev
```

`make dev` starts the API on port 8000 with SQLite; start the interface with `cd frontend && npm run dev`. `docker compose up --build` runs Postgres, the API and the interface together.

To evaluate against Gemini:

```bash
export LLM_PROVIDER=gemini GOOGLE_API_KEY=... MODEL_FAST=gemini-3.1-flash-lite MODEL_STRONG=gemini-3-flash-preview
```

```bash
make eval
```

Set `CASSETTE_MODE=record` to store the responses in `seed/cassettes.json` for replay in CI.

Roles are selected in the sidebar: `creative_lead` (rules, evaluations, activity), `reviewer` (approve, send back, report), `viewer` (read only).

## Mapping to the case-study answer

| Step | Implementation |
|---|---|
| Written rules become typed rules with examples and sign-off | Rule compiler and versioned rulebooks |
| Labelled trial ads and a baseline | 50-ad labelled set; baseline computed from labels |
| Claims map to approved claims | Approved-claims list with code matching (H2) |
| Code check, tone judge, rewrite or escalate | LangGraph review graph |
| Human approval, logging, reporting, decision rule | Reviewer inbox, activity log, Impact page, weekly summary |
| Safe hand-over of rule changes | Draft, test on labelled ads, verdict diff, publish, roll back |

## Limitations

- Labels were drafted with an AI assistant and require review by the team.
- The Gemini key is on the free tier (20 requests per day for the strong model). When the quota is exhausted, ads are routed to a reviewer immediately, without retrying. Enable billing or set `MODEL_STRONG` to the fast model before production use.
- Data is synthetic: 50 text ads and 15 simplified images. Accuracy on production creative and on video has not been measured.
- Authentication is a demo role selector with signed tokens; production requires SSO. Schema migrations (Alembic) are not yet in place.
- Slack and Google Sheets are connected; publishing to Meta Ads Manager is not. The proposed next step is to create approved ads as paused drafts through the Meta Marketing API, then run two weeks in shadow mode with one team before go-live.
- The API runs on a free tier that sleeps when idle; a keep-alive check on `/ping` (no database or model call) keeps it awake during demos.
