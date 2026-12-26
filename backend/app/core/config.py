"""Configuración de la aplicación cargada desde variables de entorno."""

from functools import lru_cache
from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Variables de entorno de PagOs API.

    Se leen, en orden de prioridad: variables de entorno del proceso y luego
    archivos `.env` en la raíz del repositorio o en `backend/`.
    """

    model_config = SettingsConfigDict(
        env_file=("../.env", ".env"),
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    app_name: str = "PagOs API"
    environment: Literal["development", "test", "production"] = "development"
    log_level: str = "INFO"
    database_url: str = "postgresql+psycopg://pagos:pagos@localhost:5432/pagos"
    frontend_origin: str = "http://localhost:5173"


@lru_cache
def get_settings() -> Settings:
    """Devuelve la configuración (cacheada por proceso)."""
    return Settings()
