"""Reglas de negocio de ingresos."""

import re
import uuid
from datetime import UTC, date, datetime
from zoneinfo import ZoneInfo

from fastapi import status
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.modules.categories import service as categories_service
from app.modules.categories.models import Category
from app.modules.payments import repository
from app.modules.payments.models import Payment
from app.modules.payments.schemas import (
    PaymentCategoryRead,
    PaymentCreate,
    PaymentListResponse,
    PaymentRead,
    PaymentUpdate,
)
from app.modules.users import service as users_service
from app.modules.users.models import User

_DATE_PATTERN = re.compile(r"^\d{4}-\d{2}-\d{2}$")
_MAX_QUERY_LENGTH = 200
_PAYMENT_SORTS = frozenset({"date_desc", "date_asc", "amount_desc", "amount_asc"})


def _utcnow() -> datetime:
    return datetime.now(UTC)


def _today_in_timezone(timezone_name: str) -> date:
    return _utcnow().astimezone(ZoneInfo(timezone_name)).date()


def _payment_not_found() -> AppError:
    return AppError(
        status.HTTP_404_NOT_FOUND,
        "payment_not_found",
        "Ingreso no encontrado.",
    )


def _invalid_paid_on() -> AppError:
    return AppError(
        status.HTTP_422_UNPROCESSABLE_CONTENT,
        "invalid_paid_on",
        "La fecha del ingreso no puede ser posterior a hoy.",
    )


def _to_read(payment: Payment) -> PaymentRead:
    category = payment.category
    category_read = (
        PaymentCategoryRead(
            id=category.id,
            name=category.name,
            is_active=category.is_active,
        )
        if category is not None
        else None
    )
    return PaymentRead(
        id=payment.id,
        amount_cents=payment.amount_cents,
        currency_code=payment.currency_code,
        paid_on=payment.paid_on,
        description=payment.description,
        category=category_read,
        source=payment.source,
        created_at=payment.created_at,
        updated_at=payment.updated_at,
    )


def _get_owned_or_404(db: Session, user_id: uuid.UUID, payment_id: uuid.UUID) -> Payment:
    payment = repository.get_owned_payment(db, user_id, payment_id)
    if payment is None:
        raise _payment_not_found()
    return payment


def _ensure_not_future(paid_on: date, today: date) -> None:
    if paid_on > today:
        raise _invalid_paid_on()


def _validate_category(
    db: Session,
    user_id: uuid.UUID,
    category_id: uuid.UUID | None,
    *,
    allow_inactive_id: uuid.UUID | None = None,
) -> Category | None:
    if category_id is None:
        return None
    return categories_service.validate_category_for_payment(
        db,
        user_id=user_id,
        category_id=category_id,
        allow_inactive_id=allow_inactive_id,
    )


def create_payment(db: Session, user: User, data: PaymentCreate) -> PaymentRead:
    profile = users_service.get_profile(db, user)
    today = _today_in_timezone(profile.timezone)
    paid_on = data.paid_on if data.paid_on is not None else today
    _ensure_not_future(paid_on, today)
    category = _validate_category(db, user.id, data.category_id)

    payment = Payment(
        user_id=user.id,
        amount_cents=data.amount_cents,
        currency_code=profile.currency_code,
        paid_on=paid_on,
        description=data.description,
        category_id=category.id if category is not None else None,
        source="manual",
    )
    if category is not None:
        payment.category = category
    repository.add_payment(db, payment)
    db.commit()
    created = repository.get_owned_payment(db, user.id, payment.id)
    if created is None:
        raise _payment_not_found()
    return _to_read(created)


def get_payment(db: Session, user: User, payment_id: uuid.UUID) -> PaymentRead:
    return _to_read(_get_owned_or_404(db, user.id, payment_id))


def update_payment(
    db: Session,
    user: User,
    payment_id: uuid.UUID,
    data: PaymentUpdate,
) -> PaymentRead:
    payment = _get_owned_or_404(db, user.id, payment_id)
    fields = data.model_dump(exclude_unset=True)
    profile = users_service.get_profile(db, user)
    today = _today_in_timezone(profile.timezone)

    new_amount = payment.amount_cents
    new_paid_on = payment.paid_on
    new_description = payment.description
    new_category: Category | None = payment.category
    category_changed = False

    if "amount_cents" in fields and fields["amount_cents"] is not None:
        new_amount = int(fields["amount_cents"])
    if "paid_on" in fields and fields["paid_on"] is not None:
        candidate_paid_on = fields["paid_on"]
        assert isinstance(candidate_paid_on, date)
        _ensure_not_future(candidate_paid_on, today)
        new_paid_on = candidate_paid_on
    if "description" in fields:
        candidate_description = fields["description"]
        new_description = candidate_description if isinstance(candidate_description, str) else None
    if "category_id" in fields:
        candidate_category = fields["category_id"]
        if candidate_category is None:
            new_category = None
            category_changed = True
        else:
            assert isinstance(candidate_category, uuid.UUID)
            new_category = _validate_category(
                db,
                user.id,
                candidate_category,
                allow_inactive_id=payment.category_id,
            )
            category_changed = True

    payment.amount_cents = new_amount
    payment.paid_on = new_paid_on
    payment.description = new_description
    if category_changed:
        payment.category = new_category
        payment.category_id = new_category.id if new_category is not None else None
    payment.updated_at = _utcnow()
    db.commit()
    updated = repository.get_owned_payment(db, user.id, payment.id)
    if updated is None:
        raise _payment_not_found()
    return _to_read(updated)


def delete_payment(db: Session, user: User, payment_id: uuid.UUID) -> None:
    payment = _get_owned_or_404(db, user.id, payment_id)
    db.delete(payment)
    db.commit()


def _invalid_date_range() -> AppError:
    return AppError(
        status.HTTP_422_UNPROCESSABLE_CONTENT,
        "invalid_date_range",
        "El rango de fechas no es válido.",
    )


def _invalid_query() -> AppError:
    return AppError(
        status.HTTP_422_UNPROCESSABLE_CONTENT,
        "invalid_query",
        "La búsqueda no puede superar 200 caracteres.",
    )


def _invalid_sort() -> AppError:
    return AppError(
        status.HTTP_422_UNPROCESSABLE_CONTENT,
        "invalid_sort",
        "El orden indicado no es válido.",
    )


def _parse_filter_date(value: str) -> date:
    if not _DATE_PATTERN.match(value):
        raise _invalid_date_range()
    try:
        return date.fromisoformat(value)
    except ValueError:
        raise _invalid_date_range() from None


def _build_filters(
    *,
    date_from: str | None,
    date_to: str | None,
    category_id: uuid.UUID | None,
    q: str | None,
) -> repository.PaymentFilters:
    parsed_from = _parse_filter_date(date_from) if date_from is not None else None
    parsed_to = _parse_filter_date(date_to) if date_to is not None else None
    if parsed_from is not None and parsed_to is not None and parsed_from > parsed_to:
        raise _invalid_date_range()
    query: str | None = None
    if q is not None:
        trimmed = q.strip()
        if len(trimmed) > _MAX_QUERY_LENGTH:
            raise _invalid_query()
        query = trimmed or None
    return repository.PaymentFilters(
        date_from=parsed_from,
        date_to=parsed_to,
        category_id=category_id,
        query=query,
    )


def _validate_sort(sort: str) -> str:
    if sort not in _PAYMENT_SORTS:
        raise _invalid_sort()
    return sort


def list_payments(
    db: Session,
    user: User,
    *,
    limit: int = 20,
    offset: int = 0,
    date_from: str | None = None,
    date_to: str | None = None,
    category_id: uuid.UUID | None = None,
    q: str | None = None,
    sort: str = "date_desc",
) -> PaymentListResponse:
    filters = _build_filters(
        date_from=date_from,
        date_to=date_to,
        category_id=category_id,
        q=q,
    )
    validated_sort = _validate_sort(sort)
    profile = users_service.get_profile(db, user)
    items = repository.list_payments(
        db,
        user.id,
        profile.currency_code,
        filters=filters,
        sort=validated_sort,
        limit=limit,
        offset=offset,
    )
    total = repository.count_payments(
        db,
        user.id,
        profile.currency_code,
        filters=filters,
    )
    other_currency_count = repository.count_other_currency_payments(
        db,
        user.id,
        profile.currency_code,
    )
    return PaymentListResponse(
        items=[_to_read(item) for item in items],
        total=total,
        limit=limit,
        offset=offset,
        currency_code=profile.currency_code,
        other_currency_count=other_currency_count,
    )


def month_totals(
    db: Session,
    user_id: uuid.UUID,
    currency_code: str,
    *,
    start: date,
    end: date,
) -> tuple[int, int]:
    return repository.month_totals(
        db,
        user_id,
        currency_code,
        start=start,
        end=end,
    )


def recent_payments_for_period(
    db: Session,
    user_id: uuid.UUID,
    currency_code: str,
    *,
    start: date,
    end: date,
    limit: int = 5,
) -> list[PaymentRead]:
    rows = repository.recent_payments_for_period(
        db,
        user_id,
        currency_code,
        start=start,
        end=end,
        limit=limit,
    )
    return [_to_read(row) for row in rows]


def count_other_currency_payments(
    db: Session,
    user_id: uuid.UUID,
    currency_code: str,
) -> int:
    return repository.count_other_currency_payments(db, user_id, currency_code)


def daily_totals(
    db: Session,
    user_id: uuid.UUID,
    currency_code: str,
    *,
    start: date,
    end: date,
) -> list[repository.DailyTotal]:
    return repository.daily_totals(
        db,
        user_id,
        currency_code,
        start=start,
        end=end,
    )


def categories_breakdown(
    db: Session,
    user_id: uuid.UUID,
    currency_code: str,
    *,
    start: date,
    end: date,
) -> list[repository.CategoryTotal]:
    return repository.categories_breakdown(
        db,
        user_id,
        currency_code,
        start=start,
        end=end,
    )
