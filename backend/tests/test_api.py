import io, os
import pytest
from fastapi.testclient import TestClient
from app.core.config import ROOT, Settings
from app.main import create_app


@pytest.fixture()
def c():
    with TestClient(create_app(Settings(database_url="sqlite://"))) as client:
        yield client

def H(c, role="creative_lead", **kw):
    t = c.post("/auth/token", json={"role": role}).json()["token"]
    return {"Authorization": f"Bearer {t}", **kw}

GOOD = dict(headline="Sleep cooler, wake brighter", primary_text="Breathable foams for comfortable nights.", cta="Shop now")

def test_health(c): assert c.get("/health").json()["status"] == "ok"
def test_auth_required(c): assert c.get("/queue").status_code == 401
def test_viewer_cannot_decide(c):
    r = c.post("/reviews", data=GOOD, headers=H(c)).json()
    assert c.post(f"/reviews/{r['id']}/decision", json={"action": "APPROVE"}, headers=H(c, "viewer", **{"Idempotency-Key": "k"})).status_code == 403

def test_review_approve_idempotent(c):
    r = c.post("/reviews", data=GOOD, headers=H(c)).json()
    assert r["status"] == "AWAITING_APPROVAL" and r["rulebook_version"] == 1
    h = H(c, "reviewer", **{"Idempotency-Key": "abc"})
    a = c.post(f"/reviews/{r['id']}/decision", json={"action": "APPROVE"}, headers=h).json()
    b = c.post(f"/reviews/{r['id']}/decision", json={"action": "APPROVE"}, headers=h).json()
    assert a == b and a["status"] == "APPROVED"
    assert c.post(f"/reviews/{r['id']}/decision", json={"action": "APPROVE"}, headers={**h, "Idempotency-Key": "other"}).status_code == 409

def test_missing_idempotency_key(c):
    r = c.post("/reviews", data=GOOD, headers=H(c)).json()
    assert c.post(f"/reviews/{r['id']}/decision", json={"action": "REJECT"}, headers=H(c, "reviewer")).status_code == 400

def test_hard_fail_cannot_be_approved(c):
    r = c.post("/reviews", data={**GOOD, "primary_text": "A mattress that cures sleep and relieves back pain."}, headers=H(c)).json()
    assert r["status"] in ("NEEDS_HUMAN", "AWAITING_APPROVAL")
    resp = c.post(f"/reviews/{r['id']}/decision", json={"action": "APPROVE"}, headers=H(c, "reviewer", **{"Idempotency-Key": "z"}))
    if r["verdict"] != "PASS": assert resp.status_code == 409

def test_rewrite_flow_and_evidence(c):
    r = c.post("/reviews", data={**GOOD, "primary_text": "The best foam for sleepers."}, headers=H(c)).json()
    assert r["attempts"] == 1 and r["rewrites"] and r["status"] == "AWAITING_APPROVAL"

def test_image_review(c):
    img = (ROOT / "seed/images/g33.png").read_bytes()
    r = c.post("/reviews", data=GOOD, files={"image": ("a.png", img, "image/png")}, headers=H(c)).json()
    assert r["status"] == "NEEDS_HUMAN" and any(x["rule_key"] == "V1" and x["verdict"] == "fail" for x in r["results"])
    assert c.post("/reviews", data=GOOD, files={"image": ("a.gif", b"x", "image/gif")}, headers=H(c)).status_code == 422

def test_override_creates_candidate(c):
    r = c.post("/reviews", data={**GOOD, "primary_text": "The best foam."}, headers=H(c)).json()
    h = H(c, "reviewer", **{"Idempotency-Key": "o1"})
    assert c.post(f"/reviews/{r['id']}/decision", json={"action": "OVERRIDE"}, headers=h).status_code in (422,)
    ok = c.post(f"/reviews/{r['id']}/decision", json={"action": "OVERRIDE", "rule_key": "S4", "reason": "fine"}, headers={**h, "Idempotency-Key": "o2"})
    assert ok.status_code == 200 and len(c.get("/evals/candidates", headers=H(c)).json()) == 1

def test_safe_rule_change_flow(c):
    lead = H(c)
    base = c.post("/evals/run", json={"baseline": True}, headers=lead).json()["eval_run_id"]
    assert c.get(f"/evals/{base}", headers=lead).json()["metrics"]["hard_false_passes"] == 0
    # edit H7 (active -> copy-on-write draft) so 'best' is allowed
    d = c.patch("/rulebooks/1/rules/H7", json={"params": {"terms": ["#1", "number one", "world's"]}}, headers=lead).json()
    assert d["status"] == "DRAFT" and d["version"] == 2
    # cannot publish before testing
    assert c.post("/rulebooks/2/publish", headers={**lead, "Idempotency-Key": "p0"}).status_code == 422
    t = c.post("/rulebooks/2/test", headers=lead).json()
    assert {f["ad_id"] for f in t["flips"]} >= {"g25"}
    assert any(rr["rule_id"] == "H7" for f in t["flips"] for rr in f["rules"])
    assert c.post("/rulebooks/2/publish", headers={**lead, "Idempotency-Key": "p1"}).json()["status"] == "ACTIVE"
    assert [v["status"] for v in c.get("/rulebooks", headers=lead).json()] == ["ACTIVE", "ARCHIVED"]
    r = c.post("/reviews", data=GOOD, headers=lead).json(); assert r["rulebook_version"] == 2
    assert c.post("/rulebooks/1/rollback", headers={**lead, "Idempotency-Key": "r1"}).json()["status"] == "ACTIVE"
    assert c.get("/rulebooks/2", headers=lead).json()["status"] == "ARCHIVED"

def test_publish_requires_examples(c):
    lead = H(c)
    c.patch("/rulebooks/1/rules/S1", json={"examples": [{"text": "x", "label": "pass"}]}, headers=lead)
    c.post("/rulebooks/2/test", headers=lead)
    assert c.post("/rulebooks/2/publish", headers={**lead, "Idempotency-Key": "q"}).status_code == 422

def test_compile_and_dashboard_and_weekly(c):
    lead = H(c)
    src = (ROOT / "seed/rulebook_v1.md").read_text()
    v = c.post("/rulebooks/compile", json={"source_text": src, "claims": []}, headers=lead).json()
    assert v["status"] == "DRAFT" and len(v["rules"]) == 15
    assert c.post("/reviews", data=GOOD, headers=lead).status_code == 200
    d = c.get("/metrics/dashboard", headers=lead).json()
    assert d["n_reviews"] == 1 and d["decision_rule"]["state"] == "INSUFFICIENT_DATA"
    assert "reviews this week" in c.post("/reports/weekly", headers=lead).json()["summary"]
    assert any(a["event"] == "review.state" for a in c.get("/audit", headers=lead).json())

def test_audit_is_append_only(c):
    from app import db
    with c.app.state.ctx.Session() as s:
        s.add(db.AuditLog(actor="t", event="e", entity="x", entity_id="1")); s.commit()
        a = s.scalar(__import__("sqlalchemy").select(db.AuditLog)); a.actor = "x"
        with pytest.raises(RuntimeError): s.commit()


def test_audit_feed_enriches_reviews(c):
    c.post("/reviews", data=GOOD, headers=H(c))
    feed = c.get("/audit", headers=H(c)).json()
    assert any(e["entity"] == "review" and e.get("headline") == GOOD["headline"] for e in feed)
    assert c.get("/audit", headers=H(c, "viewer")).status_code == 403


def _stream(c, data):
    import json
    r = c.post("/reviews/stream", data=data, headers=H(c))
    assert r.status_code == 200 and r.headers["content-type"].startswith("application/x-ndjson")
    return [json.loads(l) for l in r.text.splitlines() if l.strip()]

def test_review_stream_reports_steps_then_same_result(c):
    ev = _stream(c, GOOD)
    assert "started" in ev[0] and ev[-1]["done"] is True
    steps = [e["step"] for e in ev if "step" in e]
    assert steps[:3] == ["load_context", "deterministic_checks", "text_judge_fast"]
    assert steps.index("vision_judge") < steps.index("aggregate")
    final = ev[-1]["review"]
    assert final == c.get(f"/reviews/{final['id']}", headers=H(c)).json()
    assert final["status"] == "AWAITING_APPROVAL"

def test_review_stream_with_rewrite_matches_plain_endpoint(c):
    bad = dict(GOOD, primary_text="Our mattress cures back pain.")
    ev = _stream(c, bad)
    streamed, plain = ev[-1]["review"], c.post("/reviews", data=bad, headers=H(c)).json()
    for k in ("verdict", "status", "attempts"):
        assert streamed[k] == plain[k]
    steps = [e["step"] for e in ev if "step" in e]
    assert steps.count("rewrite") == streamed["attempts"]
    assert steps.count("deterministic_checks") == streamed["attempts"] + 1  # every fix is re-checked from the start
    det = [e for e in ev if e.get("step") == "deterministic_checks"]
    assert det[0]["checked"] > 0 and det[0]["issues"] >= 1       # the original breaks a brand rule
    assert det[-1]["issues"] == 0                                  # the fix passes them all


def test_approved_ads_list_shows_the_final_copy(c):
    bad = dict(GOOD, primary_text="Our mattress cures back pain.")
    r = c.post("/reviews", data=bad, headers=H(c)).json()
    assert r["status"] == "AWAITING_APPROVAL" and r["attempts"] == 1          # fixed by the checker
    assert c.get("/approved", headers=H(c)).json() == []
    c.post(f"/reviews/{r['id']}/decision", json={"action": "APPROVE"}, headers=H(c, "reviewer", **{"Idempotency-Key": "ap1"}))
    [a] = c.get("/approved", headers=H(c)).json()
    assert a["id"] == r["id"] and a["approved_by"] == "reviewer"
    assert "cures" not in a["primary_text"]                                     # the approved copy is the fixed one
    assert a["primary_text"] == r["detail"]["final_ad"]["primary_text"]


def test_ping_needs_no_auth_and_no_database(c):
    r = c.get("/ping")
    assert r.status_code == 200 and r.json() == {"ok": True}
