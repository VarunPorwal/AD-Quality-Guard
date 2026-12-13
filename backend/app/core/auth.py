import base64, hashlib, hmac, json, time
from fastapi import Header, HTTPException
from app.core.config import get_settings

ROLES = {"creative_lead", "reviewer", "viewer"}


def _sig(b: bytes) -> str:
    return hmac.new(get_settings().auth_secret.encode(), b, hashlib.sha256).hexdigest()


def make_token(role: str) -> str:
    body = base64.urlsafe_b64encode(json.dumps({"role": role, "exp": time.time() + 86400}).encode())
    return body.decode() + "." + _sig(body)


def parse_token(tok: str) -> str:
    try:
        body, sig = tok.split(".")
        if not hmac.compare_digest(sig, _sig(body.encode())):
            raise ValueError
        d = json.loads(base64.urlsafe_b64decode(body))
        if d["exp"] < time.time():
            raise ValueError
        return d["role"]
    except Exception:
        raise HTTPException(401, "invalid token")


def require(*allowed: str):
    def dep(authorization: str = Header(default="")) -> str:
        role = parse_token(authorization.removeprefix("Bearer ").strip())
        if role not in allowed:
            raise HTTPException(403, f"role {role} not allowed")
        return role
    return dep


ANY = ("creative_lead", "reviewer", "viewer")
APPROVER = ("creative_lead", "reviewer")
LEAD = ("creative_lead",)
