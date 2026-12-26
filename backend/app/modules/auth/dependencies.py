"""Dependencias de autenticación y autorización basadas en la cookie de sesión."""

import uuid
from typing import Annotated

from fastapi import Depends, Request, status
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.db import get_db
from app.core.errors import AppError
from app.core.security import decode_access_token
from app.modules.users import service as users_service
from app.modules.users.models import User

DbSession = Annotated[Session, Depends(get_db)]


def _invalid_session() -> AppError:
    return AppError(
        status.HTTP_401_UNAUTHORIZED,
        "invalid_session",
        "Sesión no válida o expirada. Inicia sesión de nuevo.",
    )


def get_current_user(request: Request, db: DbSession) -> User:
    """Lee la cookie HttpOnly y devuelve el usuario activo o lanza 401."""
    settings = get_settings()
    token = request.cookies.get(settings.cookie_name)
    if not token:
        raise AppError(
            status.HTTP_401_UNAUTHORIZED,
            "unauthenticated",
            "Inicia sesión para continuar.",
        )
    subject = decode_access_token(token)
    if subject is None:
        raise _invalid_session()
    try:
        user_id = uuid.UUID(subject)
    except ValueError:
        raise _invalid_session() from None
    user = users_service.get_user_by_id(db, user_id)
    if user is None or not user.is_active:
        raise _invalid_session()
    return user


def require_admin(user: Annotated[User, Depends(get_current_user)]) -> User:
    """Exige el rol admin (primer usuario registrado)."""
    if not user.is_admin:
        raise AppError(
            status.HTTP_403_FORBIDDEN,
            "admin_required",
            "Esta acción requiere ser administrador de la instancia.",
        )
    return user


CurrentUser = Annotated[User, Depends(get_current_user)]
AdminUser = Annotated[User, Depends(require_admin)]
