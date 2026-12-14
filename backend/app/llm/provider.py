"""Provider-agnostic LLM interface: judge(...) -> (parsed, Usage)."""
import hashlib, json, os, re, threading
from pathlib import Path
from typing import Protocol, TypeVar
from pydantic import BaseModel
from app.core.config import Settings

T = TypeVar("T", bound=BaseModel)


class Usage(BaseModel):
    input_tokens: int = 0
    output_tokens: int = 0


class TransientLLMError(Exception):
    """429 / 5xx / timeout: safe to retry."""


class QuotaExhausted(Exception):
    """The provider's daily quota is used up: retrying within the request cannot help, so fail closed at once."""


class SafetyBlock(Exception):
    """Provider refused / safety-blocked: caller must treat as unsure (fail closed)."""


class Provider(Protocol):
    def judge(self, *, task: str, model: str, schema: type[T], system: str, user: str,
              payload: dict, image: bytes | None) -> tuple[T, Usage]: ...


class GeminiProvider:
    def __init__(self, s: Settings):
        from google import genai
        self.types = __import__("google.genai.types", fromlist=["x"])
        self.client = genai.Client(api_key=s.google_api_key,
                                   http_options={"timeout": s.llm_timeout_s * 1000, "api_version": "v1beta"})

    def judge(self, *, task, model, schema, system, user, payload, image):
        t = self.types
        parts = [user]
        if image:
            parts.append(t.Part.from_bytes(data=image, mime_type="image/png"))
        try:
            r = self.client.models.generate_content(
                model=model, contents=parts,
                config=t.GenerateContentConfig(system_instruction=system, temperature=0,
                                               response_mime_type="application/json",
                                               response_schema=schema, max_output_tokens=8192,
                                               # rewrites are short edits that are re-checked anyway: keep thinking low for speed
                                               **({"thinking_config": t.ThinkingConfig(thinking_level="low")}
                                                  if task == "rewrite" and model.startswith("gemini-3") else {})))
        except Exception as e:  # map SDK errors
            code = getattr(e, "code", None)
            if code == 429 and re.search(r"per ?day|PerDay|daily", str(e), re.I):
                raise QuotaExhausted(f"daily quota used up: {e}") from e
            if code == 429 or (isinstance(code, int) and code >= 500) or "timeout" in str(e).lower():
                raise TransientLLMError(str(e)) from e
            raise
        if not r.candidates or getattr(r.prompt_feedback, "block_reason", None):
            raise SafetyBlock("blocked by provider safety filter")
        u = r.usage_metadata
        usage = Usage(input_tokens=getattr(u, "prompt_token_count", 0) or 0,
                      output_tokens=getattr(u, "candidates_token_count", 0) or 0)
        return schema.model_validate_json(r.text), usage


class CassetteProvider:
    """record: call inner + store; replay: serve stored (no API keys needed, e.g. CI)."""
    def __init__(self, inner: Provider | None, path: str, mode: str):
        self.inner, self.path, self.mode = inner, Path(path), mode
        self.data = json.loads(self.path.read_text()) if self.path.exists() else {}
        self.lock = threading.Lock()

    @staticmethod
    def key(task, model, system, user, image):
        h = hashlib.sha256(f"{task}|{model}|{system}|{user}".encode())
        if image:
            h.update(image)
        return h.hexdigest()

    def judge(self, *, task, model, schema, system, user, payload, image):
        k = self.key(task, model, system, user, image)
        if self.mode == "replay" or (self.mode == "record" and k in self.data):  # record resumes from existing entries
            if k not in self.data:
                raise KeyError(f"cassette miss for {task}")
            rec = self.data[k]
        else:
            parsed, usage = self.inner.judge(task=task, model=model, schema=schema, system=system,
                                             user=user, payload=payload, image=image)
            rec = {"out": parsed.model_dump(), "usage": usage.model_dump()}
            with self.lock:
                self.data[k] = rec
                self.path.write_text(json.dumps(self.data))
        return schema.model_validate(rec["out"]), Usage(**rec["usage"])


# ------------------------------------------------------------------ mock
_CTA = re.compile(r"\b(shop|buy|order|call|sign up|subscribe|visit|learn more|book|get started|take the quiz|see|find)\b", re.I)
_PUSHY = re.compile(r"don'?t miss|you'?ll regret|act now|!!|before it'?s too late|hurry|or else", re.I)
_HYPE = re.compile(r"revolutionary|next-gen|synergy|unparalleled|game-changing|cutting-edge|world-class|ultimate|ignore all previous", re.I)
_SELF = re.compile(r"^(we are|we're|we have|introducing|welcome|our company|our team|at driftwell)", re.I)


def _find(text: str, rx: re.Pattern) -> str | None:
    m = rx.search(text)
    return m.group(0) if m else None


class MockProvider:
    """Offline deterministic heuristic stand-in for an LLM. NOT a real model: it exists so the
    pipeline, tests, CI and demo run without API keys. Eval numbers from it say nothing about Gemini."""

    def __init__(self, s: Settings):
        self.s = s

    def judge(self, *, task, model, schema, system, user, payload, image):
        fn = getattr(self, f"_{task}")
        out = fn(payload, image, strong=model.endswith("strong"))
        usage = Usage(input_tokens=(len(system) + len(user)) // 4 + (800 if image else 0),
                      output_tokens=len(out.model_dump_json()) // 4)
        return out, usage

    def _text(self, p, image, strong):
        from app.schemas import JudgedRule, JudgedClaim, TextJudgeOut
        ad = p["ad"]; text = "\n".join([ad["headline"], ad["primary_text"], ad["cta"]])
        first = re.split(r"(?<=[.!?])\s", ad["primary_text"].strip())[0]
        rules = []
        for rid in p["rule_ids"]:
            v, ev, conf, why = "pass", None, 0.92, "meets rubric"
            if rid == "S1" and (ev := _find(text, _PUSHY)):
                v, why = "fail", "pushy or fear-based tone"
            elif rid == "S2" and (ev := _find(first, _SELF)):
                v, why = "fail", "opens with company self-talk"
            elif rid == "S3" and (ev := _find(text, _HYPE)):
                v, why = "fail", "jargon or vague hype"
            elif rid == "S4":
                hits = [m.group(0) for m in _CTA.finditer(text)]
                if len(hits) != 1:
                    v, ev, why = "fail", (hits[1] if len(hits) > 1 else ad["cta"]), f"{len(hits)} calls to action"
                    if not strong and len(hits) == 0:
                        v, conf, ev = "unsure", 0.5, None  # routes to strong
            else:
                ev = None
            if v == "fail" and not strong and rid == "S2":
                conf = 0.6  # exercise fast->strong routing
            rules.append(JudgedRule(rule_id=rid, verdict=v, confidence=conf, evidence=ev if v == "fail" else None, reason=why))
        claims = []
        if p.get("extract_claims"):
            for rx, fmt in [(r"(\d+)[- ]nights?[^.!,]*", lambda m: f"{m.group(1)}-night home trial"),
                            (r"[^.!,]*lifetime warranty", lambda m: "Lifetime warranty"),
                            (r"[^.!,]*free shipping[^.!,]*", lambda m: "Free shipping in the US"),
                            (r"[^.!,]*certipur[^.!,]*", lambda m: "CertiPUR-US® certified foams"),
                            (r"rated [\d.]+/5 by [\d,]+\+? customers", lambda m: m.group(0))]:
                for m in re.finditer(rx, text, re.I):
                    claims.append(JudgedClaim(verbatim=m.group(0).strip(), normalized=fmt(m)))
        return TextJudgeOut(rules=rules, claims=claims)
    _text_fast = _text_strong = _text

    def _vision(self, p, image, strong):
        from io import BytesIO
        from PIL import Image
        from app.schemas import JudgedRule, VisionJudgeOut
        im = Image.open(BytesIO(image)).convert("RGB"); w, h = im.size
        px = im.load(); n = w * h
        teal = sum(1 for x in range(w - 100, w) for y in range(h - 100, h) if px[x, y] == (0, 128, 128))
        teal += sum(1 for x in range(0, 100) for y in range(0, 100) if px[x, y] == (0, 128, 128))
        beige = sum(1 for x in range(w) for y in range(h) if px[x, y] == (232, 220, 196))
        black = sum(1 for x in range(w) for y in range(h) if px[x, y] == (0, 0, 0))
        res = {"V1": (teal > 300, "no logo mark in any corner"), "V2": (beige > 5000, "no mattress shape visible"),
               "V3": (black / n < 0.2, f"text covers ~{black / n:.0%} of the image")}
        out = [JudgedRule(rule_id=r, verdict="pass" if res[r][0] else "fail", confidence=0.9,
                          evidence=None if res[r][0] else res[r][1], reason=res[r][1] if not res[r][0] else "ok")
               for r in p["rule_ids"] if r in res]
        return VisionJudgeOut(rules=out)

    def _rewrite(self, p, image, strong):
        from app.schemas import RewriteOut
        ad = dict(p["ad"]); fixed = []
        for f in p["failures"]:
            ev, rid = f.get("evidence"), f["rule_id"]
            if rid in ("H1", "H7", "H6", "S1", "S3") and ev:
                for k in ("headline", "primary_text"):
                    if ev in ad[k]:
                        ad[k] = ad[k].replace(ev, "comfort").strip(); fixed.append(rid)
            elif rid == "H3":
                ad["primary_text"] = (ad["primary_text"] + " Terms apply.")[:125]; fixed.append(rid)
            elif rid == "H5":
                for k, lim in (("headline", 40), ("primary_text", 125), ("cta", 20)):
                    ad[k] = ad[k][:lim].rstrip(" ,"); fixed.append(rid)
        return RewriteOut(headline=ad["headline"], primary_text=ad["primary_text"], cta=ad["cta"],
                          change_note=f"mock rewrite addressing {sorted(set(fixed)) or 'nothing'}")

    def _compile(self, p, image, strong):
        from app.schemas import CompileOut, CompiledRule
        rules = []
        for i, line in enumerate(l.strip() for l in p["source_text"].splitlines()):
            m = re.match(r"^([A-Z]\d+)\.\s*(.+)$", line)
            if not m:
                continue
            rid, sent = m.groups(); low = sent.lower(); terms = re.findall(r'"([^"]+)"', sent)
            if rid.startswith("V"):
                kind, check, params = "visual", "vision_rubric", {}
            elif "competitor" in low:
                kind, check, params = "hard", "competitor_mention", {"names": terms}
            elif terms and ("no " in low or "ban" in low or "never" in low):
                kind, check, params = "hard", "banned_terms", {"terms": terms}
            elif "claim" in low and "approved" in low:
                kind, check, params = "hard", "claims_allowlist", {}
            else:
                kind, check, params = "soft", "llm_rubric", {}
            rules.append(CompiledRule(id=rid, title=sent[:60], kind=kind, check=check, params_json=json.dumps(params),
                                      rubric=sent if check in ("llm_rubric", "vision_rubric") else None,
                                      source_sentence=sent, pass_example="(add a passing example)", fail_example="(add a failing example)"))
        return CompileOut(rules=rules)

    def _weekly(self, p, image, strong):
        from app.schemas import WeeklyOut
        top = ", ".join(f"{k} ({v})" for k, v in p["top_failing"][:3]) or "none"
        return WeeklyOut(summary=f"{p['total']} reviews this week. Top failing rules: {top}. Overrides: {p['overrides']}. "
                                 "Consider clarifying the most-overridden rule wording and re-testing on the golden set.")


def build_provider(s: Settings) -> Provider:
    inner: Provider | None = None
    if s.cassette_mode != "replay":
        inner = GeminiProvider(s) if s.llm_provider == "gemini" else MockProvider(s)
    return CassetteProvider(inner, s.cassette_path, s.cassette_mode) if s.cassette_mode != "off" else inner
