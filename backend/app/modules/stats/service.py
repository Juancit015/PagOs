"""Reglas de negocio del resumen estadístico de ingresos."""

import calendar
import re
from datetime import UTC, date, datetime
from zoneinfo import ZoneInfo

from fastapi import status
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.core.money import round_half_up_div, signed_percentage_hundredths
from app.modules.payments import service as payments_service
from app.modules.stats.schemas import (
    BestDayRead,
    BestMonthRead,
    BestWeekRead,
    CategoryBreakdownRead,
    ComparisonRead,
    SeriesBucketRead,
    StatsOverviewRead,
)
from app.modules.users import service as users_service
from app.modules.users.models import User

_DATE_PATTERN = re.compile(r"^\d{4}-\d{2}-\d{2}$")
_MAX_RANGE_DAYS = 366
_GRANULARITIES = frozenset({"day", "week", "month"})
_UNCATEGORIZED_NAME = "Sin categoría"


def _utcnow() -> datetime:
    return datetime.now(UTC)


def _invalid_date_range() -> AppError:
    return AppError(
        status.HTTP_422_UNPROCESSABLE_CONTENT,
        "invalid_date_range",
        "El rango de fechas no es válido.",
    )


def _invalid_granularity() -> AppError:
    return AppError(
        status.HTTP_422_UNPROCESSABLE_CONTENT,
        "invalid_granularity",
        "La granularidad debe ser day, week o month.",
    )


def _parse_date(value: str) -> date:
    if not _DATE_PATTERN.match(value):
        raise _invalid_date_range()
    try:
        return date.fromisoformat(value)
    except ValueError:
        raise _invalid_date_range() from None


def _add_days_clamped(value: date, days: int) -> date:
    ordinal = value.toordinal() + days
    if ordinal > date.max.toordinal():
        return date.max
    if ordinal < 1:
        return date.min
    return date.fromordinal(ordinal)


def _build_buckets(start: date, end: date, granularity: str) -> list[tuple[date, date]]:
    """Devuelve buckets contiguos `(inicio, fin)` que cubren el rango sin huecos."""
    buckets: list[tuple[date, date]] = []
    current = start
    while current <= end:
        if granularity == "day":
            raw_end = current
        elif granularity == "week":
            raw_end = _add_days_clamped(current, 6 - current.weekday())
        else:
            last_day = calendar.monthrange(current.year, current.month)[1]
            raw_end = current.replace(day=last_day)
        bucket_end = min(raw_end, end)
        buckets.append((current, bucket_end))
        if bucket_end >= end:
            break
        current = _add_days_clamped(bucket_end, 1)
    return buckets


def _aggregate_buckets(
    buckets: list[tuple[date, date]],
    daily: dict[date, tuple[int, int]],
) -> list[tuple[date, date, int, int]]:
    aggregated: list[tuple[date, date, int, int]] = []
    for bucket_start, bucket_end in buckets:
        income = 0
        count = 0
        current = bucket_start
        while True:
            entry = daily.get(current)
            if entry is not None:
                income += entry[0]
                count += entry[1]
            if current >= bucket_end:
                break
            current = _add_days_clamped(current, 1)
        aggregated.append((bucket_start, bucket_end, income, count))
    return aggregated


def _elapsed_days(today: date, start: date, end: date) -> int:
    if end < today:
        return (end - start).days + 1
    if start > today:
        return 0
    return (today - start).days + 1


def _previous_period(start: date, end: date) -> tuple[date, date] | None:
    length = (end - start).days + 1
    previous_to_ordinal = start.toordinal() - 1
    previous_from_ordinal = start.toordinal() - length
    if previous_from_ordinal < 1 or previous_to_ordinal < 1:
        return None
    return date.fromordinal(previous_from_ordinal), date.fromordinal(previous_to_ordinal)


def _category_sort_key(
    row: CategoryBreakdownRead,
) -> tuple[int, str, bool, str]:
    return (
        -row.income_cents,
        row.category_name.casefold(),
        row.category_id is None,
        str(row.category_id) if row.category_id is not None else "",
    )


def get_overview(
    db: Session,
    user: User,
    *,
    date_from: str | None = None,
    date_to: str | None = None,
    granularity: str = "day",
) -> StatsOverviewRead:
    if granularity not in _GRANULARITIES:
        raise _invalid_granularity()

    profile = users_service.get_profile(db, user)
    today = _utcnow().astimezone(ZoneInfo(profile.timezone)).date()

    if date_from is None and date_to is None:
        last_day = calendar.monthrange(today.year, today.month)[1]
        start = today.replace(day=1)
        end = today.replace(day=last_day)
    elif date_from is None or date_to is None:
        raise _invalid_date_range()
    else:
        start = _parse_date(date_from)
        end = _parse_date(date_to)
        if start > end or (end - start).days + 1 > _MAX_RANGE_DAYS:
            raise _invalid_date_range()

    elapsed_days = _elapsed_days(today, start, end)

    daily_rows = payments_service.daily_totals(
        db,
        user.id,
        profile.currency_code,
        start=start,
        end=end,
    )
    daily: dict[date, tuple[int, int]] = {
        row.day: (row.income_cents, row.payment_count) for row in daily_rows
    }
    income_cents = sum(row.income_cents for row in daily_rows)
    payment_count = sum(row.payment_count for row in daily_rows)

    previous = _previous_period(start, end)
    if previous is not None:
        previous_from, previous_to = previous
        previous_income, previous_count = payments_service.month_totals(
            db,
            user.id,
            profile.currency_code,
            start=previous_from,
            end=previous_to,
        )
        comparison_from, comparison_to = previous_from, previous_to
    else:
        previous_income, previous_count = 0, 0
        comparison_from, comparison_to = date.min, date.min

    category_rows = payments_service.categories_breakdown(
        db,
        user.id,
        profile.currency_code,
        start=start,
        end=end,
    )
    categories = [
        CategoryBreakdownRead(
            category_id=row.category_id,
            category_name=row.category_name or _UNCATEGORIZED_NAME,
            income_cents=row.income_cents,
            payment_count=row.payment_count,
            percentage_hundredths=(
                round_half_up_div(row.income_cents * 10_000, income_cents)
                if income_cents > 0
                else 0
            ),
        )
        for row in category_rows
    ]
    categories.sort(key=_category_sort_key)

    other_currency_count = payments_service.count_other_currency_payments(
        db,
        user.id,
        profile.currency_code,
    )

    average_daily_cents = round_half_up_div(income_cents, elapsed_days) if elapsed_days > 0 else 0
    difference_cents = income_cents - previous_income
    comparison = ComparisonRead(
        from_=comparison_from,
        to=comparison_to,
        income_cents=previous_income,
        payment_count=previous_count,
        difference_cents=difference_cents,
        percentage_hundredths=signed_percentage_hundredths(difference_cents, previous_income),
    )

    best_day: BestDayRead | None = None
    best_week: BestWeekRead | None = None
    best_month: BestMonthRead | None = None
    if payment_count > 0:
        best_day_income, best_day_date = max(
            ((income, day) for day, (income, _count) in daily.items()),
            key=lambda item: (item[0], item[1]),
        )
        best_day_count = daily[best_day_date][1]
        best_day = BestDayRead(
            date=best_day_date,
            income_cents=best_day_income,
            payment_count=best_day_count,
        )

        week_totals = _aggregate_buckets(_build_buckets(start, end, "week"), daily)
        best_week_data = max(
            (bucket for bucket in week_totals if bucket[3] > 0),
            key=lambda bucket: (bucket[2], bucket[0]),
        )
        week_start, week_end, week_income, week_count = best_week_data
        iso_year, iso_week, _iso_weekday = week_start.isocalendar()
        best_week = BestWeekRead(
            iso_year=iso_year,
            iso_week=iso_week,
            start=week_start,
            end=week_end,
            income_cents=week_income,
            payment_count=week_count,
        )

        month_totals = _aggregate_buckets(_build_buckets(start, end, "month"), daily)
        best_month_data = max(
            (bucket for bucket in month_totals if bucket[3] > 0),
            key=lambda bucket: (bucket[2], bucket[0]),
        )
        month_start, _month_end, month_income, month_count = best_month_data
        best_month = BestMonthRead(
            month=f"{month_start.year:04d}-{month_start.month:02d}",
            income_cents=month_income,
            payment_count=month_count,
        )

    series_buckets = _aggregate_buckets(_build_buckets(start, end, granularity), daily)
    series = [
        SeriesBucketRead(
            start=bucket_start,
            end=bucket_end,
            income_cents=bucket_income,
            payment_count=bucket_count,
        )
        for bucket_start, bucket_end, bucket_income, bucket_count in series_buckets
    ]

    return StatsOverviewRead(
        from_=start,
        to=end,
        granularity=granularity,
        currency_code=profile.currency_code,
        income_cents=income_cents,
        payment_count=payment_count,
        elapsed_days=elapsed_days,
        average_daily_cents=average_daily_cents,
        best_day=best_day,
        best_week=best_week,
        best_month=best_month,
        series=series,
        categories=categories,
        comparison=comparison,
        other_currency_count=other_currency_count,
    )
