"""Acceso a datos de importaciones, filas y pagos candidatos a duplicado."""

import uuid
from collections.abc import Collection
from datetime import date, datetime

from sqlalchemy import func, select, update
from sqlalchemy.orm import Session, selectinload

from app.modules.imports.models import Import, ImportRow
from app.modules.payments.models import Payment

ImportCandidate = tuple[uuid.UUID, date, int, str | None]


def get_owned_import(
    db: Session,
    user_id: uuid.UUID,
    import_id: uuid.UUID,
    *,
    for_update: bool = False,
) -> Import | None:
    stmt = (
        select(Import)
        .options(selectinload(Import.rows))
        .where(Import.id == import_id, Import.user_id == user_id)
    )
    if for_update:
        stmt = stmt.with_for_update()
    return db.scalar(stmt)


def add_import(db: Session, import_record: Import) -> None:
    db.add(import_record)


def add_rows(db: Session, rows: list[ImportRow]) -> None:
    db.add_all(rows)


def add_payments(db: Session, payments: list[Payment]) -> None:
    db.add_all(payments)


def list_owned_imports(
    db: Session,
    user_id: uuid.UUID,
    *,
    limit: int,
    offset: int,
) -> list[Import]:
    stmt = (
        select(Import)
        .where(Import.user_id == user_id)
        .order_by(Import.created_at.desc(), Import.id.desc())
        .limit(limit)
        .offset(offset)
    )
    return list(db.scalars(stmt).all())


def count_owned_imports(db: Session, user_id: uuid.UUID) -> int:
    total = db.scalar(select(func.count()).select_from(Import).where(Import.user_id == user_id))
    return int(total or 0)


def status_counts_for_imports(
    db: Session,
    import_ids: Collection[uuid.UUID],
) -> dict[uuid.UUID, dict[str, int]]:
    """Cuenta filas por estado para varias importaciones en una sola consulta."""
    if not import_ids:
        return {}
    stmt = (
        select(ImportRow.import_id, ImportRow.status, func.count())
        .where(ImportRow.import_id.in_(import_ids))
        .group_by(ImportRow.import_id, ImportRow.status)
    )
    result: dict[uuid.UUID, dict[str, int]] = {}
    for import_id, status, count in db.execute(stmt).all():
        result.setdefault(import_id, {})[str(status)] = int(count)
    return result


def list_rows(
    db: Session,
    import_id: uuid.UUID,
    *,
    status: str | None,
    limit: int,
    offset: int,
) -> tuple[list[ImportRow], int]:
    conditions = [ImportRow.import_id == import_id]
    if status is not None:
        conditions.append(ImportRow.status == status)
    items = list(
        db.scalars(
            select(ImportRow)
            .where(*conditions)
            .order_by(ImportRow.row_number.asc(), ImportRow.id.asc())
            .limit(limit)
            .offset(offset)
        ).all()
    )
    total = db.scalar(select(func.count()).select_from(ImportRow).where(*conditions))
    return items, int(total or 0)


def category_names(
    db: Session,
    category_ids: Collection[uuid.UUID],
) -> dict[uuid.UUID, str]:
    if not category_ids:
        return {}
    from app.modules.categories.models import Category

    rows = db.execute(select(Category.id, Category.name).where(Category.id.in_(category_ids))).all()
    return {category_id: str(name) for category_id, name in rows}


def payments_for_duplicate_check(
    db: Session,
    user_id: uuid.UUID,
    dates: Collection[date],
) -> list[ImportCandidate]:
    if not dates:
        return []
    stmt = (
        select(Payment.id, Payment.paid_on, Payment.amount_cents, Payment.description)
        .where(Payment.user_id == user_id, Payment.paid_on.in_(dates))
        .order_by(Payment.created_at.asc(), Payment.id.asc())
    )
    return [
        (payment_id, paid_on, int(amount_cents), description)
        for payment_id, paid_on, amount_cents, description in db.execute(stmt).all()
    ]


def expire_drafts(db: Session, user_id: uuid.UUID, now: datetime) -> bool:
    result = db.execute(
        update(Import)
        .where(
            Import.user_id == user_id,
            Import.status == "draft",
            Import.expires_at <= now,
        )
        .values(status="discarded")
    )
    expired = bool(getattr(result, "rowcount", 0))
    if expired:
        db.commit()
    return expired
