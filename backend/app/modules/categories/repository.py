"""Acceso a datos de categorías de ingresos."""

import uuid

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.modules.categories.models import Category
from app.modules.payments.models import Payment


def list_visible_categories(
    db: Session,
    user_id: uuid.UUID,
    *,
    include_inactive: bool,
) -> list[Category]:
    """Categorías del sistema y propias; solo activas salvo `include_inactive`."""
    visibility = or_(Category.user_id.is_(None), Category.user_id == user_id)
    stmt = select(Category).where(visibility)
    if not include_inactive:
        stmt = stmt.where(Category.is_active.is_(True))
    stmt = stmt.order_by(
        Category.user_id.is_not(None),
        func.lower(Category.name),
        Category.name,
        Category.id,
    )
    return list(db.scalars(stmt).all())


def count_payments_by_category(db: Session, user_id: uuid.UUID) -> dict[uuid.UUID, int]:
    """Cantidad de ingresos del usuario por categoría en una sola consulta."""
    stmt = (
        select(Payment.category_id, func.count())
        .where(Payment.user_id == user_id, Payment.category_id.is_not(None))
        .group_by(Payment.category_id)
    )
    counts: dict[uuid.UUID, int] = {}
    for category_id, total in db.execute(stmt).all():
        if category_id is not None:
            counts[category_id] = int(total)
    return counts


def get_visible_by_id(db: Session, user_id: uuid.UUID, category_id: uuid.UUID) -> Category | None:
    """Devuelve una categoría del sistema o del usuario; nunca una ajena."""
    return db.scalar(
        select(Category).where(
            Category.id == category_id,
            or_(Category.user_id.is_(None), Category.user_id == user_id),
        )
    )


def find_visible_name_match(
    db: Session,
    user_id: uuid.UUID,
    lowered_name: str,
    *,
    exclude_id: uuid.UUID | None = None,
) -> Category | None:
    """Busca una categoría visible con el mismo nombre sin distinguir mayúsculas."""
    stmt = select(Category).where(
        or_(Category.user_id.is_(None), Category.user_id == user_id),
        func.lower(Category.name) == lowered_name,
    )
    if exclude_id is not None:
        stmt = stmt.where(Category.id != exclude_id)
    return db.scalar(stmt.limit(1))


def count_payments_for_category(db: Session, category_id: uuid.UUID) -> int:
    total = db.scalar(
        select(func.count()).select_from(Payment).where(Payment.category_id == category_id)
    )
    return int(total or 0)


def add_category(db: Session, category: Category) -> None:
    db.add(category)
