"""Connects reviews to Slack and Google Sheets.

- Slack: /checkad opens a form; the agent posts one message per ad and edits it live as each step runs, then shows
  Approve / Send back buttons that resume the paused review. Results from the website and the sheet are posted too,
  so #ad-review is the single place where reviewers decide.
- Google Sheets: new rows in "Ad drafts" are picked up automatically, checked, and the verdict, problems and fix are
  written back to the row. Approved ads are appended to "Ready to publish".

Every call to an outside service is best effort: a Slack or Google outage never changes a review's result.
"""
import logging, threading, time
from datetime import datetime, timezone

from fastapi import HTTPException
from sqlalchemy import select

from app import db, services as svc
from app.integrations.clients import DRAFT_COLS, READY, SheetsClient, SlackClient

log = logging.getLogger("aqg.integrations")

STEP_LABEL = {"load_context": "Ad received", "deterministic_checks": "Brand rules (code)",
              "text_judge_fast": "Tone and wording (AI)", "text_judge_strong": "Second opinion (AI)",
              "vision_judge": "Image (AI vision)", "aggregate": "Decision", "rewrite": "Suggested fix (AI)"}
SOURCE_LABEL = {"slack": "Slack", "sheet": "Google Sheet", "website": "the website"}
YES = {"yes", "y", "true", "1", "x"}


def esc(t) -> str:
    return str(t or "").replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def quote(t: str) -> str:
    return "\n".join(">" + esc(line) for line in str(t or "").splitlines() or [""])


def status_label(v: dict) -> str:
    st, verdict = v["status"], v.get("verdict")
    if st == "APPROVED":
        return "Approved"
    if st == "REJECTED":
        return "Sent back"
    if st == "AWAITING_APPROVAL":
        return "Fixed and ready to approve" if v["attempts"] else "Ready to approve"
    if st == "RUNNING":
        return "Checking"
    return "Breaks a rule" if verdict == "FAIL" else "Needs your judgement"


def findings(v: dict, titles: dict) -> tuple[list[str], list[str], list[str]]:
    """(fixed, problems, unsure) as readable lines for the latest attempt."""
    def line(r):
        ev = f": “{esc(r['evidence'])}”" if r.get("evidence") else ""
        return f"{r['rule_key']} {esc(titles.get(r['rule_key'], ''))}{ev}"
    last = [r for r in v["results"] if r["attempt"] == v["attempts"]]
    first_fails = [r for r in v["results"] if r["attempt"] == 0 and r["verdict"] == "fail"]
    fixed = [line(r) for r in first_fails] if v["attempts"] else []
    return fixed, [line(r) for r in last if r["verdict"] == "fail"], [line(r) for r in last if r["verdict"] == "unsure"]


def message(v: dict, titles: dict, *, source: str, who: str | None, app_url: str,
            progress: list[str] | None = None, decided_by: str | None = None) -> tuple[str, list]:
    """Slack text + blocks for one review, at any stage."""
    label = "Checking the ad" if progress is not None and v["status"] == "RUNNING" else status_label(v)
    by = f" by {esc(who)}" if who else ""
    ad = v["ad"]
    blocks = [{"type": "section", "text": {"type": "mrkdwn", "text": f"*{label}*\nSent from {SOURCE_LABEL.get(source, source)}{by}"}},
              {"type": "section", "text": {"type": "mrkdwn", "text": "*Submitted ad*\n" + quote(f"{ad['headline']}\n{ad['primary_text']}\nCall to action: {ad['cta']}")}}]
    final = (v.get("detail") or {}).get("final_ad") or {}
    if v["attempts"] and final:
        blocks.append({"type": "section", "text": {"type": "mrkdwn", "text": "*Suggested fix* (re-checked against every rule)\n" + quote(
            f"{final.get('headline', '')}\n{final.get('primary_text', '')}\nCall to action: {final.get('cta', '')}")}})
    if progress is None:
        fixed, problems, unsure = findings(v, titles)
        for title, lines in (("What we fixed", fixed), ("Problems", problems), ("Needs a person to judge", unsure)):
            if lines:
                blocks.append({"type": "section", "text": {"type": "mrkdwn", "text": f"*{title}*\n" + "\n".join("• " + x for x in lines[:8])}})
    else:
        blocks.append({"type": "context", "elements": [{"type": "mrkdwn", "text": "\n".join(progress) or "Starting"}]})
    if v["status"] in ("AWAITING_APPROVAL", "NEEDS_HUMAN") and progress is None:
        buttons = []
        if v["status"] == "AWAITING_APPROVAL" and v.get("verdict") == "PASS":
            buttons.append({"type": "button", "style": "primary", "action_id": "aqg_approve", "value": v["id"],
                            "text": {"type": "plain_text", "text": "Approve with suggested fix" if v["attempts"] else "Approve"}})
        buttons.append({"type": "button", "style": "danger", "action_id": "aqg_reject", "value": v["id"],
                        "text": {"type": "plain_text", "text": "Send back"}})
        buttons.append({"type": "button", "action_id": "aqg_open", "url": f"{app_url}/queue",
                        "text": {"type": "plain_text", "text": "Open in Ad Quality Guard"}})
        blocks.append({"type": "actions", "elements": buttons})
    if v["status"] == "APPROVED":
        blocks.append({"type": "section", "text": {"type": "mrkdwn", "text":
                       f":white_check_mark: *Approved by {esc(decided_by)}*. It is now in <{app_url}/approved|Approved ads>"
                       + (" and the sheet's Ready to publish tab." if source == "sheet" else ".")}})
    elif v["status"] == "REJECTED":
        blocks.append({"type": "section", "text": {"type": "mrkdwn", "text": f":leftwards_arrow_with_hook: *Sent back by {esc(decided_by)}*."}})
    if progress is None and v["status"] != "RUNNING":
        secs = (v.get("latency_ms") or 0) / 1000
        runs = v["attempts"] + 1
        blocks.append({"type": "context", "elements": [{"type": "mrkdwn", "text":
                       f"Rules v{v['rulebook_version']} · {runs} run{'s' if runs > 1 else ''} · {secs:.1f} s · review {v['id']}"}]})
    return f"{label}: {ad['headline']}", blocks


def progress_line(ev: dict) -> str | None:
    lab = STEP_LABEL.get(ev.get("step"))
    if not lab:
        return None
    if ev.get("error"):
        return f":x: {lab}: could not finish"
    attempt = f" (fix {ev['attempt']})" if ev.get("attempt") and ev["step"] != "rewrite" else ""
    if "checked" in ev:
        if ev["checked"] == 0:
            return f":white_circle: {lab}{attempt}: skipped"
        mark = ":warning:" if ev["issues"] else ":white_check_mark:"
        bits = f"{ev['issues']} issue{'s' if ev['issues'] != 1 else ''}" if ev["issues"] else f"{ev['checked']} OK"
        if ev.get("unsure"):
            bits += f", {ev['unsure']} unsure"
        return f"{mark} {lab}{attempt}: {bits}"
    if ev["step"] == "rewrite":
        return f":pencil2: {lab}: fix {ev.get('attempt')} written, checking it again"
    return f":white_check_mark: {lab}{attempt}"


def checkad_view(channel: str) -> dict:
    def text_input(block, label, multiline=False, initial=None, max_len=None):
        el = {"type": "plain_text_input", "action_id": "v", "multiline": multiline}
        if initial:
            el["initial_value"] = initial
        if max_len:
            el["max_length"] = max_len
        return {"type": "input", "block_id": block, "label": {"type": "plain_text", "text": label}, "element": el}
    return {"type": "modal", "callback_id": "aqg_check", "private_metadata": channel,
            "title": {"type": "plain_text", "text": "Check an ad"},
            "submit": {"type": "plain_text", "text": "Check"}, "close": {"type": "plain_text", "text": "Cancel"},
            "blocks": [text_input("headline", "Headline", max_len=200),
                       text_input("primary_text", "Primary text", multiline=True, max_len=1000),
                       text_input("cta", "Call to action", initial="Shop now", max_len=40),
                       {"type": "input", "block_id": "promo", "optional": True, "label": {"type": "plain_text", "text": "Promotion"},
                        "element": {"type": "checkboxes", "action_id": "v", "options": [
                            {"text": {"type": "plain_text", "text": "Active promotion (allows urgency wording)"}, "value": "yes"}]}}]}


class Hub:
    def __init__(self, ctx):
        self.ctx, cfg = ctx, ctx.settings
        self.cfg = cfg
        self.slack = SlackClient(cfg.slack_bot_token) if cfg.slack_bot_token else None
        self.channel = cfg.slack_channel_id
        self.sheets = None
        if cfg.google_sheet_id:
            try:
                info = SheetsClient.load_info(cfg.google_service_account_file, cfg.google_service_account_json)
                if info:
                    self.sheets = SheetsClient(cfg.google_sheet_id, info)
                    self.sheet_account = info.get("client_email")
            except Exception as e:
                log.warning("google sheets disabled: %s", e)
        self._sheet_lock = threading.Lock()
        self._stop = threading.Event()
        self.last_sheet_sync: str | None = None
        self.last_sheet_error: str | None = None

    # ------------------------------------------------------------ status
    def status(self) -> dict:
        return {"slack": {"connected": bool(self.slack and self.channel), "channel": self.channel or None,
                          "signing": bool(self.cfg.slack_signing_secret)},
                "sheets": {"connected": self.sheets is not None, "last_sync": self.last_sheet_sync,
                           "error": self.last_sheet_error,
                           "url": f"https://docs.google.com/spreadsheets/d/{self.cfg.google_sheet_id}" if self.sheets else None}}

    # ------------------------------------------------------------ shared helpers
    def _titles(self, s, v) -> dict:
        return {r.id: r.title for r in svc.version_rules(s, svc.get_version(s, v["rulebook_version"]))}

    def _link(self, s, rid: str, **kw) -> db.IntegrationLink:
        ln = s.get(db.IntegrationLink, rid)
        if ln is None:
            ln = db.IntegrationLink(review_id=rid, **kw); s.add(ln)
        else:
            for k, val in kw.items():
                setattr(ln, k, val)
        s.commit(); return ln

    def _decided_by(self, s, rid: str) -> str | None:
        ap = s.scalar(select(db.Approval).where(db.Approval.review_id == rid, db.Approval.action.in_(["APPROVE", "REJECT"]))
                      .order_by(db.Approval.id.desc()))
        if not ap:
            return None
        return ap.actor.removeprefix("slack:").replace("creative_lead", "Lead").replace("reviewer", "Reviewer")

    def _render(self, s, rid: str, progress=None):
        rev = s.get(db.Review, rid); v = svc.review_view(s, rev)
        ln = s.get(db.IntegrationLink, rid)
        return message(v, self._titles(s, v), source=ln.source if ln else "website", who=ln.submitted_by if ln else None,
                       app_url=self.cfg.app_url, progress=progress, decided_by=self._decided_by(s, rid)), ln

    def _push_slack(self, s, rid: str, progress=None):
        """Post the review's Slack message, or edit it if it was posted before."""
        if not (self.slack and self.channel):
            return
        try:
            (text, blocks), ln = self._render(s, rid, progress)
            if ln and ln.slack_ts:
                self.slack.update(ln.slack_channel, ln.slack_ts, text, blocks)
            else:
                ts = self.slack.post(self.channel, text, blocks)
                if ts:
                    self._link(s, rid, slack_channel=self.channel, slack_ts=ts)
        except Exception as e:
            log.warning("slack update failed for %s: %s", rid, e)

    def _run_live(self, s, rev, state):
        """Run the review, editing the Slack message as each step finishes (at most about once a second)."""
        lines: list[str] = []
        last = 0.0
        for ev in svc.run_review(self.ctx, s, rev, state):
            ln = progress_line(ev)
            if ln:
                lines.append(ln)
            if self.slack and time.time() - last > 0.9:
                self._push_slack(s, rev.id, progress=list(lines)); last = time.time()
        s.refresh(rev)

    # ------------------------------------------------------------ entry points
    def check_from_slack(self, fields: dict, user_id: str):
        with self.ctx.Session() as s:
            who = self.slack.user_name(user_id) if self.slack else user_id
            rev, state = svc.start_review(s, fields["headline"], fields["primary_text"], fields["cta"], fields["has_promo"],
                                          None, f"slack:{who}"[:50])
            self._link(s, rev.id, source="slack", submitted_by=who)
            self._push_slack(s, rev.id, progress=[])
            self._run_live(s, rev, state)
            self._push_slack(s, rev.id)

    def after_review(self, rid: str, source: str = "website", who: str | None = None):
        """A review finished somewhere else (website): post it so reviewers can decide in Slack."""
        with self.ctx.Session() as s:
            if s.get(db.IntegrationLink, rid) is None:
                self._link(s, rid, source=source, submitted_by=who)
            self._push_slack(s, rid)

    def decide_from_slack(self, rid: str, action: str, user_id: str, response_url: str | None):
        who = self.slack.user_name(user_id) if self.slack else user_id
        with self.ctx.Session() as s:
            try:
                svc.idempotent(s, f"slack:{rid}:{action}", lambda: svc.decide(
                    self.ctx, s, rid, action, None, "decided in Slack", f"slack:{who}"[:50], f"slack:{rid}:{action}"))
            except HTTPException as e:
                if self.slack and response_url:
                    self.slack.reply(response_url, f"Could not do that: {e.detail}")
                self._push_slack(s, rid)
                return
        self.after_decision(rid)

    def after_decision(self, rid: str):
        with self.ctx.Session() as s:
            self._push_slack(s, rid)
            ln = s.get(db.IntegrationLink, rid)
            if ln and ln.in_sheet:
                self._sheet_decision(s, rid)

    # ------------------------------------------------------------ Google Sheets
    def _sheet_result(self, s, rid: str):
        rev = s.get(db.Review, rid); v = svc.review_view(s, rev)
        row = self.sheets.find_row(rid)
        if not row:
            return
        fixed, problems, unsure = findings(v, self._titles(s, v))
        final = (v.get("detail") or {}).get("final_ad") or {}
        text = "; ".join(([f"Fixed {x}" for x in fixed]) + problems + [f"Unsure {x}" for x in unsure])
        sug = [final.get("headline", ""), final.get("primary_text", ""), final.get("cta", "")] if v["attempts"] else ["", "", ""]
        self.sheets.set_cells(row, DRAFT_COLS.index("Status"), [status_label(v), v.get("verdict") or "", text.replace("&amp;", "&")
                              .replace("&lt;", "<").replace("&gt;", ">"), *sug, rid, _now()])

    def _sheet_decision(self, s, rid: str):
        if not self.sheets:
            return
        try:
            rev = s.get(db.Review, rid); v = svc.review_view(s, rev)
            row = self.sheets.find_row(rid)
            if row:
                self.sheets.set_cells(row, DRAFT_COLS.index("Status"), [status_label(v)])
                self.sheets.set_cells(row, DRAFT_COLS.index("Updated"), [_now()])
            if v["status"] == "APPROVED":
                final = (v.get("detail") or {}).get("final_ad") or v["ad"]
                self.sheets.append(f"'{READY}'!A1", [[final.get("headline", ""), final.get("primary_text", ""), final.get("cta", ""),
                                                      self._decided_by(s, rid) or "", _now(), "Google Sheet", rid]])
        except Exception as e:
            log.warning("sheet decision write failed for %s: %s", rid, e)

    def sync_sheet(self, limit: int = 3) -> int:
        """Check new rows (Status empty, headline and text filled). Returns how many were checked."""
        if not self.sheets or not self._sheet_lock.acquire(blocking=False):
            return 0
        done = 0
        try:
            self.sheets.setup()
            for n, row in self.sheets.draft_rows():
                if done >= limit:
                    break
                headline, primary, cta, promo, status = (c.strip() for c in row[:5])
                if status or not (headline and primary):
                    continue
                self.sheets.set_cells(n, DRAFT_COLS.index("Status"), ["Checking"])
                with self.ctx.Session() as s:
                    rev, state = svc.start_review(s, headline, primary, cta or "Learn more", promo.lower() in YES, None, "sheet")
                    self.sheets.set_cells(n, DRAFT_COLS.index("Review ID"), [rev.id])
                    self._link(s, rev.id, source="sheet", submitted_by=f"row {n}", in_sheet=True)
                    self._push_slack(s, rev.id, progress=[])
                    self._run_live(s, rev, state)
                    self._push_slack(s, rev.id)
                    self._sheet_result(s, rev.id)
                done += 1
            self.last_sheet_sync, self.last_sheet_error = _now(), None
        except Exception as e:
            self.last_sheet_error = str(e)[:200]
            log.warning("sheet sync failed: %s", e)
        finally:
            self._sheet_lock.release()
        return done

    def start_poller(self):
        if not self.sheets:
            return
        def loop():
            while not self._stop.wait(self.cfg.sheets_poll_seconds):
                self.sync_sheet()
        threading.Thread(target=loop, name="sheet-poller", daemon=True).start()
        log.info("google sheet poller started every %ss", self.cfg.sheets_poll_seconds)

    def stop(self):
        self._stop.set()


def _now() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
