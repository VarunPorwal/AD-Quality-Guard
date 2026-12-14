"""Application services: rulebooks, reviews, approvals, evals, metrics. Thin layer over DB + graph."""
import hashlib, json, time
from collections import Counter
from datetime import timedelta
from pathlib import Path
from fastapi import HTTPException
from langgraph.types import Command
from sqlalchemy import select, func
from sqlalchemy.orm import Session

from app import db
from app.core.config import Settings
from app.evals.runner import baseline_from_labels, compute_metrics, diff_runs, run_golden
from app.graph.build import new_state
from app.graph.deps import StaticDeps, read_seed_image
from app.prompts import load, prompt_version
from app.schemas import CompileOut, Rule, RuleExample, WeeklyOut


# ------------------------------------------------------------------ helpers
def audit(s: Session, actor: str, event: str, entity: str, entity_id, **data):
    s.add(db.AuditLog(actor=actor, event=event, entity=entity, entity_id=str(entity_id), data=data))


def rule_from_row(r: db.RuleRow) -> Rule:
    return Rule(id=r.rule_key, title=r.title, kind=r.kind, check=r.check, params=r.params, rubric=r.rubric,
                severity=r.severity, examples=[RuleExample(**e) for e in r.examples], source_sentence=r.source_sentence)


def rules_hash(rules: list[Rule]) -> str:
    return hashlib.sha256(json.dumps([r.model_dump() for r in rules], sort_keys=True).encode()).hexdigest()[:16]


def get_version(s: Session, v: int) -> db.RulebookVersion:
    rv = s.scalar(select(db.RulebookVersion).where(db.RulebookVersion.version == v))
    if not rv:
        raise HTTPException(404, f"rulebook v{v} not found")
    return rv


def active_version(s: Session) -> db.RulebookVersion:
    rv = s.scalar(select(db.RulebookVersion).where(db.RulebookVersion.status == "ACTIVE"))
    if not rv:
        raise HTTPException(409, "no active rulebook")
    return rv


def version_rules(s: Session, rv: db.RulebookVersion) -> list[Rule]:
    rows = s.scalars(select(db.RuleRow).where(db.RuleRow.rulebook_version_id == rv.id).order_by(db.RuleRow.id))
    return [rule_from_row(r) for r in rows]


def catalog(s: Session) -> list[dict]:
    return [{"claim_key": c.claim_key, "text": c.text} for c in s.scalars(select(db.Claim).where(db.Claim.active))]


def add_rules(s: Session, rv: db.RulebookVersion, rules: list[Rule]):
    for r in rules:
        s.add(db.RuleRow(rulebook_version_id=rv.id, rule_key=r.id, title=r.title, kind=r.kind, check=r.check, params=r.params,
                         rubric=r.rubric, severity=r.severity, examples=[e.model_dump() for e in r.examples],
                         source_sentence=r.source_sentence))


def idempotent(s: Session, key: str | None, fn):
    if not key:
        raise HTTPException(400, "Idempotency-Key header required")
    prev = s.get(db.Idempotency, key)
    if prev:
        return prev.response
    out = fn()
    s.add(db.Idempotency(key=key, response=json.loads(json.dumps(out, default=str)))); s.commit()
    return out


# ------------------------------------------------------------------ seeding
def seed(s: Session, cfg: Settings):
    sd = Path(cfg.seed_dir)
    if not s.scalar(select(func.count()).select_from(db.Claim)):
        for c in json.loads((sd / "claims.json").read_text()):
            s.add(db.Claim(**c))
    if not s.scalar(select(func.count()).select_from(db.RulebookVersion)):
        rv = db.RulebookVersion(version=1, status="ACTIVE", created_by="seed", published_at=db.now(),
                                source_text=(sd / "rulebook_v1.md").read_text(), notes="seed rulebook v1")
        s.add(rv); s.flush()
        add_rules(s, rv, [Rule(**r) for r in json.loads((sd / "rulebook_v1.json").read_text())])
    if not s.scalar(select(func.count()).select_from(db.GoldenAd)):
        for l in (sd / "golden_set.jsonl").read_text().splitlines():
            d = json.loads(l)
            payload = {k: d[k] for k in ("headline", "primary_text", "cta", "has_promo")}
            if d.get("image"):
                payload["image"] = d["image"]
            s.add(db.GoldenAd(id=d["id"], payload=payload, expected=d["expected"], expected_verdict=d["expected_verdict"]))
    s.commit()


# ------------------------------------------------------------------ rulebooks
def compile_rules(ctx, s: Session, source_text: str, claims: list[str], actor: str) -> db.RulebookVersion:
    _, system = load("compiler")
    try:
        cr = ctx.router.call(task="compile", tier="strong", schema=CompileOut, system=system, user=source_text,
                             payload={"source_text": source_text})
        rules = []
        for c in cr.parsed.rules:
            rules.append(Rule(id=c.id, title=c.title, kind=c.kind, check=c.check, params=json.loads(c.params_json or "{}"),
                              rubric=c.rubric, severity=c.severity, source_sentence=c.source_sentence,
                              examples=[RuleExample(text=c.pass_example, label="pass"), RuleExample(text=c.fail_example, label="fail")]))
    except Exception as e:
        raise HTTPException(422, f"compile failed, nothing saved: {e}")
    nxt = (s.scalar(select(func.max(db.RulebookVersion.version))) or 0) + 1
    rv = db.RulebookVersion(version=nxt, status="DRAFT", created_by=actor, source_text=source_text, notes="compiled")
    s.add(rv); s.flush(); add_rules(s, rv, rules)
    for i, c in enumerate(claims):
        if not s.scalar(select(db.Claim).where(db.Claim.text == c)):
            s.add(db.Claim(claim_key=f"C{100 + i}", text=c))
    audit(s, actor, "rulebook.compiled", "rulebook", nxt, rules=len(rules)); s.commit()
    return rv


def copy_version(s: Session, src: db.RulebookVersion, actor: str) -> db.RulebookVersion:
    nxt = (s.scalar(select(func.max(db.RulebookVersion.version))) or 0) + 1
    rv = db.RulebookVersion(version=nxt, status="DRAFT", created_by=actor, source_text=src.source_text, notes=f"copy of v{src.version}")
    s.add(rv); s.flush(); add_rules(s, rv, version_rules(s, src)); return rv


def patch_rule(s: Session, version: int, key: str, changes: dict, actor: str) -> db.RulebookVersion:
    rv = get_version(s, version)
    if rv.status != "DRAFT":  # copy-on-write
        rv = copy_version(s, rv, actor)
    row = s.scalar(select(db.RuleRow).where(db.RuleRow.rulebook_version_id == rv.id, db.RuleRow.rule_key == key))
    if not row:
        raise HTTPException(404, "rule not found")
    allowed = {"title", "params", "rubric", "severity", "examples", "kind", "check"}
    cand = {**{c: getattr(row, c) for c in allowed}, **{k: v for k, v in changes.items() if k in allowed}}
    try:
        Rule(id=key, **cand)  # validate
    except Exception as e:
        raise HTTPException(422, str(e))
    for k, v in cand.items():
        setattr(row, k, v)
    audit(s, actor, "rule.edited", "rulebook", rv.version, rule=key, fields=sorted(changes)); s.commit()
    return rv


# ------------------------------------------------------------------ evals
def golden_list(s: Session) -> list[dict]:
    return [{"id": g.id, "payload": g.payload, "expected": g.expected, "expected_verdict": g.expected_verdict}
            for g in s.scalars(select(db.GoldenAd).where(db.GoldenAd.active))]


def golden_images(ctx, golden):
    out = {}
    for g in golden:
        n = g["payload"].get("image")
        if n:
            out[n] = read_seed_image(ctx.settings, n) or ctx.image_from_db(n)
    return out


def run_eval(ctx, s: Session, version: int, actor="system", baseline=False, replay=False) -> tuple[db.EvalRun, list[dict]]:
    rv = get_version(s, version); rules = version_rules(s, rv); claims = catalog(s); golden = golden_list(s)
    router = ctx.router
    if replay:  # serve recorded provider responses; anything not recorded fails closed
        from app.llm.provider import CassetteProvider
        from app.llm.router import LLMRouter
        router = LLMRouter(CassetteProvider(None, ctx.settings.cassette_path, "replay"), ctx.settings)
    items = run_golden(golden, rules, claims, golden_images(ctx, golden), router, ctx.settings)
    metrics, per_rule = compute_metrics(items, golden, rules)
    metrics.update(rules_hash=rules_hash(rules), baseline=baseline_from_labels(golden), provider=ctx.settings.llm_provider, replayed=replay)
    run = db.EvalRun(rulebook_version_id=rv.id, prompt_version=prompt_version(), is_baseline=baseline,
                     models={"fast": ctx.settings.model_fast, "strong": ctx.settings.model_strong}, metrics=metrics, per_rule=per_rule)
    s.add(run); s.flush()
    gold = {g["id"]: g for g in golden}
    for it in items:
        s.add(db.EvalItem(eval_run_id=run.id, golden_ad_id=it["id"], predicted={"results": it["results"], "errors": it["errors"]},
                          verdict=it["verdict"], agree=it["verdict"] == gold[it["id"]]["expected_verdict"],
                          cost_usd=it["cost_usd"], latency_ms=it["latency_ms"]))
    audit(s, actor, "eval.run", "eval", run.id, version=version, agreement=metrics["verdict_agreement"]); s.commit()
    return run, items


def test_change(ctx, s: Session, version: int, actor: str) -> dict:
    rv = get_version(s, version); act = active_version(s)
    new_run, new_items = run_eval(ctx, s, version, actor)
    old_run, old_items = (new_run, new_items) if act.id == rv.id else run_eval(ctx, s, act.version, actor)
    return {"draft_run": new_run.id, "active_run": old_run.id, "flips": diff_runs(old_items, new_items),
            "metrics": {k: v for k, v in new_run.metrics.items() if k != "disagreements"},
            "active_metrics": {k: v for k, v in old_run.metrics.items() if k != "disagreements"}}


def publish(ctx, s: Session, version: int, actor: str) -> dict:
    rv = get_version(s, version)
    if rv.status != "DRAFT":
        raise HTTPException(409, "only drafts can be published")
    rules = version_rules(s, rv)
    missing = [r.id for r in rules if not ({"pass", "fail"} <= {e.label for e in r.examples})]
    if missing:
        raise HTTPException(422, f"rules need >=1 pass and >=1 fail example: {missing}")
    h = rules_hash(rules)
    runs = s.scalars(select(db.EvalRun).where(db.EvalRun.rulebook_version_id == rv.id)).all()
    if not any(r.metrics.get("rules_hash") == h for r in runs):
        raise HTTPException(422, "run the golden-set test on the current draft before publishing")
    for old in s.scalars(select(db.RulebookVersion).where(db.RulebookVersion.status == "ACTIVE")):
        old.status = "ARCHIVED"
    rv.status, rv.published_at = "ACTIVE", db.now()
    audit(s, actor, "rulebook.published", "rulebook", version); s.commit()
    return {"version": version, "status": "ACTIVE"}


def rollback(s: Session, version: int, actor: str) -> dict:
    rv = get_version(s, version)
    if rv.status != "ARCHIVED":
        raise HTTPException(409, "only archived versions can be re-activated")
    for old in s.scalars(select(db.RulebookVersion).where(db.RulebookVersion.status == "ACTIVE")):
        old.status = "ARCHIVED"
    rv.status = "ACTIVE"
    audit(s, actor, "rulebook.rollback", "rulebook", version); s.commit()
    return {"version": version, "status": "ACTIVE"}


# ------------------------------------------------------------------ reviews
def saved_results(v: dict) -> tuple[list[dict], str | None]:
    """History and verdict to persist. If the pipeline stopped early (fail closed), keep the checks that did finish,
    so the person who picks it up sees them. A hard rule that failed in code is a FAIL whatever happened later."""
    hist, verdict = list(v.get("history", [])), v.get("verdict")
    if v.get("failed"):
        partial = v.get("det_results", []) + v.get("text_results", []) + v.get("vision_results", [])
        attempt = v.get("attempt", 0)
        if partial and not any(h["attempt"] == attempt for h in hist):
            hist.append({"attempt": attempt, "results": partial})
        if verdict is None and any(r["verdict"] == "fail" for r in v.get("det_results", [])):
            verdict = "FAIL"
    return hist, verdict


def sync_review(s: Session, rev: db.Review, graph, cfg: dict, elapsed_ms: int | None = None):
    st = graph.get_state(cfg); v = st.values
    nxt = st.next[0] if st.next else None
    status = {"human_approval": "AWAITING_APPROVAL", "escalate_to_human": "NEEDS_HUMAN"}.get(nxt) or v.get("status", "NEEDS_HUMAN")
    if status == "RUNNING":
        status = "NEEDS_HUMAN"
    history, verdict = saved_results(v)
    rev.status, rev.verdict, rev.attempts = status, verdict, v.get("attempt", 0)
    rev.first_pass = rev.attempts == 0 and verdict == "PASS"
    rev.escalated = status == "NEEDS_HUMAN" or bool(v.get("failed"))
    rev.cost_usd = v.get("cost_usd", 0.0)
    if elapsed_ms is not None:
        rev.latency_ms = elapsed_ms
    models = {r["model"] for h in v.get("history", []) for r in h["results"] if r.get("model")}
    rev.models = {"used": sorted(models)}
    rev.detail = {"trace": v.get("trace", []), "errors": v.get("errors", []), "final_ad": v.get("ad"), "claim_map": v.get("claim_map", []),
                  "decision": v.get("decision")}
    if status in ("APPROVED", "REJECTED"):
        rev.completed_at = db.now()
    s.query(db.RuleResultRow).filter_by(review_id=rev.id).delete(); s.query(db.RewriteRow).filter_by(review_id=rev.id).delete()
    for h in history:
        for r in h["results"]:
            s.add(db.RuleResultRow(review_id=rev.id, attempt=h["attempt"], rule_key=r["rule_id"], verdict=r["verdict"],
                                   confidence=r["confidence"], evidence=r["evidence"], reason=r["reason"], source=r["source"], model=r["model"]))
    for w in v.get("rewrites", []):
        s.add(db.RewriteRow(review_id=rev.id, attempt=w["attempt"], before=w["before"], after=w["after"], change_note=w["change_note"]))
    audit(s, "system", "review.state", "review", rev.id, status=status, verdict=rev.verdict, version=rev.rulebook_version_id)
    s.commit()


def start_review(s: Session, headline, primary_text, cta, has_promo, image: bytes | None, actor: str):
    """Store the ad and an empty review; return what run_review needs."""
    rv = active_version(s)
    ad = db.Ad(headline=headline, primary_text=primary_text, cta=cta, has_promo=has_promo, image=image, submitted_by=actor,
               content_hash=hashlib.sha256((headline + primary_text + cta + str(has_promo)).encode() + (image or b"")).hexdigest())
    s.add(ad); s.flush(); ad.image_ref = f"db:{ad.id}" if image else None
    rev = db.Review(ad_id=ad.id, rulebook_version_id=rv.id, prompt_version=prompt_version(), trace_id=db.uid())
    s.add(rev); s.flush(); s.commit()
    state = new_state(rev.id, {"headline": headline, "primary_text": primary_text, "cta": cta, "has_promo": has_promo,
                               "image_ref": ad.image_ref}, rv.version)
    return rev, state


def run_review(ctx, s: Session, rev: db.Review, state: dict):
    """Run the review graph, yielding one event per finished step so callers can show live progress.
    The stored review is identical whether or not the events are consumed."""
    cfg = {"configurable": {"thread_id": rev.id}}
    t0 = time.time()
    try:
        for upd in ctx.graph.stream(state, cfg, stream_mode="updates"):
            for node, out in (upd or {}).items():
                if node.startswith("__"):
                    continue
                out = out or {}
                ev = {"step": node, "attempt": out.get("attempt"), "error": bool(out.get("failed")),
                      "ms": int((time.time() - t0) * 1000)}
                res = out.get({"deterministic_checks": "det_results", "text_judge_fast": "text_results",
                               "text_judge_strong": "text_results", "vision_judge": "vision_results"}.get(node, ""))
                if res is not None:  # what this step found, for the live view
                    real = [r for r in res if r.get("reason") != "no image supplied"]
                    ev["checked"] = len(real)
                    ev["issues"] = sum(1 for r in real if r.get("verdict") == "fail")
                    ev["unsure"] = sum(1 for r in real if r.get("verdict") == "unsure")
                yield ev
        sync_review(s, rev, ctx.graph, cfg, int((time.time() - t0) * 1000))
    except Exception as e:  # fail closed
        rev.status, rev.escalated, rev.detail = "NEEDS_HUMAN", True, {"errors": [f"graph: {e}"]}
        audit(s, "system", "review.error", "review", rev.id, error=str(e)); s.commit()


def create_review(ctx, s: Session, headline, primary_text, cta, has_promo, image: bytes | None, actor: str) -> db.Review:
    rev, state = start_review(s, headline, primary_text, cta, has_promo, image, actor)
    for _ in run_review(ctx, s, rev, state):
        pass
    return rev


def decide(ctx, s: Session, rev_id: str, action: str, rule_key, reason, actor: str, key: str) -> dict:
    rev = s.get(db.Review, rev_id)
    if not rev:
        raise HTTPException(404, "review not found")
    if rev.status not in ("AWAITING_APPROVAL", "NEEDS_HUMAN"):
        raise HTTPException(409, f"review is {rev.status}")
    if action not in ("APPROVE", "REJECT", "OVERRIDE"):
        raise HTTPException(422, "bad action")
    if action == "OVERRIDE" and not (rule_key and reason):
        raise HTTPException(422, "override needs rule_key and reason")
    if action == "APPROVE":
        hard_fail = s.scalar(select(func.count()).select_from(db.RuleResultRow).join(db.RuleRow, db.RuleRow.rule_key == db.RuleResultRow.rule_key)
                             .where(db.RuleResultRow.review_id == rev.id, db.RuleResultRow.verdict == "fail",
                                    db.RuleRow.rulebook_version_id == rev.rulebook_version_id, db.RuleRow.kind == "hard",
                                    db.RuleResultRow.attempt == rev.attempts))
        if rev.verdict != "PASS" or hard_fail:
            raise HTTPException(409, "cannot approve: ad has not passed all rules in code (reject, or fix and resubmit)")
    s.add(db.Approval(review_id=rev.id, action=action, rule_key=rule_key, reason=reason, actor=actor, idempotency_key=key))
    if action == "OVERRIDE":
        ad = s.get(db.Ad, rev.ad_id)
        res = {r.rule_key: r.verdict for r in s.scalars(select(db.RuleResultRow).where(db.RuleResultRow.review_id == rev.id,
                                                                                    db.RuleResultRow.attempt == rev.attempts))}
        exp = {k: ("fail" if v == "fail" else "pass") for k, v in res.items() if v != "unsure"}
        exp[rule_key] = "pass" if res.get(rule_key) == "fail" else "fail"
        payload = {"headline": ad.headline, "primary_text": ad.primary_text, "cta": ad.cta, "has_promo": ad.has_promo}
        if ad.image:
            payload["image"] = ad.image_ref
        s.add(db.GoldenAd(id=f"ov-{rev.id}-{rule_key}", payload=payload, expected={k: v for k, v in exp.items() if v == "fail"},
                          expected_verdict="FAIL" if "fail" in exp.values() else "PASS", source="OVERRIDE", active=False, state="CANDIDATE"))
        audit(s, actor, "review.override", "review", rev.id, rule=rule_key, reason=reason); s.commit()
        return {"review_id": rev.id, "status": rev.status, "override_recorded": True}
    cfg = {"configurable": {"thread_id": rev.id}}
    ctx.graph.invoke(Command(resume={"action": action, "reason": reason, "actor": actor}), cfg)
    audit(s, actor, f"review.{action.lower()}", "review", rev.id, reason=reason)
    sync_review(s, rev, ctx.graph, cfg)
    return {"review_id": rev.id, "status": rev.status}


def review_view(s: Session, rev: db.Review) -> dict:
    ad = s.get(db.Ad, rev.ad_id)
    results = [{c: getattr(r, c) for c in ("attempt", "rule_key", "verdict", "confidence", "evidence", "reason", "source", "model")}
               for r in s.scalars(select(db.RuleResultRow).where(db.RuleResultRow.review_id == rev.id).order_by(db.RuleResultRow.id))]
    rws = [{"attempt": w.attempt, "before": w.before, "after": w.after, "change_note": w.change_note}
           for w in s.scalars(select(db.RewriteRow).where(db.RewriteRow.review_id == rev.id))]
    rv = s.get(db.RulebookVersion, rev.rulebook_version_id)
    return {"id": rev.id, "status": rev.status, "verdict": rev.verdict, "attempts": rev.attempts, "cost_usd": rev.cost_usd,
            "latency_ms": rev.latency_ms, "trace_id": rev.trace_id, "rulebook_version": rv.version, "prompt_version": rev.prompt_version,
            "models": rev.models, "detail": rev.detail, "created_at": rev.created_at, "has_image": bool(ad.image),
            "ad": {"headline": ad.headline, "primary_text": ad.primary_text, "cta": ad.cta, "has_promo": ad.has_promo},
            "results": results, "rewrites": rws}


def approved_ads(s: Session) -> list[dict]:
    """Approved ads, newest approval first, with the exact copy that was approved (after any accepted fix)."""
    rows = s.execute(select(db.Review, db.Approval).join(db.Approval, db.Approval.review_id == db.Review.id)
                     .where(db.Review.status == "APPROVED", db.Approval.action == "APPROVE")
                     .order_by(db.Approval.created_at.desc())).all()
    out = []
    for rev, ap in rows:
        ad = s.get(db.Ad, rev.ad_id)
        final = (rev.detail or {}).get("final_ad") or {}
        out.append({"id": rev.id, "approved_at": ap.created_at, "approved_by": ap.actor, "attempts": rev.attempts,
                    "rulebook_version": s.get(db.RulebookVersion, rev.rulebook_version_id).version, "has_image": bool(ad.image),
                    "headline": final.get("headline", ad.headline), "primary_text": final.get("primary_text", ad.primary_text),
                    "cta": final.get("cta", ad.cta), "has_promo": ad.has_promo})
    return out


# ------------------------------------------------------------------ metrics
def dashboard(s: Session) -> dict:
    revs = s.scalars(select(db.Review).where(db.Review.status != "RUNNING")).all()
    golden = golden_list(s); base = baseline_from_labels(golden)
    n = len(revs); approved = [r for r in revs if r.status == "APPROVED"]
    overrides = s.scalar(select(func.count()).select_from(db.Approval).where(db.Approval.action == "OVERRIDE")) or 0
    lat = sorted(r.latency_ms for r in revs)
    p = lambda q: lat[min(len(lat) - 1, int(q * len(lat)))] if lat else 0
    tta = [(r.completed_at - r.created_at).total_seconds() for r in approved if r.completed_at]
    first_pass = sum(r.first_pass for r in revs) / n if n else None
    rate = lambda rs: sum(r.first_pass for r in rs) / len(rs) if rs else None
    # weekly buckets (ISO week) for the 2-consecutive-weeks rule
    weeks: dict = {}
    for r in revs:
        weeks.setdefault(r.created_at.isocalendar()[:2], []).append(r)
    ovr_by_rev = Counter(a.review_id for a in s.scalars(select(db.Approval).where(db.Approval.action == "OVERRIDE")))
    last2 = [weeks[k] for k in sorted(weeks)[-2:]]
    good = len(last2) == 2 and all((rate(w) or 0) > base["first_pass_rate"] and sum(ovr_by_rev[r.id] > 0 for r in w) / len(w) < 0.15 for w in last2)
    cycles = max(0, (s.scalar(select(func.count()).select_from(db.RulebookVersion).where(db.RulebookVersion.status != "DRAFT")) or 1) - 1)
    state = "INSUFFICIENT_DATA" if len(weeks) < 2 else "EXPAND" if good else ("STOP" if cycles >= 2 else "IMPROVE")
    return {"n_reviews": n, "first_pass_rate": first_pass, "baseline": base,
            "avg_revision_rounds": (sum(r.attempts for r in approved) / len(approved)) if approved else None,
            "time_to_approval_s": (sum(tta) / len(tta)) if tta else None,
            "override_rate": overrides / n if n else None, "cost_per_ad_usd": sum(r.cost_usd for r in revs) / n if n else None,
            "latency_p50_ms": p(.5), "latency_p95_ms": p(.95), "escalation_rate": sum(r.escalated for r in revs) / n if n else None,
            "decision_rule": {"state": state, "improvement_cycles": cycles,
                              "text": "Expand if first-pass rate beats baseline and override rate < 15% for 2 consecutive weeks; "
                                      "improve rules/prompts and re-test if not; stop if no gain after 2 improvement cycles."}}


def weekly_report(ctx, s: Session) -> db.WeeklyReport:
    since = db.now() - timedelta(days=7)
    ids = [r.id for r in s.scalars(select(db.Review).where(db.Review.created_at >= since))]
    fails = Counter(r.rule_key for r in s.scalars(select(db.RuleResultRow).where(db.RuleResultRow.review_id.in_(ids), db.RuleResultRow.verdict == "fail"))) if ids else Counter()
    ovr = [{"rule": a.rule_key, "reason": a.reason} for a in s.scalars(select(db.Approval).where(db.Approval.action == "OVERRIDE", db.Approval.created_at >= since))]
    stats = {"total": len(ids), "top_failing": fails.most_common(5), "overrides": len(ovr), "override_detail": ovr[:10]}
    _, system = load("weekly")
    out = ctx.router.call(task="weekly", tier="fast", schema=WeeklyOut, system=system, user=json.dumps(stats), payload=stats).parsed
    rep = db.WeeklyReport(summary=out.summary, stats=stats); s.add(rep); s.commit()
    return rep
