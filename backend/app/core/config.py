import json
from functools import lru_cache
from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT = Path(__file__).resolve().parents[3]  # repo root


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")
    database_url: str = "sqlite:///./aqg.db"
    database_url_unpooled: str = ""  # Neon direct connection, used for the LangGraph checkpointer
    llm_provider: str = "mock"  # mock | gemini
    google_api_key: str = ""
    model_fast: str = "mock-fast"
    model_strong: str = "mock-strong"
    # USD per 1M tokens: {"model": [input, output]}
    model_prices: dict = {"mock-fast": [0.10, 0.40], "mock-strong": [1.25, 5.00],
                          "gemini-2.5-flash": [0.30, 2.50], "gemini-2.5-pro": [1.25, 10.0],
                          # approximate list prices; verify against current Google pricing
                          "gemini-3.1-flash-lite": [0.10, 0.40], "gemini-3-flash-preview": [0.50, 3.00]}
    llm_max_attempts: int = 3
    llm_retry_max_wait: float = 8
    max_rewrites: int = 2
    max_cost_per_review_usd: float = 0.05
    llm_timeout_s: int = 30
    review_timeout_s: int = 120
    conf_threshold_strong: float = 0.75
    conf_threshold_fail: float = 0.7
    cassette_mode: str = "off"  # off | record | replay
    cassette_path: str = str(ROOT / "seed" / "cassettes.json")
    auth_secret: str = "dev-secret-change-me"
    seed_dir: str = str(ROOT / "seed")
    prompts_dir: str = str(ROOT / "prompts")
    langfuse_public_key: str = ""
    eval_concurrency: int = 5
    # integrations (all optional; each is off until its settings are present)
    app_url: str = "https://ad-quality-guard.vercel.app"
    slack_bot_token: str = ""
    slack_signing_secret: str = ""
    slack_channel_id: str = ""
    google_sheet_id: str = ""
    google_service_account_file: str = "/etc/secrets/google-service-account.json"
    google_service_account_json: str = ""  # alternative to the file: the key file's contents
    sheets_poll_seconds: int = 20


@lru_cache
def get_settings() -> Settings:
    return Settings()
