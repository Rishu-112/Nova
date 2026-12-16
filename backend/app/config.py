"""Runtime configuration loaded from environment variables (never hard-code secrets)."""
from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_env: str = "development"
    # Comma-separated list of allowed browser origins.
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    # AI provider: "gemini" | "openai" | "demo". "auto" picks the first configured key.
    ai_provider: str = "auto"
    gemini_api_key: str = ""
    gemini_model: str = "gemini-2.5-flash"
    openai_api_key: str = ""
    openai_model: str = "gpt-4o-mini"
    ai_timeout_seconds: float = 25.0
    ai_max_output_tokens: int = 1200
    ai_max_retries: int = 2

    # Supabase (used only to verify user access tokens; the service role key is optional).
    supabase_url: str = ""
    supabase_anon_key: str = ""

    # Usage limits
    guest_daily_ai_requests: int = 40
    user_daily_ai_requests: int = 300
    global_daily_ai_requests: int = 5000
    requests_per_minute: int = 40
    max_upload_mb: int = 5

    @property
    def origins(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def resolved_provider(self) -> str:
        p = self.ai_provider.lower()
        if p == "auto":
            if self.gemini_api_key:
                return "gemini"
            if self.openai_api_key:
                return "openai"
            return "demo"
        if p == "gemini" and not self.gemini_api_key:
            return "demo"
        if p == "openai" and not self.openai_api_key:
            return "demo"
        return p


@lru_cache
def get_settings() -> Settings:
    return Settings()
