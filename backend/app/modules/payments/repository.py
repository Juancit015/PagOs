"""Acceso a datos de ingresos."""

import uuid
from datetime import date

from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.modules.payments.models import Payment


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


def list_payments(
    db: Session,
    user_id: uuid.UUID,
    currency_code: str,
    *,
    limit: int,
    offset: int,
) -> list[Payment]:
    stmt = (
        select(Payment)
        .options(selectinload(Payment.category))
        .where(Payment.user_id == user_id, Payment.currency_code == currency_code)
        .order_by(Payment.paid_on.desc(), Payment.created_at.desc(), Payment.id.desc())
        .limit(limit)
        .offset(offset)
    )
    return list(db.scalars(stmt).all())


def count_payments(db: Session, user_id: uuid.UUID, currency_code: str) -> int:
    total = db.scalar(
        select(func.count())
        .select_from(Payment)
        .where(Payment.user_id == user_id, Payment.currency_code == currency_code)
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
