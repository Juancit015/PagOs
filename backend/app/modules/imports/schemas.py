"""Esquemas de entrada y salida de importaciones CSV/XLSX."""

import uuid
from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict

ImportStatus = Literal["draft", "confirmed", "discarded"]
ImportRowStatus = Literal["valid", "error", "duplicate", "imported", "skipped"]


class ImportMapping(BaseModel):
    date: int | None
    amount: int | None
    description: int | None
    category: int | None


class ImportMappingInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    date: int | None = None
    amount: int | None = None
    description: int | None = None
    category: int | None = None


class ImportMappingUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    mapping: ImportMappingInput
    skip_duplicates: bool | None = None


class ImportConfirmRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    skip_duplicates: bool | None = None


class ImportSummary(BaseModel):
    total: int
    valid: int
    error: int
    duplicate: int
    imported: int
    skipped: int


class ImportListItem(BaseModel):
    id: uuid.UUID
    original_filename: str
    status: ImportStatus
    currency_code: str
    skip_duplicates: bool
    summary: ImportSummary
    created_at: datetime
    expires_at: datetime
    confirmed_at: datetime | None


class ImportDetail(ImportListItem):
    mapping: ImportMapping
    columns: list[str]
    pending_mapping: bool


class ImportListResponse(BaseModel):
    items: list[ImportListItem]
    total: int
    limit: int
    offset: int


class ImportRowRead(BaseModel):
    row_number: int
    raw: dict[str, str]
    parsed_date: date | None
    parsed_amount_cents: int | None
    parsed_description: str | None
    parsed_category_name: str | None
    category_id: uuid.UUID | None
    category_name: str | None
    status: ImportRowStatus
    error_message: str | None
    warning: str | None
    duplicate_of_payment_id: uuid.UUID | None
    payment_id: uuid.UUID | None


class ImportRowsResponse(BaseModel):
    items: list[ImportRowRead]
    total: int
    limit: int
    offset: int
