"""LLM router: retries, structured-output repair, caching, cost, tracing."""
import hashlib, logging, time
from dataclasses import dataclass
from pydantic import ValidationError
from tenacity import retry, retry_if_exception_type, stop_after_attempt, wait_random_exponential
from app.core.config import Settings
from app.llm.provider import Provider, TransientLLMError, Usage

log = logging.getLogger("aqg.llm")


@dataclass
class CallResult:
    parsed: object
    usage: Usage
    cost_usd: float
    model: str
    cached: bool
    latency_ms: int


class LLMRouter:
    def __init__(self, provider: Provider, s: Settings):
        self.p, self.s, self.cache = provider, s, {}

    def model_for(self, tier: str) -> str:
        return self.s.model_strong if tier == "strong" else self.s.model_fast

    def cost(self, model: str, u: Usage) -> float:
        pin, pout = self.s.model_prices.get(model, [0, 0])
        return (u.input_tokens * pin + u.output_tokens * pout) / 1e6

    def call(self, *, task: str, tier: str, schema, system: str, user: str, payload: dict,
             image: bytes | None = None) -> CallResult:
        model = self.model_for(tier)
        key = hashlib.sha256(f"{task}|{model}|{system}|{user}".encode() + (image or b"")).hexdigest()
        if key in self.cache:
            parsed, usage = self.cache[key]
            return CallResult(parsed, usage, 0.0, model, True, 0)
        t0 = time.time()

        @retry(retry=retry_if_exception_type(TransientLLMError), stop=stop_after_attempt(self.s.llm_max_attempts),
               wait=wait_random_exponential(multiplier=0.5, max=self.s.llm_retry_max_wait), reraise=True)
        def once(u: str):
            return self.p.judge(task=f"{task}_{tier}" if task == "text" else task, model=model, schema=schema,
                                system=system, user=u, payload=payload, image=image)
        try:
            parsed, usage = once(user)
        except ValidationError as e:  # one repair retry with the validation error appended
            parsed, usage = once(user + f"\n\nYour previous output was invalid: {e}. Return valid JSON only.")
        self.cache[key] = (parsed, usage)
        lat = int((time.time() - t0) * 1000)
        c = self.cost(model, usage)
        log.info("llm_call", extra={"task": task, "model": model, "cost_usd": c, "latency_ms": lat})
        return CallResult(parsed, usage, c, model, False, lat)
