"""Reglas de negocio de cuentas y sesión."""

from datetime import UTC, datetime

from fastapi import status
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.errors import AppError
from app.core.rate_limit import enforce_rate_limit, rate_limiter
from app.core.security import hash_password, verify_password
from app.modules.auth.schemas import ChangePasswordRequest, MeResponse, RegisterRequest
from app.modules.users import service as users_service
from app.modules.users.models import User

_FIRST_USER_LOCK_KEY = 7042019


def _normalize_username(username: str) -> str:
    return username.strip().lower()


def build_me(user: User) -> MeResponse:
    """Construye la respuesta de sesión del usuario con su perfil."""
    return MeResponse(
        id=user.id,
        username=user.username,
        is_admin=user.is_admin,
        profile=users_service.profile_to_read(user.profile),
    )


def register_user(db: Session, data: RegisterRequest, client_ip: str) -> User:
    """Registra una cuenta; el primer usuario de la instancia es admin."""
    settings = get_settings()
    username = _normalize_username(data.username)
    enforce_rate_limit(
        f"register:ip:{client_ip}",
        settings.register_max_attempts,
        settings.auth_rate_limit_window_seconds,
    )

    # Serializa registros concurrentes para decidir con seguridad quién es el primero.
    db.execute(text("SELECT pg_advisory_xact_lock(:key)"), {"key": _FIRST_USER_LOCK_KEY})

    if users_service.get_user_by_username(db, username) is not None:
        raise AppError(
            status.HTTP_409_CONFLICT,
            "username_taken",
            "Ese nombre de usuario ya está en uso.",
        )

    user = users_service.create_user_with_profile(
        db,
        username=username,
        password_hash=hash_password(data.password),
        display_name=data.display_name.strip(),
        is_admin=users_service.count_users(db) == 0,
    )
    db.commit()
    db.refresh(user)
    return user


def authenticate_user(db: Session, username: str, password: str, client_ip: str) -> User:
    """Valida credenciales con mensaje genérico para no revelar cuentas."""
    settings = get_settings()
    normalized_username = _normalize_username(username)
    enforce_rate_limit(
        f"login:ip:{client_ip}",
        settings.login_max_attempts,
        settings.auth_rate_limit_window_seconds,
    )
    enforce_rate_limit(
        f"login:username:{normalized_username}",
        settings.login_max_attempts,
        settings.auth_rate_limit_window_seconds,
    )

    user = users_service.get_user_by_username(db, normalized_username)
    if user is None or not user.is_active or not verify_password(password, user.password_hash):
        raise AppError(
            status.HTTP_401_UNAUTHORIZED,
            "invalid_credentials",
            "Credenciales inválidas.",
        )
    # Un login correcto limpia los fallos previos de esa IP/usuario.
    rate_limiter.clear(f"login:ip:{client_ip}")
    rate_limiter.clear(f"login:username:{normalized_username}")
    return user


def change_password(db: Session, user: User, data: ChangePasswordRequest) -> None:
    """Cambia la contraseña tras verificar la actual."""
    settings = get_settings()
    enforce_rate_limit(
        f"change-password:user:{user.id}",
        settings.change_password_max_attempts,
        settings.auth_rate_limit_window_seconds,
    )
    if not verify_password(data.current_password, user.password_hash):
        raise AppError(
            status.HTTP_400_BAD_REQUEST,
            "invalid_current_password",
            "La contraseña actual no es correcta.",
        )
    user.password_hash = hash_password(data.new_password)
    user.updated_at = datetime.now(UTC)
    db.commit()
    rate_limiter.clear(f"change-password:user:{user.id}")
