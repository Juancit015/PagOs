"""Reglas de negocio del resumen mensual del dashboard."""

import calendar
import re
from datetime import UTC, date, datetime
from zoneinfo import ZoneInfo

from fastapi import status
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.modules.dashboard.schemas import DashboardSummaryRead
from app.modules.payments import service as payments_service
from app.modules.users import service as users_service
from app.modules.users.models import User

_MONTH_PATTERN = re.compile(r"^\d{4}-(0[1-9]|1[0-2])$")
_MIN_YEAR = 1
_MAX_YEAR = 9999


def _utcnow() -> datetime:
    return datetime.now(UTC)


def round_half_up_div(numerator: int, denominator: int) -> int:
    """Divide enteros no negativos redondeando la mitad hacia arriba."""
    if denominator <= 0:
        raise ValueError("El denominador debe ser positivo.")
    return (2 * numerator + denominator) // (2 * denominator)


def parse_month(value: str) -> tuple[int, int]:
    """Valida `YYYY-MM` y devuelve `(año, mes)`."""
    if not _MONTH_PATTERN.match(value):
        raise AppError(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            "invalid_month",
            "El mes debe tener el formato YYYY-MM.",
        )
    year = int(value[:4])
    month = int(value[5:7])
    if year < _MIN_YEAR or year > _MAX_YEAR:
        raise AppError(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            "invalid_month",
            "El mes debe tener el formato YYYY-MM.",
        )
    return year, month


def _month_bounds(year: int, month: int) -> tuple[date, date]:
    days = calendar.monthrange(year, month)[1]
    return date(year, month, 1), date(year, month, days)


def _elapsed_days(today: date, month_start: date, month_end: date) -> int:
    if today > month_end:
        return month_end.day
    if today < month_start:
        return 0
    return today.day


def get_summary(
    db: Session,
    user: User,
    *,
    month: str | None = None,
) -> DashboardSummaryRead:
    profile = users_service.get_profile(db, user)
    today = _utcnow().astimezone(ZoneInfo(profile.timezone)).date()

    if month is None:
        year, month_number = today.year, today.month
    else:
        year, month_number = parse_month(month)

    month_start, month_end = _month_bounds(year, month_number)
    days_in_month = month_end.day
    elapsed_days = _elapsed_days(today, month_start, month_end)
    is_current_month = month_start <= today <= month_end

    income_cents, payment_count = payments_service.month_totals(
        db,
        user.id,
        profile.currency_code,
        start=month_start,
        end=month_end,
    )
    recent_payments = payments_service.recent_payments_for_period(
        db,
        user.id,
        profile.currency_code,
        start=month_start,
        end=month_end,
        limit=5,
    )
    other_currency_count = payments_service.count_other_currency_payments(
        db,
        user.id,
        profile.currency_code,
    )

    average_daily_cents = round_half_up_div(income_cents, elapsed_days) if elapsed_days > 0 else 0
    projection_cents = (
        round_half_up_div(income_cents * days_in_month, elapsed_days)
        if is_current_month and elapsed_days > 0
        else None
    )
    return DashboardSummaryRead(
        month=f"{year:04d}-{month_number:02d}",
        currency_code=profile.currency_code,
        income_cents=income_cents,
        payment_count=payment_count,
        elapsed_days=elapsed_days,
        days_in_month=days_in_month,
        average_daily_cents=average_daily_cents,
        projection_cents=projection_cents,
        is_current_month=is_current_month,
        recent_payments=recent_payments,
        other_currency_count=other_currency_count,
    )
