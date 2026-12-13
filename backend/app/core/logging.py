import json, logging, re


class JsonFormatter(logging.Formatter):
    def format(self, r):
        d = {"level": r.levelname, "msg": re.sub(r"(key|token)=\S+", r"\1=***", r.getMessage()), "logger": r.name}
        d.update({k: v for k, v in r.__dict__.items() if k in ("task", "model", "cost_usd", "latency_ms", "review_id")})
        return json.dumps(d)


def setup():
    h = logging.StreamHandler(); h.setFormatter(JsonFormatter())
    logging.basicConfig(level=logging.INFO, handlers=[h], force=True)
