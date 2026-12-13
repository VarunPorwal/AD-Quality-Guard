FROM python:3.12-slim
WORKDIR /repo
COPY backend/pyproject.toml backend/pyproject.toml
RUN pip install --no-cache-dir "psycopg-pool>=3.2" -e backend
COPY backend backend
COPY prompts prompts
COPY seed seed
WORKDIR /repo/backend
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
