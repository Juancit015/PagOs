"""Acceso a datos de ingresos."""

import uuid
from dataclasses import dataclass
from datetime import date

from sqlalchemy import ColumnElement, func, select
from sqlalchemy.orm import Session, selectinload

from app.modules.categories.models import Category
from app.modules.payments.models import Payment


@dataclass(frozen=True)
class PaymentFilters:
    """Filtros combinables del listado de ingresos."""

    date_from: date | None = None
    date_to: date | None = None
    category_id: uuid.UUID | None = None
    query: str | None = None


@dataclass(frozen=True)
class DailyTotal:
    """Total diario agregado del usuario en una moneda."""

    day: date
    income_cents: int
    payment_count: int


@dataclass(frozen=True)
class CategoryTotal:
    """Total agregado por categoría (o sin categoría si `category_id` es nulo)."""

    category_id: uuid.UUID | None
    category_name: str | None
    income_cents: int
    payment_count: int


def add_payment(db: Session, payment: Payment) -> None:
    db.add(payment)


def get_owned_payment(
    db: Session,
    user_id: uuid.UUID,
    payment_id: uuid.UUID,
) -> Payment | None:
    return db.scalar(
        select(Payment)
        .options(selectinload(Payment.category))
        .where(Payment.id == payment_id, Payment.user_id == user_id)
    )


def _escape_like(value: str) -> str:
    return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def _payment_conditions(
    user_id: uuid.UUID,
    currency_code: str,
    filters: PaymentFilters,
) -> list[ColumnElement[bool]]:
    conditions: list[ColumnElement[bool]] = [
        Payment.user_id == user_id,
        Payment.currency_code == currency_code,
    ]
    if filters.date_from is not None:
        conditions.append(Payment.paid_on >= filters.date_from)
    if filters.date_to is not None:
        conditions.append(Payment.paid_on <= filters.date_to)
    if filters.category_id is not None:
        conditions.append(Payment.category_id == filters.category_id)
    if filters.query is not None:
        pattern = f"%{_escape_like(filters.query)}%"
        conditions.append(Payment.description.ilike(pattern, escape="\\"))
    return conditions


def list_payments(
    db: Session,
    user_id: uuid.UUID,
    currency_code: str,
    *,
    filters: PaymentFilters,
    sort: str,
    limit: int,
    offset: int,
) -> list[Payment]:
    stmt = (
        select(Payment)
        .options(selectinload(Payment.category))
        .where(*_payment_conditions(user_id, currency_code, filters))
    )
    if sort == "date_asc":
        stmt = stmt.order_by(Payment.paid_on.asc(), Payment.created_at.desc(), Payment.id.desc())
    elif sort == "amount_desc":
        stmt = stmt.order_by(
            Payment.amount_cents.desc(),
            Payment.paid_on.desc(),
            Payment.created_at.desc(),
            Payment.id.desc(),
        )
    elif sort == "amount_asc":
        stmt = stmt.order_by(
            Payment.amount_cents.asc(),
            Payment.paid_on.desc(),
            Payment.created_at.desc(),
            Payment.id.desc(),
        )
    else:
        stmt = stmt.order_by(
            Payment.paid_on.desc(),
            Payment.created_at.desc(),
            Payment.id.desc(),
        )
    stmt = stmt.limit(limit).offset(offset)
    return list(db.scalars(stmt).all())


def count_payments(
    db: Session,
    user_id: uuid.UUID,
    currency_code: str,
    *,
    filters: PaymentFilters,
) -> int:
    total = db.scalar(
        select(func.count())
        .select_from(Payment)
        .where(*_payment_conditions(user_id, currency_code, filters))
    )
    return int(total or 0)


def count_other_currency_payments(
    db: Session,
    user_id: uuid.UUID,
    currency_code: str,
) -> int:
    total = db.scalar(
        select(func.count())
        .select_from(Payment)
        .where(Payment.user_id == user_id, Payment.currency_code != currency_code)
    )
    return int(total or 0)


def month_totals(
    db: Session,
    user_id: uuid.UUID,
    currency_code: str,
    *,
    start: date,
    end: date,
) -> tuple[int, int]:
    row = db.execute(
        select(func.coalesce(func.sum(Payment.amount_cents), 0), func.count())
        .select_from(Payment)
        .where(
            Payment.user_id == user_id,
            Payment.currency_code == currency_code,
            Payment.paid_on.between(start, end),
        )
    ).one()
    return int(row[0] or 0), int(row[1] or 0)


def recent_payments_for_period(
    db: Session,
    user_id: uuid.UUID,
    currency_code: str,
    *,
    start: date,
    end: date,
    limit: int,
) -> list[Payment]:
    stmt = (
        select(Payment)
        .options(selectinload(Payment.category))
        .where(
            Payment.user_id == user_id,
            Payment.currency_code == currency_code,
            Payment.paid_on.between(start, end),
        )
        .order_by(Payment.paid_on.desc(), Payment.created_at.desc(), Payment.id.desc())
        .limit(limit)
    )
    return list(db.scalars(stmt).all())


def daily_totals(
    db: Session,
    user_id: uuid.UUID,
    currency_code: str,
    *,
    start: date,
    end: date,
) -> list[DailyTotal]:
    stmt = (
        select(
            Payment.paid_on,
            func.sum(Payment.amount_cents),
            func.count(),
        )
        .where(
            Payment.user_id == user_id,
            Payment.currency_code == currency_code,
            Payment.paid_on.between(start, end),
        )
        .group_by(Payment.paid_on)
        .order_by(Payment.paid_on.asc())
    )
    return [
        DailyTotal(
            day=row[0],
            income_cents=int(row[1] or 0),
            payment_count=int(row[2] or 0),
        )
        for row in db.execute(stmt).all()
    ]


def categories_breakdown(
    db: Session,
    user_id: uuid.UUID,
    currency_code: str,
    *,
    start: date,
    end: date,
) -> list[CategoryTotal]:
    stmt = (
        select(
            Payment.category_id,
            Category.name,
            func.sum(Payment.amount_cents),
            func.count(),
        )
        .select_from(Payment)
        .outerjoin(Category, Payment.category_id == Category.id)
        .where(
            Payment.user_id == user_id,
            Payment.currency_code == currency_code,
            Payment.paid_on.between(start, end),
        )
        .group_by(Payment.category_id, Category.name)
    )
    return [
        CategoryTotal(
            category_id=row[0],
            category_name=row[1],
            income_cents=int(row[2] or 0),
            payment_count=int(row[3] or 0),
        )
        for row in db.execute(stmt).all()
    ]
