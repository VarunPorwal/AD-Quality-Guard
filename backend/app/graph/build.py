"""LangGraph review pipeline. Model proposes, code decides, person approves. Fail closed."""
import time
from typing import Literal, TypedDict
from langgraph.graph import END, START, StateGraph
from langgraph.types import interrupt
from rapidfuzz import fuzz
import re

from app.checks.deterministic import run_checks
from app.core.config import Settings
from app.llm.provider import SafetyBlock
from app.llm.router import LLMRouter
from app.prompts import load
from app.schemas import (AdInput, RewriteOut, Rule, RuleResult, TextJudgeOut, VisionJudgeOut)


class ReviewState(TypedDict, total=False):
    review_id: str
    ad: dict
    rulebook_version: int
    rules: list[dict]
    claims: list[dict]
    attempt: int
    det_results: list[dict]
    text_results: list[dict]
    vision_results: list[dict]
    history: list[dict]          # [{attempt, results}]
    verdict: str | None
    rewrites: list[dict]
    status: str
    decision: dict | None
    cost_usd: float
    strong_calls: int
    errors: list[str]
    failed: bool
    trace: list[str]
    started_at: float
    claim_map: list[dict]


# ---------------------------------------------------------------- pure helpers (unit-tested)
def verify_evidence(r: RuleResult, ad_text: str) -> RuleResult:
    """A text 'fail' must quote an exact substring of the ad, else it is downgraded to unsure."""
    if r.verdict == "fail" and (not r.evidence or r.evidence not in ad_text):
        return r.model_copy(update={"verdict": "unsure", "confidence": min(r.confidence, 0.5),
                                    "reason": f"unverifiable evidence ({r.reason})", "evidence": None})
    return r


def _norm_claim(s: str) -> str:
    s = s.lower().replace("-", " ").replace("®", "")
    return re.sub(r"[^a-z0-9./+ ]", "", s.replace(",", "")).strip()


def _nums(s: str) -> set[str]:
    return set(re.findall(r"\d+(?:\.\d+)?", s.replace(",", "")))


def map_claim(normalized: str, verbatim: str, catalog: list[dict]) -> str | None:
    """Fuzzy-map a claim to a catalog id. Numbers must match exactly ('200-night' != '100-night')."""
    for cand in (normalized, verbatim):
        n = _norm_claim(cand)
        for c in catalog:
            cn = _norm_claim(c["text"])
            if _nums(n) == _nums(cn) and fuzz.token_set_ratio(n, cn) >= 90 and fuzz.ratio(n, cn) >= 60:
                return c["claim_key"]
    return None


def aggregate_verdict(results: list[RuleResult], rules: dict[str, Rule], conf_fail: float = 0.7) -> str:
    unsure = False
    for r in results:
        rule = rules.get(r.rule_id)
        if not rule or rule.severity == "warn":
            continue
        if r.verdict == "fail":
            if rule.kind in ("hard", "visual"):
                return "FAIL"
            if r.confidence >= conf_fail:
                return "FAIL"
            unsure = True  # low-confidence soft fail is not trusted
        elif r.verdict == "unsure":
            unsure = True
    return "UNSURE" if unsure else "PASS"


def keep_untouched_fields(before: dict, after: dict, fails: list[dict]) -> dict:
    """A suggested fix may only change fields that contain a failure. When every failure quotes
    where it is, fields with no quoted problem are restored exactly as the author wrote them."""
    fields = ("headline", "primary_text", "cta")
    ev = [(f.get("evidence") or "").strip().lower() for f in fails]
    if not ev or any(not e for e in ev):  # a problem without a location may involve the whole ad
        return after
    out = dict(after)
    for k in fields:
        if not any(e in (before.get(k) or "").lower() for e in ev):
            out[k] = before.get(k)
    return out


def route_after_aggregate(s: dict, max_rewrites: int) -> str:
    if s.get("failed"):
        return "escalate_to_human"
    v = s["verdict"]
    if v == "PASS":
        return "human_approval"
    if v == "UNSURE":
        return "escalate_to_human"
    rules = {r["id"]: r for r in s["rules"]}
    fails = [r for r in s["det_results"] + s["text_results"] + s["vision_results"] if r["verdict"] == "fail"]
    if any(rules[r["rule_id"]]["kind"] == "visual" for r in fails):
        return "escalate_to_human"  # copy rewrite can't fix an image
    if s["attempt"] >= max_rewrites:
        return "escalate_to_human"
    return "rewrite"


# ---------------------------------------------------------------- graph
def build_graph(deps, router: LLMRouter, s: Settings, *, mode: Literal["live", "eval"] = "live", checkpointer=None):
    max_rw = s.max_rewrites if mode == "live" else 0

    def guarded(name):
        def deco(fn):
            def wrapper(st: ReviewState):
                if st.get("failed"):
                    return {}
                try:
                    if st.get("cost_usd", 0) > s.max_cost_per_review_usd:
                        raise RuntimeError("budget exceeded")
                    if time.time() - st["started_at"] > s.review_timeout_s:
                        raise TimeoutError("review timeout")
                    out = fn(st) or {}
                    out["trace"] = st.get("trace", []) + [name]
                    return out
                except Exception as e:  # fail closed
                    return {"failed": True, "errors": st.get("errors", []) + [f"{name}: {type(e).__name__}: {e}"],
                            "trace": st.get("trace", []) + [f"{name}:ERROR"]}
            return wrapper
        return deco

    def rules_of(st):
        return [Rule(**r) for r in st["rules"]]

    @guarded("load_context")
    def load_context(st):
        rules, claims = deps.load_rulebook(st["rulebook_version"])
        return {"rules": [r.model_dump() for r in rules], "claims": claims, "attempt": 0, "rewrites": [], "history": [],
                "cost_usd": 0.0, "strong_calls": 0, "errors": [], "failed": False, "trace": [],
                "started_at": st.get("started_at", time.time()), "status": "RUNNING"}

    @guarded("deterministic_checks")
    def deterministic_checks(st):
        res = run_checks(AdInput(**st["ad"]), rules_of(st))
        return {"det_results": [r.model_dump() for r in res], "text_results": [], "vision_results": []}

    def _rules_block(rs):
        return "\n".join(f"- {r.id} ({r.title}): {r.rubric}" for r in rs)

    @guarded("text_judge_fast")
    def text_judge_fast(st):
        ad = AdInput(**st["ad"]); rules = rules_of(st)
        soft = [r for r in rules if r.check == "llm_rubric"]
        has_claims = any(r.check == "claims_allowlist" for r in rules)
        if not soft and not has_claims:
            return {}
        _, tmpl = load("text_judge")
        system = tmpl.format(rules=_rules_block(soft) or "(none)", claims="\n".join(f"{c['claim_key']}: {c['text']}" for c in st["claims"]))
        user = f"<ad>\nHeadline: {ad.headline}\nPrimary text: {ad.primary_text}\nCTA: {ad.cta}\n</ad>"
        cr = router.call(task="text", tier="fast", schema=TextJudgeOut, system=system, user=user,
                         payload={"ad": st["ad"], "rule_ids": [r.id for r in soft], "extract_claims": has_claims})
        out: TextJudgeOut = cr.parsed
        by = {j.rule_id: j for j in out.rules}
        results = []
        for r in soft:
            j = by.get(r.id)
            rr = RuleResult(rule_id=r.id, verdict=j.verdict if j else "unsure", confidence=j.confidence if j else 0.0,
                            evidence=j.evidence if j else None, reason=j.reason if j else "judge omitted rule",
                            model=cr.model, source="fast")
            results.append(verify_evidence(rr, ad.text()))
        claim_map = []
        if has_claims:
            claim_rule = next(r for r in rules if r.check == "claims_allowlist")
            unmapped = []
            for c in out.claims:
                key = map_claim(c.normalized, c.verbatim, st["claims"])
                claim_map.append({"verbatim": c.verbatim, "claim_key": key})
                if key is None:
                    unmapped.append(c.verbatim)
            if unmapped:
                ev = next((u for u in unmapped if u in ad.text()), None)
                rr = RuleResult(rule_id=claim_rule.id, verdict="fail" if ev else "unsure", confidence=1.0 if ev else 0.5,
                                evidence=ev, reason=f"unapproved claim: {unmapped[0]!r}", model=cr.model, source="code")
            else:
                rr = RuleResult(rule_id=claim_rule.id, verdict="pass", reason="all claims map to the approved catalog",
                                model=cr.model, source="code")
            results.append(rr)
        return {"text_results": [r.model_dump() for r in results], "claim_map": claim_map,
                "cost_usd": st.get("cost_usd", 0) + cr.cost_usd}

    def needs_strong(st):
        return any(r["source"] == "fast" and (r["verdict"] == "unsure" or r["confidence"] < s.conf_threshold_strong)
                   for r in st["text_results"])

    @guarded("text_judge_strong")
    def text_judge_strong(st):
        ad = AdInput(**st["ad"]); by_rule = {r.id: r for r in rules_of(st)}
        redo = [r["rule_id"] for r in st["text_results"]
                if r["source"] == "fast" and (r["verdict"] == "unsure" or r["confidence"] < s.conf_threshold_strong)]
        _, tmpl = load("text_judge")
        system = tmpl.format(rules=_rules_block([by_rule[i] for i in redo]), claims="(not needed)")
        user = f"<ad>\nHeadline: {ad.headline}\nPrimary text: {ad.primary_text}\nCTA: {ad.cta}\n</ad>"
        cr = router.call(task="text", tier="strong", schema=TextJudgeOut, system=system, user=user,
                         payload={"ad": st["ad"], "rule_ids": redo, "extract_claims": False})
        new = {j.rule_id: j for j in cr.parsed.rules}
        results = []
        for r in st["text_results"]:
            j = new.get(r["rule_id"])
            if r["rule_id"] in redo and j:
                rr = RuleResult(rule_id=j.rule_id, verdict=j.verdict, confidence=j.confidence, evidence=j.evidence,
                                reason=j.reason, model=cr.model, source="strong")
                r = verify_evidence(rr, ad.text()).model_dump()
            results.append(r)
        return {"text_results": results, "cost_usd": st["cost_usd"] + cr.cost_usd, "strong_calls": st.get("strong_calls", 0) + 1}

    @guarded("vision_judge")
    def vision_judge(st):
        ad = AdInput(**st["ad"]); vis = [r for r in rules_of(st) if r.check == "vision_rubric"]
        if not vis:
            return {}
        img = deps.load_image(ad.image_ref) if ad.image_ref else None
        if img is None:
            res = [RuleResult(rule_id=r.id, verdict="unsure", confidence=0.0, reason="no image supplied", source="code")
                   for r in vis if r.params.get("requires_image", True)]
            return {"vision_results": [r.model_dump() for r in res]}
        _, tmpl = load("vision_judge")
        try:
            cr = router.call(task="vision", tier="strong", schema=VisionJudgeOut, system=tmpl.format(rules=_rules_block(vis)),
                             user="Evaluate the attached image.", payload={"rule_ids": [r.id for r in vis]}, image=img)
        except SafetyBlock:
            return {"vision_results": [RuleResult(rule_id=r.id, verdict="unsure", confidence=0.0,
                                                  reason="safety block", source="code").model_dump() for r in vis]}
        by = {j.rule_id: j for j in cr.parsed.rules}; res = []
        for r in vis:
            j = by.get(r.id)
            if j and j.verdict == "fail" and not j.evidence and j.reason:
                j = j.model_copy(update={"evidence": j.reason})  # vision evidence is a description; fall back to the stated reason
            if not j or (j.verdict == "fail" and not j.evidence):
                res.append(RuleResult(rule_id=r.id, verdict="unsure", confidence=0.0, reason="no usable vision verdict",
                                      model=cr.model, source="strong"))
            else:
                res.append(RuleResult(rule_id=r.id, verdict=j.verdict, confidence=j.confidence, evidence=j.evidence,
                                      reason=j.reason, model=cr.model, source="strong"))
        return {"vision_results": [r.model_dump() for r in res], "cost_usd": st["cost_usd"] + cr.cost_usd,
                "strong_calls": st.get("strong_calls", 0) + 1}

    @guarded("aggregate")
    def aggregate(st):
        all_r = [RuleResult(**r) for r in st["det_results"] + st["text_results"] + st["vision_results"]]
        verdict = aggregate_verdict(all_r, {r.id: r for r in rules_of(st)}, s.conf_threshold_fail)
        hist = st.get("history", []) + [{"attempt": st["attempt"], "ad": st["ad"], "results": [r.model_dump() for r in all_r]}]
        return {"verdict": verdict, "history": hist}

    @guarded("rewrite")
    def rewrite(st):
        fails = [r for r in st["det_results"] + st["text_results"] if r["verdict"] == "fail"]
        claims = "; ".join(c["text"] for c in st["claims"])
        _, tmpl = load("rewrite")
        system = tmpl.format(claims=claims, failures="\n".join(f"- {f['rule_id']}: {f['reason']} (evidence: {f['evidence']!r})" for f in fails))
        user = f"<ad>\n{st['ad']['headline']}\n{st['ad']['primary_text']}\n{st['ad']['cta']}\n</ad>"
        tier = "fast"  # fixes use the fast Flash model: they are short edits and every fix is re-checked by every rule
        cr = router.call(task="rewrite", tier=tier, schema=RewriteOut, system=system, user=user,
                         payload={"ad": st["ad"], "failures": fails})
        proposed = {"headline": cr.parsed.headline, "primary_text": cr.parsed.primary_text, "cta": cr.parsed.cta}
        new_ad = {**st["ad"], **keep_untouched_fields(st["ad"], proposed, fails)}
        rec = {"attempt": st["attempt"] + 1, "before": st["ad"], "after": new_ad, "change_note": cr.parsed.change_note,
               "targets": [f["rule_id"] for f in fails]}
        return {"ad": new_ad, "attempt": st["attempt"] + 1, "rewrites": st["rewrites"] + [rec],
                "cost_usd": st["cost_usd"] + cr.cost_usd, "strong_calls": st.get("strong_calls", 0) + (tier == "strong")}

    def hard_fail(st):
        return any(r["verdict"] == "fail" for r in st["det_results"])

    def human_approval(st):
        d = interrupt({"type": "approval", "review_id": st["review_id"]})
        return _apply_decision(st, d)

    def escalate_to_human(st):
        d = interrupt({"type": "escalation", "review_id": st["review_id"], "errors": st.get("errors", [])})
        return _apply_decision(st, d)

    def _apply_decision(st, d):
        action = d.get("action")
        if action == "APPROVE" and (st.get("failed") or st.get("verdict") != "PASS" or hard_fail(st)):
            return {"status": "REJECTED", "decision": d, "errors": st.get("errors", []) + ["approve refused: hard rules not passing"]}
        return {"status": "APPROVED" if action == "APPROVE" else "REJECTED", "decision": d,
                "trace": st.get("trace", []) + ["decision"]}

    def record_pass(st):
        return {"status": "EVAL_PASS"}

    def record_escalation(st):
        return {"status": "EVAL_ESCALATED"}

    g = StateGraph(ReviewState)
    for n, f in [("load_context", load_context), ("deterministic_checks", deterministic_checks),
                 ("text_judge_fast", text_judge_fast), ("text_judge_strong", text_judge_strong),
                 ("vision_judge", vision_judge), ("aggregate", aggregate), ("rewrite", rewrite)]:
        g.add_node(n, f)
    live = mode == "live"
    g.add_node("human_approval", human_approval if live else record_pass)
    g.add_node("escalate_to_human", escalate_to_human if live else record_escalation)
    g.add_node("finalize", lambda st: {"status": st["status"] if st["status"] not in ("RUNNING",) else "NEEDS_HUMAN"})

    def then(nxt):
        return lambda st: "escalate_to_human" if st.get("failed") else nxt

    g.add_edge(START, "load_context")
    g.add_conditional_edges("load_context", then("deterministic_checks"), ["deterministic_checks", "escalate_to_human"])
    g.add_conditional_edges("deterministic_checks", then("text_judge_fast"), ["text_judge_fast", "escalate_to_human"])
    g.add_conditional_edges("text_judge_fast", lambda st: "escalate_to_human" if st.get("failed") else
                            ("text_judge_strong" if needs_strong(st) else "vision_judge"),
                            ["text_judge_strong", "vision_judge", "escalate_to_human"])
    g.add_conditional_edges("text_judge_strong", then("vision_judge"), ["vision_judge", "escalate_to_human"])
    g.add_conditional_edges("vision_judge", then("aggregate"), ["aggregate", "escalate_to_human"])
    g.add_conditional_edges("aggregate", lambda st: route_after_aggregate(st, max_rw),
                            ["human_approval", "rewrite", "escalate_to_human"])
    g.add_conditional_edges("rewrite", then("deterministic_checks"), ["deterministic_checks", "escalate_to_human"])
    g.add_edge("human_approval", "finalize")
    g.add_edge("escalate_to_human", "finalize")
    g.add_edge("finalize", END)
    return g.compile(checkpointer=checkpointer)


def new_state(review_id: str, ad: dict, version: int) -> dict:
    return {"review_id": review_id, "ad": ad, "rulebook_version": version, "rules": [], "claims": [], "attempt": 0,
            "det_results": [], "text_results": [], "vision_results": [], "history": [], "verdict": None,
            "rewrites": [], "status": "RUNNING", "decision": None, "cost_usd": 0.0, "strong_calls": 0,
            "errors": [], "failed": False, "trace": [], "started_at": time.time(), "claim_map": []}
