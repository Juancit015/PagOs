"""Endpoints del perfil: lectura, edición y avatar del usuario autenticado."""

from typing import Annotated

from fastapi import APIRouter, Depends, File, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.db import get_db
from app.core.errors import AppError
from app.modules.auth.dependencies import CurrentUser
from app.modules.users import service
from app.modules.users.schemas import ProfileRead, ProfileUpdate

router = APIRouter(prefix="/profile", tags=["profile"])
DbSession = Annotated[Session, Depends(get_db)]


@router.get("", response_model=ProfileRead)
def read_profile(user: CurrentUser, db: DbSession) -> ProfileRead:
    return service.get_profile(db, user)


@router.patch("", response_model=ProfileRead)
def update_profile(
    payload: ProfileUpdate,
    user: CurrentUser,
    db: DbSession,
) -> ProfileRead:
    return service.update_profile(db, user, payload)


@router.put("/avatar", response_model=ProfileRead)
async def upload_avatar(
    file: Annotated[UploadFile, File(description="Imagen JPEG, PNG o WebP")],
    user: CurrentUser,
    db: DbSession,
) -> ProfileRead:
    settings = get_settings()
    data = await file.read(settings.max_avatar_bytes + 1)
    if len(data) > settings.max_avatar_bytes:
        max_mb = settings.max_avatar_bytes // (1024 * 1024)
        raise AppError(
            status.HTTP_413_CONTENT_TOO_LARGE,
            "file_too_large",
            f"La foto supera el máximo permitido ({max_mb} MB).",
        )
    return service.set_avatar(db, user, data)


@router.delete("/avatar", status_code=status.HTTP_204_NO_CONTENT)
def delete_avatar(user: CurrentUser, db: DbSession) -> None:
    service.delete_avatar(db, user)


@router.get("/avatar")
def get_avatar(user: CurrentUser, db: DbSession) -> FileResponse:
    path = service.get_avatar_path(db, user)
    return FileResponse(
        path,
        media_type="image/webp",
        headers={"Cache-Control": "no-cache"},
    )
