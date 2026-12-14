"""Thin clients for Slack and Google Sheets. Each is built only when its settings are present."""
import hashlib, hmac, json, logging, time
from pathlib import Path

import httpx

log = logging.getLogger("aqg.integrations")


# ------------------------------------------------------------------ Slack
def verify_slack(secret: str, timestamp: str, body: bytes, signature: str, now: float | None = None) -> bool:
    """Slack request signing (v0). Rejects old timestamps to stop replays."""
    if not (secret and timestamp and signature):
        return False
    try:
        if abs((now or time.time()) - int(timestamp)) > 300:
            return False
    except ValueError:
        return False
    base = b"v0:" + timestamp.encode() + b":" + body
    want = "v0=" + hmac.new(secret.encode(), base, hashlib.sha256).hexdigest()
    return hmac.compare_digest(want, signature)


class SlackClient:
    def __init__(self, token: str, timeout: float = 10):
        self.http = httpx.Client(base_url="https://slack.com/api/", timeout=timeout,
                                 headers={"Authorization": f"Bearer {token}"})
        self._names: dict[str, str] = {}

    def _call(self, method: str, **payload) -> dict:
        r = self.http.post(method, json=payload)
        d = r.json()
        if not d.get("ok"):
            log.warning("slack %s failed: %s", method, d.get("error"))
        return d

    def post(self, channel: str, text: str, blocks: list) -> str | None:
        return self._call("chat.postMessage", channel=channel, text=text, blocks=blocks, unfurl_links=False).get("ts")

    def update(self, channel: str, ts: str, text: str, blocks: list):
        self._call("chat.update", channel=channel, ts=ts, text=text, blocks=blocks)

    def open_view(self, trigger_id: str, view: dict):
        self._call("views.open", trigger_id=trigger_id, view=view)

    def reply(self, response_url: str, text: str):
        """Message only the person who clicked."""
        try:
            httpx.post(response_url, json={"response_type": "ephemeral", "replace_original": False, "text": text}, timeout=10)
        except Exception as e:
            log.warning("slack reply failed: %s", e)

    def user_name(self, user_id: str) -> str:
        if user_id not in self._names:
            u = self.http.get("users.info", params={"user": user_id}).json().get("user") or {}
            p = u.get("profile") or {}
            self._names[user_id] = p.get("display_name") or p.get("real_name") or u.get("name") or user_id
        return self._names[user_id]


# ------------------------------------------------------------------ Google Sheets
DRAFTS = "Ad drafts"
READY = "Ready to publish"
DRAFT_COLS = ["Headline", "Primary text", "Call to action", "Promotion (yes/no)", "Status", "Verdict", "Problems found",
              "Suggested headline", "Suggested primary text", "Suggested call to action", "Review ID", "Updated"]
READY_COLS = ["Headline", "Primary text", "Call to action", "Approved by", "Approved at", "Source", "Review ID"]


def _col(i: int) -> str:
    return chr(ord("A") + i)


class SheetsClient:
    BASE = "https://sheets.googleapis.com/v4/spreadsheets/"

    def __init__(self, sheet_id: str, info: dict):
        from google.auth.transport.requests import AuthorizedSession
        from google.oauth2 import service_account
        creds = service_account.Credentials.from_service_account_info(
            info, scopes=["https://www.googleapis.com/auth/spreadsheets"])
        self.http = AuthorizedSession(creds)
        self.id = sheet_id
        self.ready = False

    @staticmethod
    def load_info(file: str, raw: str) -> dict | None:
        if raw.strip():
            return json.loads(raw)
        if file and Path(file).is_file():
            return json.loads(Path(file).read_text())
        return None

    def _req(self, method: str, path: str, **kw) -> dict:
        r = self.http.request(method, self.BASE + self.id + path, timeout=20, **kw)
        if r.status_code >= 400:
            raise RuntimeError(f"sheets {method} {path}: {r.status_code} {r.text[:200]}")
        return r.json() if r.content else {}

    def setup(self):
        """Create the two tabs and their header rows if missing. Safe to run every time."""
        if self.ready:
            return
        titles = {s["properties"]["title"] for s in self._req("GET", "?fields=sheets.properties.title")["sheets"]}
        add = [{"addSheet": {"properties": {"title": t, "gridProperties": {"frozenRowCount": 1}}}}
               for t in (DRAFTS, READY) if t not in titles]
        if add:
            self._req("POST", ":batchUpdate", json={"requests": add})
        self.write(f"'{DRAFTS}'!A1", [DRAFT_COLS])
        self.write(f"'{READY}'!A1", [READY_COLS])
        self.ready = True

    def read(self, rng: str) -> list[list[str]]:
        return self._req("GET", f"/values/{rng}").get("values", [])

    def write(self, rng: str, rows: list[list]):
        self._req("PUT", f"/values/{rng}", params={"valueInputOption": "RAW"}, json={"values": rows})

    def append(self, rng: str, rows: list[list]):
        self._req("POST", f"/values/{rng}:append", params={"valueInputOption": "RAW", "insertDataOption": "INSERT_ROWS"},
                  json={"values": rows})

    # helpers used by the hub
    def draft_rows(self) -> list[tuple[int, list[str]]]:
        rows = self.read(f"'{DRAFTS}'!A2:{_col(len(DRAFT_COLS) - 1)}")
        return [(i + 2, r + [""] * (len(DRAFT_COLS) - len(r))) for i, r in enumerate(rows)]

    def set_cells(self, row: int, start_col: int, values: list):
        self.write(f"'{DRAFTS}'!{_col(start_col)}{row}:{_col(start_col + len(values) - 1)}{row}", [values])

    def find_row(self, review_id: str) -> int | None:
        for n, r in self.draft_rows():
            if r[DRAFT_COLS.index("Review ID")] == review_id:
                return n
        return None
