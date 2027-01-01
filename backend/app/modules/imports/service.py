"""Reglas de negocio de importaciones CSV/XLSX."""

from __future__ import annotations

import hashlib
import uuid
from dataclasses import dataclass
from datetime import UTC, date, datetime, timedelta
from typing import cast
from zoneinfo import ZoneInfo

from fastapi import status
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.errors import AppError
from app.modules.categories import service as categories_service
from app.modules.imports import parser, repository
from app.modules.imports.models import Import, ImportRow
from app.modules.imports.schemas import (
    ImportDetail,
    ImportListItem,
    ImportListResponse,
    ImportMapping,
    ImportMappingInput,
    ImportMappingUpdate,
    ImportRowRead,
    ImportRowsResponse,
    ImportRowStatus,
    ImportStatus,
    ImportSummary,
)
from app.modules.payments.models import Payment
from app.modules.users import service as users_service
from app.modules.users.models import User


def _utcnow() -> datetime:
    return datetime.now(UTC)


@dataclass(frozen=True)
class _CategoryOption:
    id: uuid.UUID
    name: str


def _not_found() -> AppError:
    return AppError(
        status.HTTP_404_NOT_FOUND,
        "import_not_found",
        "Importación no encontrada.",
    )


def _invalid_mapping() -> AppError:
    return AppError(
        status.HTTP_422_UNPROCESSABLE_CONTENT,
        "invalid_mapping",
        "El mapeo de columnas no es válido: indica fecha y monto con columnas existentes.",
    )


def _import_expired() -> AppError:
    return AppError(
        status.HTTP_409_CONFLICT,
        "import_expired",
        "La importación ha expirado. Sube el archivo de nuevo.",
    )


def _import_not_draft() -> AppError:
    return AppError(
        status.HTTP_409_CONFLICT,
        "import_not_draft",
        "La importación ya no es un borrador editable.",
    )


def _import_already_confirmed() -> AppError:
    return AppError(
        status.HTTP_409_CONFLICT,
        "import_already_confirmed",
        "La importación ya fue confirmada.",
    )


def _clip_message(message: str) -> str:
    return message[:300]


def _read_mapping(import_record: Import) -> dict[str, int | None]:
    raw = import_record.mapping or {}
    result: dict[str, int | None] = {}
    for role in parser.ROLES:
        value = raw.get(role) if isinstance(raw, dict) else None
        result[role] = value if isinstance(value, int) and not isinstance(value, bool) else None
    return result


def _mapping_pending(mapping: dict[str, int | None]) -> bool:
    return mapping.get("date") is None or mapping.get("amount") is None


def _category_indexes(
    db: Session,
    user_id: uuid.UUID,
) -> tuple[dict[str, _CategoryOption], dict[str, _CategoryOption]]:
    response = categories_service.list_categories(db, user_id)
    exact: dict[str, _CategoryOption] = {}
    aliases: dict[str, _CategoryOption] = {}
    for item in response.items:
        if not item.is_active:
            continue
        option = _CategoryOption(id=item.id, name=item.name)
        keys = parser.normalize_category_aliases(item.name)
        if not keys:
            continue
        exact.setdefault(keys[0], option)
        for alias in keys[1:]:
            aliases.setdefault(alias, option)
    return exact, aliases


def _resolve_category(
    raw_name: str,
    exact: dict[str, _CategoryOption],
    aliases: dict[str, _CategoryOption],
) -> _CategoryOption | None:
    key = parser.normalize_match_text(raw_name)
    return exact.get(key) or aliases.get(key)


def _recalculate_rows(
    db: Session,
    import_record: Import,
    *,
    mapping: dict[str, int | None],
    today: date,
    exact: dict[str, _CategoryOption],
    aliases: dict[str, _CategoryOption],
) -> None:
    rows = sorted(import_record.rows, key=lambda item: item.row_number)
    for row in rows:
        row.parsed_date = None
        row.parsed_amount_cents = None
        row.parsed_description = None
        row.parsed_category_name = None
        row.category_id = None
        row.error_message = None
        row.duplicate_of_payment_id = None
        row.payment_id = None
        row.status = "valid"

    if _mapping_pending(mapping):
        for row in rows:
            row.status = "error"
            row.error_message = "Mapeo pendiente."
        import_record.row_count = len(rows)
        import_record.imported_count = 0
        import_record.error_count = len(rows)
        import_record.skipped_count = 0
        return

    date_index = mapping["date"]
    amount_index = mapping["amount"]
    description_index = mapping.get("description")
    category_index = mapping.get("category")
    if date_index is None or amount_index is None:
        raise _invalid_mapping()

    for row in rows:
        raw = row.raw
        try:
            row.parsed_date = parser.parse_date_value(
                raw.get(str(date_index), ""),
                today,
            )
        except ValueError as exc:
            row.status = "error"
            row.error_message = _clip_message(str(exc))
            continue
        try:
            row.parsed_amount_cents = parser.parse_amount_cents(raw.get(str(amount_index), ""))
        except ValueError as exc:
            row.status = "error"
            row.error_message = _clip_message(str(exc))
            continue
        if description_index is not None:
            try:
                row.parsed_description = parser.parse_description(
                    raw.get(str(description_index), "")
                )
            except ValueError as exc:
                row.status = "error"
                row.error_message = _clip_message(str(exc))
                continue
        if category_index is not None:
            raw_category = raw.get(str(category_index), "").strip()
            if raw_category:
                row.parsed_category_name = raw_category[: parser.MAX_CATEGORY_NAME_LENGTH]
                option = _resolve_category(raw_category, exact, aliases)
                if option is not None:
                    row.category_id = option.id

    dates = {
        row.parsed_date for row in rows if row.status == "valid" and row.parsed_date is not None
    }
    existing: dict[tuple[date, int, str], uuid.UUID] = {}
    for payment_id, paid_on, amount_cents, description in repository.payments_for_duplicate_check(
        db,
        import_record.user_id,
        dates,
    ):
        key = parser.duplicate_key(paid_on, amount_cents, description)
        existing.setdefault(key, payment_id)

    seen: set[tuple[date, int, str]] = set()
    for row in rows:
        if row.status != "valid":
            continue
        if row.parsed_date is None or row.parsed_amount_cents is None:
            continue
        key = parser.duplicate_key(
            row.parsed_date,
            row.parsed_amount_cents,
            row.parsed_description,
        )
        if key in existing:
            row.status = "duplicate"
            row.duplicate_of_payment_id = existing[key]
            continue
        if key in seen:
            row.status = "duplicate"
            row.duplicate_of_payment_id = None
            continue
        seen.add(key)

    duplicates = sum(1 for row in rows if row.status == "duplicate")
    import_record.row_count = len(rows)
    import_record.imported_count = 0
    import_record.error_count = sum(1 for row in rows if row.status == "error")
    import_record.skipped_count = duplicates if import_record.skip_duplicates else 0


def _summary_from_rows(import_record: Import) -> ImportSummary:
    rows = list(import_record.rows)
    valid = sum(1 for row in rows if row.status == "valid")
    error = sum(1 for row in rows if row.status == "error")
    duplicate = sum(1 for row in rows if row.status == "duplicate")
    imported = sum(1 for row in rows if row.status == "imported")
    skipped = sum(1 for row in rows if row.status == "skipped")
    if import_record.status == "draft" and import_record.skip_duplicates:
        skipped += duplicate
    return ImportSummary(
        total=len(rows),
        valid=valid,
        error=error,
        duplicate=duplicate,
        imported=imported,
        skipped=skipped,
    )


def _summary_from_counts(import_record: Import, counts: dict[str, int]) -> ImportSummary:
    duplicate = counts.get("duplicate", 0)
    skipped = counts.get("skipped", 0)
    if import_record.status == "draft" and import_record.skip_duplicates:
        skipped += duplicate
    return ImportSummary(
        total=import_record.row_count,
        valid=counts.get("valid", 0),
        error=counts.get("error", 0),
        duplicate=duplicate,
        imported=counts.get("imported", 0),
        skipped=skipped,
    )


def _to_detail(import_record: Import) -> ImportDetail:
    mapping = _read_mapping(import_record)
    return ImportDetail(
        id=import_record.id,
        original_filename=import_record.original_filename,
        status=cast(ImportStatus, import_record.status),
        currency_code=import_record.currency_code,
        skip_duplicates=import_record.skip_duplicates,
        summary=_summary_from_rows(import_record),
        created_at=import_record.created_at,
        expires_at=import_record.expires_at,
        confirmed_at=import_record.confirmed_at,
        mapping=ImportMapping(**mapping),
        columns=list(import_record.columns),
        pending_mapping=_mapping_pending(mapping),
    )


def _to_list_item(import_record: Import, counts: dict[str, int]) -> ImportListItem:
    return ImportListItem(
        id=import_record.id,
        original_filename=import_record.original_filename,
        status=cast(ImportStatus, import_record.status),
        currency_code=import_record.currency_code,
        skip_duplicates=import_record.skip_duplicates,
        summary=_summary_from_counts(import_record, counts),
        created_at=import_record.created_at,
        expires_at=import_record.expires_at,
        confirmed_at=import_record.confirmed_at,
    )


def _to_row_read(row: ImportRow, category_names: dict[uuid.UUID, str]) -> ImportRowRead:
    warning: str | None = None
    if row.parsed_category_name and row.category_id is None and row.status != "error":
        warning = f'Categoría no encontrada: "{row.parsed_category_name}". Se usará Sin categoría.'
    return ImportRowRead(
        row_number=row.row_number,
        raw=dict(row.raw),
        parsed_date=row.parsed_date,
        parsed_amount_cents=row.parsed_amount_cents,
        parsed_description=row.parsed_description,
        parsed_category_name=row.parsed_category_name,
        category_id=row.category_id,
        category_name=category_names.get(row.category_id) if row.category_id else None,
        status=cast(ImportRowStatus, row.status),
        error_message=row.error_message,
        warning=warning,
        duplicate_of_payment_id=row.duplicate_of_payment_id,
        payment_id=row.payment_id,
    )


def _expire_if_needed(db: Session, import_record: Import, now: datetime) -> None:
    if import_record.status == "draft" and now >= import_record.expires_at:
        import_record.status = "discarded"
        db.commit()


def _get_owned(
    db: Session,
    user: User,
    import_id: uuid.UUID,
    *,
    for_update: bool = False,
) -> Import:
    import_record = repository.get_owned_import(
        db,
        user.id,
        import_id,
        for_update=for_update,
    )
    if import_record is None:
        raise _not_found()
    return import_record


def _ensure_draft_for_edit(db: Session, import_record: Import) -> None:
    now = _utcnow()
    if import_record.status == "confirmed":
        raise _import_not_draft()
    if import_record.status == "discarded":
        if now >= import_record.expires_at:
            raise _import_expired()
        raise _import_not_draft()
    if now >= import_record.expires_at:
        import_record.status = "discarded"
        db.commit()
        raise _import_expired()


def create_import(
    db: Session,
    user: User,
    *,
    filename: str | None,
    data: bytes,
) -> ImportDetail:
    settings = get_settings()
    try:
        file_kind = parser.validate_extension(filename)
        table = parser.parse_table(
            data,
            file_kind=file_kind,
            max_rows=settings.max_import_rows,
            max_columns=settings.max_import_columns,
            max_uncompressed_bytes=settings.max_import_uncompressed_bytes,
        )
    except parser.ImportFileError as exc:
        raise AppError(exc.status_code, exc.code, exc.message) from None

    profile = users_service.get_profile(db, user)
    now = _utcnow()
    today = now.astimezone(ZoneInfo(profile.timezone)).date()
    exact, aliases = _category_indexes(db, user.id)
    mapping = parser.detect_mapping(table.columns)
    clean_name = parser.clean_filename(filename) or "archivo"
    import_record = Import(
        id=uuid.uuid4(),
        user_id=user.id,
        original_filename=clean_name,
        file_hash=hashlib.sha256(data).hexdigest(),
        status="draft",
        mapping=mapping,
        columns=list(table.columns),
        skip_duplicates=True,
        currency_code=profile.currency_code,
        row_count=len(table.rows),
        imported_count=0,
        skipped_count=0,
        error_count=0,
        created_at=now,
        expires_at=now + timedelta(hours=settings.import_draft_ttl_hours),
        confirmed_at=None,
    )
    import_record.rows = [
        ImportRow(
            row_number=raw_row.row_number,
            raw=raw_row.values,
            status="error",
        )
        for raw_row in table.rows
    ]
    try:
        _recalculate_rows(
            db,
            import_record,
            mapping=mapping,
            today=today,
            exact=exact,
            aliases=aliases,
        )
        repository.add_import(db, import_record)
        db.commit()
    except Exception:
        db.rollback()
        raise
    return _to_detail(import_record)


def list_imports(
    db: Session,
    user: User,
    *,
    limit: int,
    offset: int,
) -> ImportListResponse:
    now = _utcnow()
    repository.expire_drafts(db, user.id, now)
    items = repository.list_owned_imports(db, user.id, limit=limit, offset=offset)
    total = repository.count_owned_imports(db, user.id)
    counts = repository.status_counts_for_imports(db, [item.id for item in items])
    return ImportListResponse(
        items=[_to_list_item(item, counts.get(item.id, {})) for item in items],
        total=total,
        limit=limit,
        offset=offset,
    )


def get_import(
    db: Session,
    user: User,
    import_id: uuid.UUID,
) -> ImportDetail:
    import_record = _get_owned(db, user, import_id)
    _expire_if_needed(db, import_record, _utcnow())
    return _to_detail(import_record)


def get_rows(
    db: Session,
    user: User,
    import_id: uuid.UUID,
    *,
    limit: int,
    offset: int,
    status_filter: str | None = None,
) -> ImportRowsResponse:
    import_record = _get_owned(db, user, import_id)
    _expire_if_needed(db, import_record, _utcnow())
    rows, total = repository.list_rows(
        db,
        import_record.id,
        status=status_filter,
        limit=limit,
        offset=offset,
    )
    names = repository.category_names(
        db,
        {row.category_id for row in rows if row.category_id is not None},
    )
    return ImportRowsResponse(
        items=[_to_row_read(row, names) for row in rows],
        total=total,
        limit=limit,
        offset=offset,
    )


def _validate_mapping(
    mapping_input: ImportMappingInput,
    columns_count: int,
) -> dict[str, int | None]:
    result: dict[str, int | None] = {}
    for role in parser.ROLES:
        value = getattr(mapping_input, role)
        if value is not None:
            if isinstance(value, bool) or not isinstance(value, int):
                raise _invalid_mapping()
            if value < 0 or value >= columns_count:
                raise _invalid_mapping()
        result[role] = value
    if result["date"] is None or result["amount"] is None:
        raise _invalid_mapping()
    return result


def update_mapping(
    db: Session,
    user: User,
    import_id: uuid.UUID,
    payload: ImportMappingUpdate,
) -> ImportDetail:
    import_record = _get_owned(db, user, import_id)
    _ensure_draft_for_edit(db, import_record)
    mapping = _validate_mapping(payload.mapping, len(import_record.columns))
    if payload.skip_duplicates is not None:
        import_record.skip_duplicates = payload.skip_duplicates

    profile = users_service.get_profile(db, user)
    now = _utcnow()
    today = now.astimezone(ZoneInfo(profile.timezone)).date()
    exact, aliases = _category_indexes(db, user.id)
    try:
        import_record.mapping = mapping
        _recalculate_rows(
            db,
            import_record,
            mapping=mapping,
            today=today,
            exact=exact,
            aliases=aliases,
        )
        db.commit()
    except Exception:
        db.rollback()
        raise
    return _to_detail(import_record)


def confirm_import(
    db: Session,
    user: User,
    import_id: uuid.UUID,
    *,
    skip_duplicates: bool | None = None,
) -> ImportDetail:
    import_record = _get_owned(db, user, import_id, for_update=True)
    now = _utcnow()
    if import_record.status == "confirmed":
        raise _import_already_confirmed()
    if import_record.status == "draft" and now >= import_record.expires_at:
        import_record.status = "discarded"
        db.commit()
        raise _import_expired()
    if import_record.status == "discarded":
        if now >= import_record.expires_at:
            raise _import_expired()
        raise _import_not_draft()

    mapping = _read_mapping(import_record)
    if _mapping_pending(mapping):
        raise AppError(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            "invalid_mapping",
            "Completa el mapeo de columnas antes de confirmar.",
        )
    if skip_duplicates is not None:
        import_record.skip_duplicates = skip_duplicates

    profile = users_service.get_profile(db, user)
    today = now.astimezone(ZoneInfo(profile.timezone)).date()
    exact, aliases = _category_indexes(db, user.id)
    try:
        _recalculate_rows(
            db,
            import_record,
            mapping=mapping,
            today=today,
            exact=exact,
            aliases=aliases,
        )
        payments: list[Payment] = []
        imported_rows: list[ImportRow] = []
        for row in sorted(import_record.rows, key=lambda item: item.row_number):
            if row.status == "valid" or (
                row.status == "duplicate" and not import_record.skip_duplicates
            ):
                assert row.parsed_date is not None
                assert row.parsed_amount_cents is not None
                payment = Payment(
                    id=uuid.uuid4(),
                    user_id=user.id,
                    amount_cents=row.parsed_amount_cents,
                    currency_code=profile.currency_code,
                    paid_on=row.parsed_date,
                    description=row.parsed_description,
                    category_id=row.category_id,
                    source="import",
                    import_id=import_record.id,
                    created_at=now,
                    updated_at=now,
                )
                payments.append(payment)
                imported_rows.append(row)
            elif row.status == "duplicate":
                row.status = "skipped"
                row.payment_id = None
        repository.add_payments(db, payments)
        for row, payment in zip(imported_rows, payments, strict=True):
            row.payment_id = payment.id
            row.status = "imported"
        import_record.status = "confirmed"
        import_record.confirmed_at = now
        import_record.currency_code = profile.currency_code
        import_record.row_count = len(import_record.rows)
        import_record.imported_count = len(imported_rows)
        import_record.skipped_count = sum(
            1 for row in import_record.rows if row.status == "skipped"
        )
        import_record.error_count = sum(1 for row in import_record.rows if row.status == "error")
        db.commit()
    except Exception:
        db.rollback()
        raise
    return _to_detail(import_record)


def delete_import(db: Session, user: User, import_id: uuid.UUID) -> None:
    import_record = _get_owned(db, user, import_id)
    if import_record.status == "confirmed":
        raise _import_not_draft()
    if import_record.status == "draft":
        import_record.status = "discarded"
        db.commit()
