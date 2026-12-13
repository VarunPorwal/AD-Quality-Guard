PY=backend/.venv/bin/python
.PHONY: install dev test eval seed images up
install:
	cd backend && uv venv --python 3.12 && uv pip install -p .venv/bin/python -e ".[dev]"
	cd frontend && npm install
images:
	python3 seed/make_images.py
dev:
	cd backend && .venv/bin/uvicorn app.main:app --reload --port 8000
test:
	cd backend && .venv/bin/pytest -q
eval:
	cd backend && .venv/bin/python -m app.evals.cli
seed:  # tables + seed data are created automatically on startup
	cd backend && .venv/bin/python -c "from app.main import Ctx; from app.core.config import get_settings; Ctx(get_settings())"
up:
	docker compose up --build
