import json, os
from pathlib import Path
import pytest
os.environ.setdefault("DATABASE_URL", "sqlite://")
from app.core.config import ROOT, get_settings
from app.schemas import Rule

@pytest.fixture(scope="session")
def rules():
    return [Rule(**r) for r in json.loads((ROOT / "seed/rulebook_v1.json").read_text())]

@pytest.fixture(scope="session")
def claims():
    return json.loads((ROOT / "seed/claims.json").read_text())
