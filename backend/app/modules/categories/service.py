"""Reglas de negocio de categorías de ingresos."""

import uuid
from datetime import UTC, datetime

from fastapi import status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.modules.categories import repository
from app.modules.categories.models import Category
from app.modules.categories.schemas import (
    CategoryCreate,
    CategoryListResponse,
    CategoryRead,
    CategoryUpdate,
)

MAX_CATEGORY_NAME_LENGTH = 40


def _utcnow() -> datetime:
    return datetime.now(UTC)


def _to_read(category: Category, payment_count: int) -> CategoryRead:
    return CategoryRead(
        id=category.id,
        name=category.name,
        is_system=category.user_id is None,
        is_active=category.is_active,
        payment_count=payment_count,
        created_at=category.created_at,
        updated_at=category.updated_at,
    )


def _normalize_name(raw: str) -> str:
    name = " ".join(raw.split())
    if not name or len(name) > MAX_CATEGORY_NAME_LENGTH:
        raise AppError(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            "invalid_category_name",
            "El nombre de la categoría debe tener entre 1 y 40 caracteres.",
        )
    return name


def _ensure_name_available(
    db: Session,
    user_id: uuid.UUID,
    name: str,
    *,
    exclude_id: uuid.UUID | None = None,
) -> None:
    match = repository.find_visible_name_match(
        db,
        user_id,
        name.lower(),
        exclude_id=exclude_id,
    )
    if match is not None:
        raise AppError(
            status.HTTP_409_CONFLICT,
            "category_exists",
            "Ya existe una categoría con ese nombre.",
        )


def _commit_or_conflict(db: Session) -> None:
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise AppError(
            status.HTTP_409_CONFLICT,
            "category_exists",
            "Ya existe una categoría con ese nombre.",
        ) from None


def list_categories(
    db: Session,
    user_id: uuid.UUID,
    *,
    include_inactive: bool = False,
) -> CategoryListResponse:
    categories = repository.list_visible_categories(
        db,
        user_id,
        include_inactive=include_inactive,
    )
    counts = repository.count_payments_by_category(db, user_id)
    return CategoryListResponse(
        items=[_to_read(category, counts.get(category.id, 0)) for category in categories]
    )


def create_category(db: Session, user_id: uuid.UUID, data: CategoryCreate) -> CategoryRead:
    name = _normalize_name(data.name)
    _ensure_name_available(db, user_id, name)
    category = Category(user_id=user_id, name=name, is_active=True)
    repository.add_category(db, category)
    _commit_or_conflict(db)
    db.refresh(category)
    return _to_read(category, 0)


def _get_own_editable_category(
    db: Session,
    user_id: uuid.UUID,
    category_id: uuid.UUID,
) -> Category:
    category = repository.get_visible_by_id(db, user_id, category_id)
    if category is None:
        raise AppError(
            status.HTTP_404_NOT_FOUND,
            "category_not_found",
            "Categoría no encontrada.",
        )
    if category.user_id is None:
        raise AppError(
            status.HTTP_403_FORBIDDEN,
            "system_category",
            "Las categorías del sistema no se pueden modificar.",
        )
    return category


def update_category(
    db: Session,
    user_id: uuid.UUID,
    category_id: uuid.UUID,
    data: CategoryUpdate,
) -> CategoryRead:
    category = _get_own_editable_category(db, user_id, category_id)
    name = _normalize_name(data.name)
    _ensure_name_available(db, user_id, name, exclude_id=category.id)
    category.name = name
    category.updated_at = _utcnow()
    _commit_or_conflict(db)
    db.refresh(category)
    payment_count = repository.count_payments_for_category(db, category.id)
    return _to_read(category, payment_count)


def delete_category(db: Session, user_id: uuid.UUID, category_id: uuid.UUID) -> None:
    category = _get_own_editable_category(db, user_id, category_id)
    if repository.count_payments_for_category(db, category.id) > 0:
        # Conserva la categoría para no perder la clasificación histórica.
        category.is_active = False
        category.updated_at = _utcnow()
    else:
        db.delete(category)
    db.commit()


def validate_category_for_payment(
    db: Session,
    *,
    user_id: uuid.UUID,
    category_id: uuid.UUID,
    allow_inactive_id: uuid.UUID | None = None,
) -> Category:
    """Valida que la categoría sea visible y activa (o la ya asignada al ingreso)."""
    category = repository.get_visible_by_id(db, user_id, category_id)
    if category is None or (not category.is_active and category.id != allow_inactive_id):
        raise AppError(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            "invalid_category",
            "La categoría seleccionada no es válida.",
        )
    return category
