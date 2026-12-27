"""Endpoints autenticados de categorías de ingresos."""

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.modules.auth.dependencies import CurrentUser
from app.modules.categories import service
from app.modules.categories.schemas import (
    CategoryCreate,
    CategoryListResponse,
    CategoryRead,
    CategoryUpdate,
)

router = APIRouter(prefix="/categories", tags=["categories"])
DbSession = Annotated[Session, Depends(get_db)]


@router.get("", response_model=CategoryListResponse)
def list_categories(
    user: CurrentUser,
    db: DbSession,
    include_inactive: bool = False,
) -> CategoryListResponse:
    return service.list_categories(db, user.id, include_inactive=include_inactive)


@router.post("", response_model=CategoryRead, status_code=status.HTTP_201_CREATED)
def create_category(
    payload: CategoryCreate,
    user: CurrentUser,
    db: DbSession,
) -> CategoryRead:
    return service.create_category(db, user.id, payload)


@router.patch("/{category_id}", response_model=CategoryRead)
def update_category(
    category_id: uuid.UUID,
    payload: CategoryUpdate,
    user: CurrentUser,
    db: DbSession,
) -> CategoryRead:
    return service.update_category(db, user.id, category_id, payload)


@router.delete("/{category_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_category(
    category_id: uuid.UUID,
    user: CurrentUser,
    db: DbSession,
) -> None:
    service.delete_category(db, user.id, category_id)
