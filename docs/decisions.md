# Design decisions

1. **Workflow, not a free agent.** One bounded LangGraph graph with one capped loop (max 2 rewrites). Least autonomy that works.
2. **Model proposes, code decides, person approves.** Hard rules are pure functions; the verdict is computed by `aggregate_verdict`; a human approves. An approve on any ad with a failing hard rule is refused in the graph *and* the API.
3. **Deterministic first.** The compiler prefers `banned_terms`/`regex`/`max_length`/allowlist checks over `llm_rubric`. 8 of 15 seed rules are code.
4. **Evidence or it didn't happen.** A judge "fail" must quote an exact substring of the ad; otherwise it is downgraded to `unsure` (`verify_evidence`). Deterministic evidence is mapped back through normalization so it is always verbatim.
5. **Claims are mapped by code.** The judge lists claims (verbatim + canonical form); code fuzzy-matches (rapidfuzz >= 90) **and requires identical numbers**, so "200-night trial" never matches "100-night home trial".
6. **Fail closed.** Any node exception, budget breach, timeout, safety block, missing image (when required) or invalid output ends in `NEEDS_HUMAN`. Proven in `tests/test_graph.py`.
7. **Fast -> strong routing.** The fast model judges all soft rules in one call; the strong model re-judges only `unsure` / confidence < 0.75 rules and does vision + rewrites.
8. **Rewrites are never trusted.** Output re-enters `deterministic_checks` and the full pipeline.
9. **Provider-agnostic.** `app/llm/provider.py` exposes one `judge()` interface (Gemini adapter, offline mock, cassette record/replay). The eval harness is what makes a model swap safe: re-run, compare, then switch.
10. **Safe rule changes.** Editing an ACTIVE/ARCHIVED rulebook creates a DRAFT copy (copy-on-write). Publish requires pass+fail examples on every rule and a golden-set test of the *exact* current rules (hash-checked). Rollback re-activates an archived version.
11. **Deviations from the PRD (and why):**
    - Tables are created with SQLAlchemy `create_all` instead of Alembic migrations (faster to ship; add Alembic before a real production rollout). `weekly_reports` was added as a table; `rules.source_sentence`, `reviews.detail/first_pass/escalated` and `golden_ads.state` are small extra columns.
    - SQLite is the zero-setup default for local dev/tests; `docker compose` uses Postgres (+ `PostgresSaver` checkpointer). The Postgres path could not be exercised in the build sandbox (no Docker) - run `docker compose up` once and check `/health`.
    - No shadcn/ui; plain Tailwind components.
    - The audit log is append-only at ORM level (update/delete raise). On Postgres, also `REVOKE UPDATE, DELETE ON audit_log FROM <app_role>`.
    - CI eval gate uses the offline mock provider (deterministic) rather than recorded Gemini cassettes, because no API key was available to record any. `CASSETTE_MODE=record|replay` is implemented; record once with a live key, commit `seed/cassettes.json`, then CI can replay real responses.
    - Visual rules default to `requires_image: false`, so text-only ads skip V1-V3 instead of escalating. Set `requires_image: true` on a rule to make a missing image an `unsure` -> human.
