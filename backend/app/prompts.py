from functools import lru_cache
from pathlib import Path
from app.core.config import get_settings


@lru_cache
def load(name: str) -> tuple[int, str]:
    raw = (Path(get_settings().prompts_dir) / f"{name}.md").read_text()
    head, body = raw.split("\n", 1)
    return int(head.split(":")[1]), body.strip()


def prompt_version() -> str:
    return "-".join(f"{n}{load(n)[0]}" for n in ("text_judge", "vision_judge", "rewrite", "compiler"))
