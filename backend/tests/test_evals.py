import json
from app.core.config import ROOT, Settings
from app.evals.runner import compute_metrics, diff_runs, kappa, run_golden
from app.graph.deps import read_seed_image
from app.llm.provider import MockProvider
from app.llm.router import LLMRouter

S = Settings(database_url="sqlite://")


def golden():
    out = []
    for l in (ROOT / "seed/golden_set.jsonl").read_text().splitlines():
        d = json.loads(l); out.append({"id": d["id"], "payload": {k: d[k] for k in ("headline", "primary_text", "cta", "has_promo") } | ({"image": d["image"]} if d.get("image") else {}),
                                       "expected": d["expected"], "expected_verdict": d["expected_verdict"]})
    return out


def run(rules, claims):
    g = golden(); imgs = {x["payload"]["image"]: read_seed_image(S, x["payload"]["image"]) for x in g if x["payload"].get("image")}
    items = run_golden(g, rules, claims, imgs, LLMRouter(MockProvider(S), S), S)
    return g, items


def test_golden_set_shape():
    g = golden(); assert len(g) == 50 and sum(1 for x in g if x["payload"].get("image")) == 15
    covered = {k for x in g for k in x["expected"]}
    assert covered >= {f"H{i}" for i in range(1, 9)} | {"S1", "S2", "S3", "S4", "V1", "V2", "V3"}

def test_eval_gate_with_mock_provider(rules, claims):
    g, items = run(rules, claims)
    m, per = compute_metrics(items, g, rules)
    print({k: v for k, v in m.items() if k != "disagreements"}); print(m["disagreements"])
    assert m["hard_false_passes"] == 0 and m["ad_false_passes"] == 0
    assert m["verdict_agreement"] >= 0.85 and m["errors"] == 0

def test_kappa_and_diff():
    assert kappa(["a", "b"], ["a", "b"]) == 1.0
    old = [{"id": "x", "verdict": "PASS", "results": [{"rule_id": "H7", "verdict": "pass"}]}]
    new = [{"id": "x", "verdict": "FAIL", "results": [{"rule_id": "H7", "verdict": "fail"}]}]
    assert diff_runs(old, new)[0]["rules"][0]["to"] == "fail"
