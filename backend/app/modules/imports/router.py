"""Endpoints autenticados de importaciones CSV/XLSX."""

import uuid
from typing import Annotated

from fastapi import APIRouter, Body, Depends, File, Query, UploadFile, status
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.db import get_db
from app.core.errors import AppError
from app.modules.auth.dependencies import CurrentUser
from app.modules.imports import service
from app.modules.imports.schemas import (
    ImportConfirmRequest,
    ImportDetail,
    ImportListResponse,
    ImportMappingUpdate,
    ImportRowsResponse,
    ImportRowStatus,
)

router = APIRouter(prefix="/imports", tags=["imports"])
DbSession = Annotated[Session, Depends(get_db)]


@router.post("", response_model=ImportDetail, status_code=status.HTTP_201_CREATED)
async def create_import(
    user: CurrentUser,
    db: DbSession,
    file: Annotated[UploadFile, File(description="Archivo CSV o XLSX")],
) -> ImportDetail:
    settings = get_settings()
    data = await file.read(settings.max_import_bytes + 1)
    if len(data) > settings.max_import_bytes:
        max_mb = settings.max_import_bytes // (1024 * 1024)
        raise AppError(
            status.HTTP_413_CONTENT_TOO_LARGE,
            "file_too_large",
            f"El archivo supera el máximo permitido ({max_mb} MB).",
        )
    return service.create_import(db, user, filename=file.filename, data=data)


@router.get("", response_model=ImportListResponse)
def list_imports(
    user: CurrentUser,
    db: DbSession,
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> ImportListResponse:
    return service.list_imports(db, user, limit=limit, offset=offset)


@router.get("/{import_id}", response_model=ImportDetail)
def get_import(
    import_id: uuid.UUID,
    user: CurrentUser,
    db: DbSession,
) -> ImportDetail:
    return service.get_import(db, user, import_id)


@router.get("/{import_id}/rows", response_model=ImportRowsResponse)
def get_rows(
    import_id: uuid.UUID,
    user: CurrentUser,
    db: DbSession,
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
    offset: Annotated[int, Query(ge=0)] = 0,
    row_status: Annotated[ImportRowStatus | None, Query(alias="status")] = None,
) -> ImportRowsResponse:
    return service.get_rows(
        db,
        user,
        import_id,
        limit=limit,
        offset=offset,
        status_filter=row_status,
    )


@router.put("/{import_id}/mapping", response_model=ImportDetail)
def update_mapping(
    import_id: uuid.UUID,
    payload: ImportMappingUpdate,
    user: CurrentUser,
    db: DbSession,
) -> ImportDetail:
    return service.update_mapping(db, user, import_id, payload)


@router.post("/{import_id}/confirm", response_model=ImportDetail)
def confirm_import(
    import_id: uuid.UUID,
    user: CurrentUser,
    db: DbSession,
    payload: Annotated[ImportConfirmRequest | None, Body()] = None,
) -> ImportDetail:
    return service.confirm_import(
        db,
        user,
        import_id,
        skip_duplicates=payload.skip_duplicates if payload is not None else None,
    )


@router.delete("/{import_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_import(
    import_id: uuid.UUID,
    user: CurrentUser,
    db: DbSession,
) -> None:
    service.delete_import(db, user, import_id)
