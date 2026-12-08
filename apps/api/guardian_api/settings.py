"""Environment-backed settings for the Guardian API.

Secrets are read from the environment only and are never logged or committed.
"""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path
from typing import Annotated, Literal

from pydantic import Field, SecretStr, field_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict

Mode = Literal["replay", "testnet", "live"]
Enforcement = Literal["off", "suggest", "auto"]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
        populate_by_name=True,
    )

    mode: Mode = Field(default="replay", validation_alias="GUARDIAN_MODE")
    enforcement: Enforcement = Field(default="suggest", validation_alias="ENFORCEMENT")
    db_path: Path = Field(default=Path("data/guardian.db"), validation_alias="GUARDIAN_DB_PATH")
    cors_origins: Annotated[list[str], NoDecode] = Field(
        default_factory=lambda: ["http://localhost:5173", "http://localhost:8080"],
        validation_alias="GUARDIAN_CORS_ORIGINS",
    )
    anthropic_api_key: SecretStr | None = Field(default=None, validation_alias="ANTHROPIC_API_KEY")
    delta_api_key: SecretStr | None = Field(default=None, validation_alias="DELTA_API_KEY")
    delta_api_secret: SecretStr | None = Field(default=None, validation_alias="DELTA_API_SECRET")
    gate_secret: SecretStr | None = Field(default=None, validation_alias="GUARDIAN_GATE_SECRET")

    @field_validator(
        "anthropic_api_key",
        "delta_api_key",
        "delta_api_secret",
        "gate_secret",
        mode="before",
    )
    @classmethod
    def _blank_secret_is_none(cls, value: object) -> object:
        if isinstance(value, str) and not value.strip():
            return None
        return value

    @field_validator("cors_origins", mode="before")
    @classmethod
    def _split_origins(cls, value: object) -> object:
        if isinstance(value, str):
            return [item.strip() for item in value.split(",") if item.strip()]
        return value


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Return the process settings. Cached; tests construct Settings directly."""
    return Settings()
