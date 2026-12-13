"""Golden-set evaluation: run the pipeline (no rewrites, no humans) and compute metrics vs human labels."""
import math, time
from concurrent.futures import ThreadPoolExecutor
from app.core.config import Settings
from app.graph.build import build_graph, new_state
from app.graph.deps import StaticDeps
from app.llm.router import LLMRouter
from app.schemas import Rule


def run_golden(golden: list[dict], rules: list[Rule], claims: list[dict], images: dict[str, bytes],
               router: LLMRouter, s: Settings) -> list[dict]:
    g = build_graph(StaticDeps(rules, claims, images), router, s, mode="eval")

    def one(item):
        p = item["payload"]; t0 = time.time()
        ad = {"headline": p["headline"], "primary_text": p["primary_text"], "cta": p["cta"],
              "has_promo": p.get("has_promo", False), "image_ref": p.get("image")}
        st = g.invoke(new_state(f"eval-{item['id']}", ad, 0))
        results = st["history"][-1]["results"] if st["history"] else []
        return {"id": item["id"], "verdict": st["verdict"] or "UNSURE", "results": results, "errors": st["errors"],
                "cost_usd": st["cost_usd"], "latency_ms": int((time.time() - t0) * 1000),
                "strong_calls": st.get("strong_calls", 0), "has_image": bool(p.get("image"))}
    with ThreadPoolExecutor(s.eval_concurrency) as ex:
        return list(ex.map(one, golden))


def _expected_for(rule: Rule, item: dict, gold: dict) -> str | None:
    if rule.kind == "visual" and not item["has_image"] and not rule.params.get("requires_image", True):
        return None  # not applicable
    return gold["expected"].get(rule.id, "pass")


def kappa(a: list[str], b: list[str]) -> float:
    n = len(a)
    if not n:
        return 0.0
    po = sum(x == y for x, y in zip(a, b)) / n
    cats = set(a) | set(b)
    pe = sum((a.count(c) / n) * (b.count(c) / n) for c in cats)
    return 1.0 if pe == 1 else (po - pe) / (1 - pe)


def pct(xs, q):
    xs = sorted(xs)
    return xs[min(len(xs) - 1, int(math.ceil(q * len(xs)) - 1))] if xs else 0


def compute_metrics(items: list[dict], golden: list[dict], rules: list[Rule]) -> tuple[dict, dict]:
    gold = {g["id"]: g for g in golden}
    per = {r.id: dict(tp=0, fp=0, fn=0, tn=0, unsure=0, n=0, kind=r.kind) for r in rules if r.severity == "block" or True}
    hard_false_passes, disagreements = 0, []
    for it in items:
        g = gold[it["id"]]
        pred = {r["rule_id"]: r for r in it["results"]}
        for rule in rules:
            exp = _expected_for(rule, it, g); r = pred.get(rule.id)
            if exp is None or r is None:
                continue
            c = per[rule.id]; c["n"] += 1; v = r["verdict"]
            if v == "unsure":
                c["unsure"] += 1
                c["fn" if exp == "fail" else "tn"] += 0
            elif exp == "fail" and v == "fail": c["tp"] += 1
            elif exp == "pass" and v == "fail": c["fp"] += 1
            elif exp == "fail" and v == "pass":
                c["fn"] += 1
                if rule.kind == "hard": hard_false_passes += 1
            else: c["tn"] += 1
            if v != exp:
                disagreements.append({"ad_id": it["id"], "rule_id": rule.id, "expected": exp, "predicted": v,
                                      "evidence": r["evidence"], "reason": r["reason"]})
    per_rule = {}
    for rid, c in per.items():
        tp, fp, fn = c["tp"], c["fp"], c["fn"]
        # unsure on an expected-fail counts against recall (not caught); unsure never counts as a pass
        exp_fail = tp + fn + sum(1 for d in disagreements if d["rule_id"] == rid and d["expected"] == "fail" and d["predicted"] == "unsure")
        agree = sum(1 for _ in range(0))
        per_rule[rid] = {**c, "precision": tp / (tp + fp) if tp + fp else None,
                         "recall": tp / exp_fail if exp_fail else None,
                         "agreement": (c["n"] - sum(1 for d in disagreements if d["rule_id"] == rid)) / c["n"] if c["n"] else None}
    exp_v = [gold[i["id"]]["expected_verdict"] for i in items]; pred_v = [i["verdict"] for i in items]
    lat = [i["latency_ms"] for i in items]
    ad_false_pass = sum(1 for e, p in zip(exp_v, pred_v) if e == "FAIL" and p == "PASS")
    metrics = {"n_ads": len(items), "verdict_agreement": sum(e == p for e, p in zip(exp_v, pred_v)) / max(1, len(items)),
               "kappa": kappa(exp_v, pred_v), "hard_false_passes": hard_false_passes, "ad_false_passes": ad_false_pass,
               "cost_per_ad_usd": sum(i["cost_usd"] for i in items) / max(1, len(items)),
               "latency_p50_ms": pct(lat, .5), "latency_p95_ms": pct(lat, .95),
               "escalation_rate_strong": sum(1 for i in items if i["strong_calls"]) / max(1, len(items)),
               "errors": sum(1 for i in items if i["errors"]), "disagreements": disagreements}
    return metrics, per_rule


def baseline_from_labels(golden: list[dict]) -> dict:
    n = max(1, len(golden)); passing = sum(1 for g in golden if g["expected_verdict"] == "PASS")
    # assumption: every failing ad needs >= 1 human-requested revision round before approval
    return {"first_pass_rate": passing / n, "avg_revision_rounds": (n - passing) / n}


def diff_runs(old: list[dict], new: list[dict]) -> list[dict]:
    o = {i["id"]: i for i in old}; flips = []
    for n in new:
        a = o.get(n["id"])
        if not a:
            continue
        ar = {r["rule_id"]: r["verdict"] for r in a["results"]}; nr = {r["rule_id"]: r["verdict"] for r in n["results"]}
        changed = [{"rule_id": k, "from": ar.get(k), "to": nr.get(k)} for k in nr if ar.get(k) != nr[k]]
        if a["verdict"] != n["verdict"] or changed:
            flips.append({"ad_id": n["id"], "from": a["verdict"], "to": n["verdict"], "rules": changed})
    return flips
