"""Esquemas de salida del resumen estadístico."""

import uuid
from datetime import date

from pydantic import BaseModel, ConfigDict, Field


class BestDayRead(BaseModel):
    date: date
    income_cents: int
    payment_count: int


class BestWeekRead(BaseModel):
    iso_year: int
    iso_week: int
    start: date
    end: date
    income_cents: int
    payment_count: int


class BestMonthRead(BaseModel):
    month: str
    income_cents: int
    payment_count: int


class SeriesBucketRead(BaseModel):
    start: date
    end: date
    income_cents: int
    payment_count: int


class CategoryBreakdownRead(BaseModel):
    category_id: uuid.UUID | None
    category_name: str
    income_cents: int
    payment_count: int
    percentage_hundredths: int


class ComparisonRead(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    from_: date = Field(alias="from")
    to: date
    income_cents: int
    payment_count: int
    difference_cents: int
    percentage_hundredths: int | None


class StatsOverviewRead(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    from_: date = Field(alias="from")
    to: date
    granularity: str
    currency_code: str
    income_cents: int
    payment_count: int
    elapsed_days: int
    average_daily_cents: int
    best_day: BestDayRead | None
    best_week: BestWeekRead | None
    best_month: BestMonthRead | None
    series: list[SeriesBucketRead]
    categories: list[CategoryBreakdownRead]
    comparison: ComparisonRead
    other_currency_count: int
