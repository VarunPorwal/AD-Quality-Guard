from pathlib import Path
from app.core.config import Settings
from app.schemas import Rule


class StaticDeps:
    """In-memory rulebook + images (eval runs, tests). Thread-safe (read-only)."""
    def __init__(self, rules: list[Rule], claims: list[dict], images: dict[str, bytes] | None = None):
        self.rules, self.claims, self.images = rules, claims, images or {}

    def load_rulebook(self, version):
        return self.rules, self.claims

    def load_image(self, ref):
        return self.images.get(ref)


def read_seed_image(s: Settings, name: str) -> bytes | None:
    p = (Path(s.seed_dir) / "images" / name).resolve()
    return p.read_bytes() if p.is_file() and str(p).startswith(str((Path(s.seed_dir) / "images").resolve())) else None
