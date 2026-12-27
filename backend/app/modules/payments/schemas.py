"""Esquemas de entrada y salida de ingresos."""

import re
import uuid
from datetime import date, datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

MIN_AMOUNT_CENTS = 1
MAX_AMOUNT_CENTS = 99_999_999_999
MAX_DESCRIPTION_LENGTH = 200
_DATE_PATTERN = re.compile(r"^\d{4}-\d{2}-\d{2}$")


def _validate_amount_cents(value: object) -> object:
    if value is None:
        return value
    if isinstance(value, bool) or not isinstance(value, int):
        raise ValueError("El monto debe ser un número entero de céntimos.")
    return value


def _parse_paid_on(value: object) -> object:
    if value is None:
        return value
    if not isinstance(value, str) or not _DATE_PATTERN.match(value):
        raise ValueError("La fecha debe tener el formato YYYY-MM-DD.")
    try:
        return date.fromisoformat(value)
    except ValueError:
        raise ValueError("La fecha no es válida.") from None


def _clean_description(value: str | None) -> str | None:
    if value is None:
        return None
    cleaned = value.strip()
    if len(cleaned) > MAX_DESCRIPTION_LENGTH:
        raise ValueError("La descripción no puede superar 200 caracteres.")
    return cleaned or None


class PaymentCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    amount_cents: int = Field(ge=MIN_AMOUNT_CENTS, le=MAX_AMOUNT_CENTS)
    paid_on: date | None = None
    description: str | None = None
    category_id: uuid.UUID | None = None

    @field_validator("amount_cents", mode="before")
    @classmethod
    def _check_amount(cls, value: object) -> object:
        return _validate_amount_cents(value)

    @field_validator("paid_on", mode="before")
    @classmethod
    def _check_paid_on(cls, value: object) -> object:
        return _parse_paid_on(value)

    @field_validator("description")
    @classmethod
    def _check_description(cls, value: str | None) -> str | None:
        return _clean_description(value)


class PaymentUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    amount_cents: int | None = Field(default=None, ge=MIN_AMOUNT_CENTS, le=MAX_AMOUNT_CENTS)
    paid_on: date | None = None
    description: str | None = None
    category_id: uuid.UUID | None = None

    @field_validator("amount_cents", mode="before")
    @classmethod
    def _check_amount(cls, value: object) -> object:
        return _validate_amount_cents(value)

    @field_validator("paid_on", mode="before")
    @classmethod
    def _check_paid_on(cls, value: object) -> object:
        return _parse_paid_on(value)

    @field_validator("description")
    @classmethod
    def _check_description(cls, value: str | None) -> str | None:
        return _clean_description(value)

    @model_validator(mode="after")
    def _reject_explicit_nulls(self) -> "PaymentUpdate":
        for field in ("amount_cents", "paid_on"):
            if field in self.model_fields_set and getattr(self, field) is None:
                raise ValueError(f"El campo {field} no puede ser nulo.")
        return self


class PaymentCategoryRead(BaseModel):
    id: uuid.UUID
    name: str
    is_active: bool


class PaymentRead(BaseModel):
    id: uuid.UUID
    amount_cents: int
    currency_code: str
    paid_on: date
    description: str | None
    category: PaymentCategoryRead | None
    source: str
    created_at: datetime
    updated_at: datetime


class PaymentListResponse(BaseModel):
    items: list[PaymentRead]
    total: int
    limit: int
    offset: int
    currency_code: str
    other_currency_count: int
