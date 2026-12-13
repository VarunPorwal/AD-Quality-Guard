"""Pure deterministic rule checks. No I/O. Evidence is always an exact substring of the ad text."""
import re
from app.schemas import AdInput, Rule, RuleResult

_INVIS = "­​‌‍⁠"
DETERMINISTIC = {"banned_terms", "required_text_if", "max_length", "regex_forbid", "competitor_mention"}


def normalize(text: str) -> tuple[str, list[int]]:
    """Lowercase, drop invisible chars and in-word hyphens, collapse whitespace.
    Returns normalized string + index map back to the original (so evidence stays verbatim)."""
    out: list[str] = []
    idx: list[int] = []
    prev_space = False
    for i, ch in enumerate(text):
        if ch in _INVIS:
            continue
        if ch in "-‐‑" and out and out[-1].isalpha() and i + 1 < len(text) and text[i + 1].isalpha():
            continue
        if ch.isspace():
            if out and not prev_space:
                out.append(" "); idx.append(i)
            prev_space = True
            continue
        prev_space = False
        out.append(ch.lower()); idx.append(i)
    return "".join(out), idx


def _span(text: str, idx: list[int], s: int, e: int) -> str:
    return text[idx[s]: idx[e - 1] + 1]


def _find_terms(text: str, terms: list[str]) -> str | None:
    norm, idx = normalize(text)
    for t in terms:
        tn, _ = normalize(t)
        m = re.search(r"(?<![a-z0-9])" + re.escape(tn) + r"(?![a-z0-9])", norm)
        if m:
            return _span(text, idx, m.start(), m.end())
    return None


def _find_regex(text: str, pattern: str):
    norm, idx = normalize(text)
    m = re.search(pattern, norm)
    return (m, _span(text, idx, m.start(), m.end())) if m else (None, None)


def _res(rule: Rule, failed: bool, evidence: str | None = None, reason: str = "") -> RuleResult:
    return RuleResult(rule_id=rule.id, verdict="fail" if failed else "pass", confidence=1.0,
                      evidence=evidence if failed else None,
                      reason=reason if failed else "no violation found", source="code")


def check_banned_terms(rule: Rule, ad: AdInput) -> RuleResult:
    ev = _find_terms(ad.text(), rule.params.get("terms", []))
    return _res(rule, ev is not None, ev, f"banned term: {ev!r}")


def check_competitor(rule: Rule, ad: AdInput) -> RuleResult:
    text = ad.text()
    idx = [i for i, c in enumerate(text) if c.isalnum()]
    squashed = "".join(text[i].lower() for i in idx)
    for name in rule.params.get("names", []):
        n = "".join(c.lower() for c in name if c.isalnum())
        pos = squashed.find(n)
        if n and pos >= 0:
            ev = text[idx[pos]: idx[pos + len(n) - 1] + 1]
            return _res(rule, True, ev, f"competitor mentioned: {name}")
    return _res(rule, False)


def check_max_length(rule: Rule, ad: AdInput) -> RuleResult:
    for field, limit in rule.params.get("fields", {}).items():
        val = getattr(ad, field)
        if len(val) > limit:
            return _res(rule, True, val, f"{field} is {len(val)} chars (limit {limit})")
    return _res(rule, False)


def check_regex_forbid(rule: Rule, ad: AdInput) -> RuleResult:
    mx = rule.params.get("max_value")
    for pat in rule.params.get("patterns", []):
        norm, idx = normalize(ad.text())
        for m in re.finditer(pat, norm):
            if mx is None or (m.groups() and float(m.group(1)) > mx):
                return _res(rule, True, _span(ad.text(), idx, m.start(), m.end()),
                            f"pattern violation (max {mx})")
    return _res(rule, False)


def check_required_text_if(rule: Rule, ad: AdInput) -> RuleResult:
    m, ev = _find_regex(ad.text(), rule.params["trigger_regex"])
    if not m:
        return _res(rule, False)
    req = rule.params.get("required_text")
    if req and normalize(req)[0] not in normalize(ad.text())[0]:
        return _res(rule, True, ev, f"requires text {req!r}")
    flag = rule.params.get("allowed_if")
    if flag and not getattr(ad, flag):
        return _res(rule, True, ev, f"only allowed when {flag} is true")
    return _res(rule, False)


_DISPATCH = {"banned_terms": check_banned_terms, "competitor_mention": check_competitor,
             "max_length": check_max_length, "regex_forbid": check_regex_forbid,
             "required_text_if": check_required_text_if}


def run_checks(ad: AdInput, rules: list[Rule]) -> list[RuleResult]:
    return [_DISPATCH[r.check](r, ad) for r in rules if r.check in _DISPATCH]
