"""Slack and Google Sheets integration, with fake clients (no network)."""
import hashlib, hmac, json, time
from urllib.parse import urlencode

import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.integrations.clients import DRAFT_COLS, verify_slack
from app.main import create_app

SECRET = "test-signing-secret"
GOOD = dict(headline="Sleep cooler, wake brighter", primary_text="Breathable foams for comfortable nights.", cta="Shop now")
BAD = dict(GOOD, primary_text="Our mattress cures back pain.")


class FakeSlack:
    def __init__(self, broken=False):
        self.msgs: dict[str, dict] = {}   # ts -> latest {text, blocks}
        self.history: list[tuple] = []
        self.views, self.replies, self.broken = [], [], broken

    def post(self, channel, text, blocks):
        if self.broken:
            raise RuntimeError("slack is down")
        ts = f"{len(self.msgs) + 1}.000"
        self.msgs[ts] = {"text": text, "blocks": blocks}; self.history.append(("post", ts, text)); return ts

    def update(self, channel, ts, text, blocks):
        if self.broken:
            raise RuntimeError("slack is down")
        self.msgs[ts] = {"text": text, "blocks": blocks}; self.history.append(("update", ts, text))

    def open_view(self, trigger_id, view): self.views.append((trigger_id, view))
    def reply(self, url, text): self.replies.append(text)
    def user_name(self, uid): return {"U1": "Asha"}.get(uid, uid)


class FakeSheets:
    def __init__(self, rows):
        self.rows = [r + [""] * (len(DRAFT_COLS) - len(r)) for r in rows]
        self.ready: list[list] = []

    def setup(self): pass
    def draft_rows(self): return [(i + 2, list(r)) for i, r in enumerate(self.rows)]
    def set_cells(self, row, start, values): self.rows[row - 2][start:start + len(values)] = values
    def find_row(self, rid):
        return next((i + 2 for i, r in enumerate(self.rows) if r[DRAFT_COLS.index("Review ID")] == rid), None)
    def append(self, rng, rows): self.ready.extend(rows)
    def cell(self, row, name): return self.rows[row - 2][DRAFT_COLS.index(name)]


@pytest.fixture()
def c():
    with TestClient(create_app(Settings(database_url="sqlite://", slack_signing_secret=SECRET))) as client:
        hub = client.app.state.ctx.hub
        hub.slack, hub.channel = FakeSlack(), "C123"
        yield client


def H(c, role="creative_lead", **kw):
    return {"Authorization": f"Bearer {c.post('/auth/token', json={'role': role}).json()['token']}", **kw}


def signed(body: str, secret=SECRET, ts=None):
    ts = str(int(ts or time.time()))
    sig = "v0=" + hmac.new(secret.encode(), f"v0:{ts}:{body}".encode(), hashlib.sha256).hexdigest()
    return {"X-Slack-Request-Timestamp": ts, "X-Slack-Signature": sig, "Content-Type": "application/x-www-form-urlencoded"}


def interact(c, payload: dict):
    body = urlencode({"payload": json.dumps(payload)})
    return c.post("/integrations/slack/interactions", content=body, headers=signed(body))


def submit(c, ad: dict, promo=False):
    vals = {"headline": {"v": {"value": ad["headline"]}}, "primary_text": {"v": {"value": ad["primary_text"]}},
            "cta": {"v": {"value": ad["cta"]}}, "promo": {"v": {"selected_options": [{"value": "yes"}] if promo else []}}}
    return interact(c, {"type": "view_submission", "user": {"id": "U1"},
                        "view": {"callback_id": "aqg_check", "state": {"values": vals}}})


def click(c, rid, action_id, user="U1"):
    return interact(c, {"type": "block_actions", "user": {"id": user}, "response_url": "https://hooks.example/x",
                        "actions": [{"action_id": action_id, "value": rid}]})


def buttons(msg):
    return [e["action_id"] for b in msg["blocks"] if b["type"] == "actions" for e in b["elements"]]


def flat(msg):
    return json.dumps(msg["blocks"])


def test_slack_signature_rules():
    body = b"a=1"; ts = str(int(time.time()))
    good = "v0=" + hmac.new(SECRET.encode(), b"v0:" + ts.encode() + b":" + body, hashlib.sha256).hexdigest()
    assert verify_slack(SECRET, ts, body, good)
    assert not verify_slack(SECRET, ts, b"a=2", good)                           # body changed
    assert not verify_slack("other", ts, body, good)                            # wrong secret
    assert not verify_slack(SECRET, str(int(time.time()) - 600), body, good)     # replayed later
    assert not verify_slack("", ts, body, good)


def test_unsigned_slack_requests_are_refused(c):
    body = urlencode({"command": "/checkad", "trigger_id": "t1"})
    assert c.post("/integrations/slack/commands", content=body,
                  headers={"Content-Type": "application/x-www-form-urlencoded"}).status_code == 401
    assert c.post("/integrations/slack/commands", content=body, headers=signed(body, secret="wrong")).status_code == 401


def test_slash_command_opens_the_form(c):
    body = urlencode({"command": "/checkad", "trigger_id": "trig-1", "channel_id": "C999", "user_id": "U1"})
    assert c.post("/integrations/slack/commands", content=body, headers=signed(body)).status_code == 200
    [(trigger, view)] = c.app.state.ctx.hub.slack.views
    assert trigger == "trig-1" and view["callback_id"] == "aqg_check"
    assert {b["block_id"] for b in view["blocks"]} == {"headline", "primary_text", "cta", "promo"}


def test_slack_check_posts_live_then_approve_in_slack(c):
    slack = c.app.state.ctx.hub.slack
    assert submit(c, BAD).status_code == 200
    # one message, created once and then edited as the steps ran
    assert [h[0] for h in slack.history][0] == "post" and len(slack.msgs) == 1
    assert any(h[0] == "update" for h in slack.history)
    msg = slack.msgs["1.000"]
    assert "Fixed and ready to approve" in msg["text"]
    assert "Sent from Slack by Asha" in flat(msg) and "What we fixed" in flat(msg)
    assert buttons(msg)[:2] == ["aqg_approve", "aqg_reject"]
    rid = [e["value"] for b in msg["blocks"] if b["type"] == "actions" for e in b["elements"] if e["action_id"] == "aqg_approve"][0]

    assert click(c, rid, "aqg_approve").status_code == 200
    review = c.get(f"/reviews/{rid}", headers=H(c)).json()
    assert review["status"] == "APPROVED"
    msg = slack.msgs["1.000"]
    assert "Approved by Asha" in flat(msg) and "aqg_approve" not in buttons(msg)
    [a] = c.get("/approved", headers=H(c)).json()
    assert a["id"] == rid and a["approved_by"] == "slack:Asha" and "cures" not in a["primary_text"]

    click(c, rid, "aqg_approve")                                        # double click: still one approval
    assert len(c.get("/approved", headers=H(c)).json()) == 1
    click(c, rid, "aqg_reject")                                         # too late: told privately, nothing changes
    assert slack.replies and "Could not do that" in slack.replies[-1]
    assert c.get(f"/reviews/{rid}", headers=H(c)).json()["status"] == "APPROVED"


def test_website_reviews_are_posted_and_website_decisions_update_slack(c):
    slack = c.app.state.ctx.hub.slack
    r = c.post("/reviews", data=GOOD, headers=H(c, "reviewer")).json()
    msg = slack.msgs["1.000"]
    assert "Ready to approve" in msg["text"] and "Sent from the website by Reviewer" in flat(msg)
    c.post(f"/reviews/{r['id']}/decision", json={"action": "REJECT"}, headers=H(c, "reviewer", **{"Idempotency-Key": "w1"}))
    msg = slack.msgs["1.000"]
    assert "Sent back by Reviewer" in flat(msg) and not buttons(msg)
    assert len(slack.msgs) == 1                                          # edited, not posted again


def test_slack_outage_never_changes_the_result(c):
    c.app.state.ctx.hub.slack = FakeSlack(broken=True)
    r = c.post("/reviews", data=BAD, headers=H(c)).json()
    assert r["status"] == "AWAITING_APPROVAL" and r["attempts"] == 1
    assert submit(c, GOOD).status_code == 200
    assert len(c.get("/reviews", headers=H(c)).json()) == 2


def test_google_sheet_rows_are_checked_written_back_and_published(c):
    hub = c.app.state.ctx.hub
    hub.sheets = FakeSheets([[BAD["headline"], BAD["primary_text"], "Shop now", "no"],
                             ["", "", "", ""],                                     # empty row: ignored
                             ["Done already", "text", "Buy", "", "Approved"]])     # has a status: ignored
    assert hub.sync_sheet() == 1
    sh = hub.sheets
    assert sh.cell(2, "Status") == "Fixed and ready to approve" and sh.cell(2, "Verdict") == "PASS"
    assert "Fixed H1" in sh.cell(2, "Problems found") or "Fixed" in sh.cell(2, "Problems found")
    assert sh.cell(2, "Suggested primary text") and "cures" not in sh.cell(2, "Suggested primary text")
    rid = sh.cell(2, "Review ID")
    assert sh.cell(4, "Status") == "Approved" and sh.cell(4, "Review ID") == ""
    assert hub.sync_sheet() == 0                                              # nothing new: no second check
    msg = hub.slack.msgs["1.000"]
    assert "Sent from Google Sheet by row 2" in flat(msg)

    c.post(f"/reviews/{rid}/decision", json={"action": "APPROVE"}, headers=H(c, "reviewer", **{"Idempotency-Key": "s1"}))
    assert sh.cell(2, "Status") == "Approved"
    [ready] = sh.ready
    assert ready[0] == BAD["headline"] and "cures" not in ready[1] and ready[3] == "Reviewer" and ready[-1] == rid
    assert "Ready to publish" in flat(hub.slack.msgs["1.000"])


def test_integration_status_and_sync_endpoint(c):
    st = c.get("/integrations/status", headers=H(c, "viewer")).json()
    assert st["slack"]["connected"] and st["slack"]["channel"] == "C123" and not st["sheets"]["connected"]
    assert c.post("/integrations/sheets/sync", headers=H(c)).status_code == 503
    assert c.post("/integrations/sheets/sync", headers=H(c, "viewer")).status_code == 403
