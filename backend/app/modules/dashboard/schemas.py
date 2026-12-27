"""Esquema de salida del resumen del dashboard."""

from pydantic import BaseModel

from app.modules.payments.schemas import PaymentRead


class DashboardSummaryRead(BaseModel):
    month: str
    currency_code: str
    income_cents: int
    payment_count: int
    elapsed_days: int
    days_in_month: int
    average_daily_cents: int
    projection_cents: int | None
    is_current_month: bool
    recent_payments: list[PaymentRead]
    other_currency_count: int
