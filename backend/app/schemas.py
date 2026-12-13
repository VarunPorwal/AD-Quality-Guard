from typing import Literal
from pydantic import BaseModel, Field

Verdict = Literal["pass", "fail", "unsure"]


class RuleExample(BaseModel):
    text: str
    label: Literal["pass", "fail"]
    note: str | None = None


class Rule(BaseModel):
    id: str
    title: str
    kind: Literal["hard", "soft", "visual"]
    check: Literal["banned_terms", "required_text_if", "max_length", "regex_forbid",
                   "claims_allowlist", "competitor_mention", "llm_rubric", "vision_rubric"]
    params: dict = Field(default_factory=dict)
    rubric: str | None = None
    severity: Literal["block", "warn"] = "block"
    examples: list[RuleExample] = Field(default_factory=list)
    source_sentence: str | None = None


class AdInput(BaseModel):
    headline: str
    primary_text: str
    cta: str
    has_promo: bool = False
    image_ref: str | None = None

    def text(self) -> str:
        return "\n".join([self.headline, self.primary_text, self.cta])


class RuleResult(BaseModel):
    rule_id: str
    verdict: Verdict
    confidence: float = 1.0
    evidence: str | None = None
    reason: str = ""
    model: str | None = None
    source: Literal["code", "fast", "strong"] = "code"


# ---- structured outputs requested from the LLM (kept flat for provider schemas) ----
class JudgedRule(BaseModel):
    rule_id: str
    verdict: Verdict
    confidence: float
    evidence: str | None = None
    reason: str = ""


class JudgedClaim(BaseModel):
    verbatim: str
    normalized: str


class TextJudgeOut(BaseModel):
    rules: list[JudgedRule]
    claims: list[JudgedClaim] = Field(default_factory=list)


class VisionJudgeOut(BaseModel):
    rules: list[JudgedRule]


class RewriteOut(BaseModel):
    headline: str
    primary_text: str
    cta: str
    change_note: str


class CompiledRule(BaseModel):
    id: str
    title: str
    kind: Literal["hard", "soft", "visual"]
    check: str
    params_json: str = "{}"  # JSON string keeps the provider schema flat
    rubric: str | None = None
    severity: Literal["block", "warn"] = "block"
    source_sentence: str
    pass_example: str
    fail_example: str


class CompileOut(BaseModel):
    rules: list[CompiledRule]


class WeeklyOut(BaseModel):
    summary: str
