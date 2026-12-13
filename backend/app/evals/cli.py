"""`make eval`: run golden set, print per-rule table, enforce the CI gate against the stored baseline."""
import argparse, json, sys
from pathlib import Path
from app.core.config import Settings, get_settings
from app.main import Ctx
from app import services as svc

BASELINE = Path(get_settings().seed_dir) / f"eval_baseline.{get_settings().llm_provider}.json"


def gate(m: dict, per: dict, base: dict | None) -> list[str]:
    errs = []
    if m["hard_false_passes"] > 0: errs.append(f"hard-rule false passes = {m['hard_false_passes']} (must be 0)")
    if m["verdict_agreement"] < 0.85: errs.append(f"overall agreement {m['verdict_agreement']:.0%} < 85%")
    for rid, b in (base or {}).get("per_rule", {}).items():
        r, br = per.get(rid, {}).get("recall"), b.get("recall")
        if r is not None and br is not None and br - r > 0.10:
            errs.append(f"{rid} recall dropped {br:.0%} -> {r:.0%}")
    return errs


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--update-baseline", action="store_true"); a = ap.parse_args()
    s = get_settings().model_copy(update={"database_url": "sqlite://"})
    ctx = Ctx(s)
    with ctx.Session() as db_s:
        run, items = svc.run_eval(ctx, db_s, svc.active_version(db_s).version, "cli", baseline=a.update_baseline)
        m, per = run.metrics, run.per_rule
    for it in items:
        if it['errors']: print('  FAILED-CLOSED', it['id'], it['errors'][0][:160])
    f = lambda x: "  -  " if x is None else f"{x:5.0%}"
    print(f"provider={s.llm_provider} fast={s.model_fast} strong={s.model_strong}\n")
    print(f"{'rule':5}{'kind':8}{'n':>4}{'prec':>7}{'recall':>8}{'agree':>7}{'unsure':>7}")
    for rid, c in per.items():
        print(f"{rid:5}{c['kind']:8}{c['n']:>4}{f(c['precision']):>7}{f(c['recall']):>8}{f(c['agreement']):>7}{c['unsure']:>7}")
    print(f"\nverdict agreement {m['verdict_agreement']:.0%} | kappa {m['kappa']:.2f} | hard false passes {m['hard_false_passes']} | "
          f"cost/ad ${m['cost_per_ad_usd']:.4f} | p50 {m['latency_p50_ms']}ms p95 {m['latency_p95_ms']}ms | strong-model rate {m['escalation_rate_strong']:.0%} | ads that failed closed {m['errors']}")
    for d in m["disagreements"]:
        print(f"  miss {d['ad_id']} {d['rule_id']}: expected {d['expected']}, got {d['predicted']} ({d['reason']})")
    base = json.loads(BASELINE.read_text()) if BASELINE.exists() else None
    if a.update_baseline:
        BASELINE.write_text(json.dumps({"metrics": {k: v for k, v in m.items() if k != "disagreements"}, "per_rule": per}, indent=1)); print("baseline updated")
    errs = gate(m, per, base)
    if errs:
        print("\nEVAL GATE FAILED:\n - " + "\n - ".join(errs)); sys.exit(1)
    print("\nEVAL GATE PASSED")


if __name__ == "__main__":
    main()
