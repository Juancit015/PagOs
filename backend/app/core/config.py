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

    # Sesión y seguridad
    jwt_secret: str = "dev-only-cambia-este-secreto-en-tu-.env"
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 10080
    cookie_name: str = "pagos_session"
    cookie_secure: bool = False

    # Rate limit (en memoria, por proceso)
    auth_rate_limit_window_seconds: int = 300
    login_max_attempts: int = 5
    register_max_attempts: int = 5
    change_password_max_attempts: int = 5

    # Archivos
    upload_dir: str = "./uploads"
    max_avatar_bytes: int = 2 * 1024 * 1024

    # Importaciones CSV/XLSX
    max_import_bytes: int = 2 * 1024 * 1024
    max_import_rows: int = 5000
    max_import_columns: int = 50
    import_draft_ttl_hours: int = 24
    max_import_uncompressed_bytes: int = 50 * 1024 * 1024

    # IA (se usará desde la Etapa 6)
    ai_request_timeout_seconds: int = 60
    pagos_encryption_key: str = ""


@lru_cache
def get_settings() -> Settings:
    """Devuelve la configuración (cacheada por proceso)."""
    return Settings()
