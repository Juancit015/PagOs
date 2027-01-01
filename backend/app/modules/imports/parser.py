"""Lectura y normalización determinista de archivos CSV/XLSX para importaciones."""

from __future__ import annotations

import csv
import io
import math
import re
import unicodedata
import zipfile
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import date, datetime
from decimal import Decimal, InvalidOperation
from typing import Literal

from openpyxl import load_workbook

ROLES: tuple[str, ...] = ("date", "amount", "description", "category")

HEADER_ALIASES: dict[str, tuple[str, ...]] = {
    "date": ("fecha", "date", "fecha pago", "paid_on"),
    "amount": ("monto", "importe", "pago", "amount", "total"),
    "description": ("descripcion", "concepto", "detalle", "description"),
    "category": ("categoria", "tipo", "category"),
}

MAX_AMOUNT_CENTS = 99_999_999_999
MAX_DESCRIPTION_LENGTH = 200
MAX_CATEGORY_NAME_LENGTH = 80

_DATE_DMY_SLASH = re.compile(r"^(\d{1,2})/(\d{1,2})/(\d{2}|\d{4})$")
_DATE_DMY_DASH = re.compile(r"^(\d{1,2})-(\d{1,2})-(\d{4})$")
_DATE_YMD = re.compile(r"^(\d{4})-(\d{1,2})-(\d{1,2})$")
_NUMBER_CHARS = re.compile(r"^\d[\d.,]*$")
_GROUPED_DOTS = re.compile(r"^\d{1,3}(\.\d{3})+$")
_GROUPED_COMMAS = re.compile(r"^\d{1,3}(,\d{3})+$")
_COMMA_DECIMAL = re.compile(r",\d{1,2}$")


class ImportFileError(Exception):
    """Error de dominio al validar o interpretar el archivo importado."""

    def __init__(self, code: str, message: str, *, status_code: int = 422) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.status_code = status_code


@dataclass(frozen=True)
class RawRow:
    """Fila cruda del archivo conservando su número original."""

    row_number: int
    values: dict[str, str]


@dataclass(frozen=True)
class ParsedTable:
    """Contenido tabular mínimo necesario para mapear y recalcular."""

    columns: list[str]
    rows: list[RawRow]


def strip_accents(text: str) -> str:
    decomposed = unicodedata.normalize("NFKD", text)
    return "".join(char for char in decomposed if unicodedata.category(char) != "Mn")


def normalize_header(value: str) -> str:
    return " ".join(strip_accents(value).casefold().split())


def normalize_match_text(value: str) -> str:
    return " ".join(strip_accents(value).casefold().split())


def normalize_category_aliases(name: str) -> tuple[str, ...]:
    """Claves de coincidencia: nombre completo y primer segmento antes de "/"."""
    full = normalize_match_text(name)
    if not full:
        return ()
    aliases = [full]
    primary = normalize_match_text(name.split("/", 1)[0])
    if primary and primary != full:
        aliases.append(primary)
    return tuple(aliases)


def detect_mapping(columns: Sequence[str]) -> dict[str, int | None]:
    """Asigna la primera columna cuya cabecera coincida con un alias conocido."""
    normalized = [normalize_header(column) for column in columns]
    mapping: dict[str, int | None] = {role: None for role in ROLES}
    for role in ROLES:
        aliases = {normalize_header(alias) for alias in HEADER_ALIASES[role]}
        for index, header in enumerate(normalized):
            if header and header in aliases:
                mapping[role] = index
                break
    return mapping


def parse_date_value(value: str, today: date) -> date:
    """Interpreta fechas admitidas (dd/mm/aaaa, d/m/aa, aaaa-mm-dd, dd-mm-aaaa)."""
    text = value.strip()
    if not text:
        raise ValueError("La fecha está vacía.")
    day: int
    month: int
    year: int
    match = _DATE_DMY_SLASH.match(text)
    if match:
        day, month, year = int(match.group(1)), int(match.group(2)), int(match.group(3))
        if len(match.group(3)) == 2:
            year += 2000
    else:
        match = _DATE_DMY_DASH.match(text)
        if match:
            day, month, year = int(match.group(1)), int(match.group(2)), int(match.group(3))
        else:
            match = _DATE_YMD.match(text)
            if not match:
                raise ValueError("La fecha no tiene un formato reconocido.")
            year, month, day = int(match.group(1)), int(match.group(2)), int(match.group(3))
    try:
        parsed = date(year, month, day)
    except ValueError:
        raise ValueError("La fecha no existe.") from None
    if parsed > today:
        raise ValueError("La fecha no puede ser futura.")
    return parsed


def _strip_currency_prefix(text: str) -> str:
    rest = text.lstrip()
    upper = rest[:3].upper()
    if upper.startswith("S/") and len(rest) >= 2:
        rest = rest[2:]
        if rest.startswith("."):
            rest = rest[1:]
        return rest.lstrip()
    while rest:
        category = unicodedata.category(rest[0])
        if category == "Sc" or rest[0] == " ":
            rest = rest[1:]
            continue
        break
    return rest


def parse_amount_cents(value: str) -> int:
    """Convierte un monto textual a céntimos enteros sin usar punto flotante."""
    text = value.strip()
    if not text:
        raise ValueError("El monto está vacío.")
    rest = _strip_currency_prefix(text).strip()
    if rest.startswith("-"):
        raise ValueError("El monto debe ser mayor que cero.")
    if not rest:
        raise ValueError("El monto no es válido.")
    compact = re.sub(r"\s+", "", rest)
    if not compact or not _NUMBER_CHARS.fullmatch(compact):
        raise ValueError("El monto no es válido.")

    has_dot = "." in compact
    has_comma = "," in compact
    integer_part: str
    fractional_part: str

    if has_dot and has_comma:
        decimal_sep = "." if compact.rfind(".") > compact.rfind(",") else ","
        thousand_sep = "," if decimal_sep == "." else "."
        if compact.count(decimal_sep) != 1:
            raise ValueError("El monto no es válido.")
        integer_part, fractional_part = compact.split(decimal_sep)
        if not fractional_part:
            raise ValueError("El monto no es válido.")
        grouping = _GROUPED_DOTS if thousand_sep == "." else _GROUPED_COMMAS
        if thousand_sep in integer_part:
            if not grouping.fullmatch(integer_part):
                raise ValueError("El monto no es válido.")
            integer_part = integer_part.replace(thousand_sep, "")
        elif not integer_part.isdigit():
            raise ValueError("El monto no es válido.")
    elif has_comma:
        if _COMMA_DECIMAL.search(compact) and compact.count(",") == 1:
            integer_part, fractional_part = compact.split(",")
        else:
            if not _GROUPED_COMMAS.fullmatch(compact):
                raise ValueError("El monto no es válido.")
            integer_part = compact.replace(",", "")
            fractional_part = ""
    elif has_dot:
        if compact.count(".") != 1:
            raise ValueError("El monto no es válido.")
        integer_part, fractional_part = compact.split(".")
        if not fractional_part:
            raise ValueError("El monto no es válido.")
    else:
        integer_part = compact
        fractional_part = ""

    if not integer_part.isdigit() or (fractional_part and not fractional_part.isdigit()):
        raise ValueError("El monto no es válido.")
    fractional_part = fractional_part.rstrip("0")
    if len(fractional_part) > 2:
        raise ValueError("El monto no puede tener más de 2 decimales.")
    fractional_part = fractional_part.ljust(2, "0")
    cents = int(integer_part) * 100 + int(fractional_part)
    if cents <= 0:
        raise ValueError("El monto debe ser mayor que cero.")
    if cents > MAX_AMOUNT_CENTS:
        raise ValueError("El monto supera el máximo permitido.")
    return cents


def parse_description(value: str) -> str | None:
    cleaned = value.strip()
    if not cleaned:
        return None
    if len(cleaned) > MAX_DESCRIPTION_LENGTH:
        raise ValueError("La descripción no puede superar 200 caracteres.")
    return cleaned


def duplicate_key(
    paid_on: date,
    amount_cents: int,
    description: str | None,
) -> tuple[date, int, str]:
    return (paid_on, amount_cents, normalize_match_text(description or ""))


def clean_filename(filename: str | None) -> str:
    raw = (filename or "").replace("\\", "/").split("/")[-1].strip()
    return raw[:255]


def validate_extension(filename: str | None) -> Literal["csv", "xlsx"]:
    name = clean_filename(filename)
    lowered = name.casefold()
    if lowered.endswith(".csv"):
        return "csv"
    if lowered.endswith(".xlsx"):
        return "xlsx"
    raise ImportFileError(
        "unsupported_file_type",
        "Solo se admiten archivos CSV (.csv) o Excel (.xlsx).",
        status_code=415,
    )


def _decode_csv(data: bytes) -> str:
    if b"\x00" in data:
        raise ImportFileError("invalid_import_file", "El archivo CSV no es válido.")
    try:
        return data.decode("utf-8-sig")
    except UnicodeDecodeError:
        try:
            return data.decode("cp1252")
        except UnicodeDecodeError:
            raise ImportFileError(
                "invalid_import_file",
                "No se pudo leer el CSV: la codificación no es válida.",
            ) from None


def _is_blank_row(values: Sequence[str]) -> bool:
    return all(not value.strip() for value in values)


def _table_from_rows(
    *,
    raw_rows: Sequence[tuple[int, list[str]]],
    max_rows: int,
    max_columns: int,
) -> ParsedTable:
    non_empty = [row for row in raw_rows if not _is_blank_row(row[1])]
    if not non_empty:
        raise ImportFileError("invalid_import_file", "El archivo está vacío.")
    header_number, headers = non_empty[0]
    del header_number
    data_rows = non_empty[1:]
    if not data_rows:
        raise ImportFileError(
            "invalid_import_file",
            "El archivo no contiene filas de datos.",
        )
    if len(data_rows) > max_rows:
        raise ImportFileError(
            "invalid_import_file",
            f"El archivo supera el máximo de {max_rows} filas de datos.",
        )
    width = max(len(headers), *(len(values) for _, values in data_rows))
    if width > max_columns:
        raise ImportFileError(
            "invalid_import_file",
            f"El archivo supera el máximo de {max_columns} columnas.",
        )
    columns = [header.strip() for header in headers] + [""] * (width - len(headers))
    rows: list[RawRow] = []
    for row_number, values in data_rows:
        padded = list(values) + [""] * (width - len(values))
        rows.append(
            RawRow(
                row_number=row_number,
                values={str(index): value for index, value in enumerate(padded)},
            )
        )
    return ParsedTable(columns=columns, rows=rows)


def parse_csv(
    data: bytes,
    *,
    max_rows: int,
    max_columns: int,
) -> ParsedTable:
    text = _decode_csv(data)
    reader = csv.reader(io.StringIO(text, newline=""))
    raw_rows: list[tuple[int, list[str]]] = []
    try:
        for row_number, values in enumerate(reader, start=1):
            if len(values) > max_columns:
                raise ImportFileError(
                    "invalid_import_file",
                    f"El archivo supera el máximo de {max_columns} columnas.",
                )
            raw_rows.append((row_number, values))
    except csv.Error:
        raise ImportFileError("invalid_import_file", "El archivo CSV no es válido.") from None
    return _table_from_rows(raw_rows=raw_rows, max_rows=max_rows, max_columns=max_columns)


def _cell_to_text(value: object) -> str:
    if value is None:
        return ""
    if isinstance(value, datetime):
        return value.date().isoformat()
    if isinstance(value, date):
        return value.isoformat()
    if isinstance(value, bool):
        return "true" if value else "false"
    if isinstance(value, int):
        return str(value)
    if isinstance(value, float):
        if not math.isfinite(value):
            return ""
        if value.is_integer():
            return str(int(value))
        try:
            return format(Decimal(str(value)), "f")
        except InvalidOperation:
            return str(value)
    if isinstance(value, Decimal):
        return format(value, "f")
    return str(value)


def _validate_xlsx_container(data: bytes, max_uncompressed_bytes: int) -> None:
    try:
        with zipfile.ZipFile(io.BytesIO(data)) as archive:
            entries = archive.infolist()
            if not entries:
                raise ImportFileError("invalid_import_file", "El archivo XLSX no es válido.")
            if sum(entry.file_size for entry in entries) > max_uncompressed_bytes:
                raise ImportFileError(
                    "invalid_import_file",
                    "El archivo XLSX tiene un contenido demasiado grande.",
                )
            names = {entry.filename for entry in entries}
            if "[Content_Types].xml" not in names or not any(
                name.startswith("xl/") for name in names
            ):
                raise ImportFileError("invalid_import_file", "El archivo no es un XLSX válido.")
    except zipfile.BadZipFile:
        raise ImportFileError("invalid_import_file", "El archivo XLSX no es válido.") from None
    except OSError:
        raise ImportFileError("invalid_import_file", "El archivo XLSX no es válido.") from None


def parse_xlsx(
    data: bytes,
    *,
    max_rows: int,
    max_columns: int,
    max_uncompressed_bytes: int,
) -> ParsedTable:
    _validate_xlsx_container(data, max_uncompressed_bytes)
    try:
        workbook = load_workbook(
            io.BytesIO(data),
            read_only=True,
            data_only=True,
        )
    except Exception:
        raise ImportFileError("invalid_import_file", "El archivo XLSX no es válido.") from None
    try:
        if not workbook.worksheets:
            raise ImportFileError("invalid_import_file", "El archivo XLSX no tiene hojas.")
        sheet = workbook.worksheets[0]
        raw_rows: list[tuple[int, list[str]]] = []
        non_empty_count = 0
        for row_number, row in enumerate(sheet.iter_rows(values_only=True), start=1):
            values = [_cell_to_text(cell) for cell in row]
            if _is_blank_row(values):
                raw_rows.append((row_number, values))
                continue
            non_empty_count += 1
            if len(values) > max_columns:
                raise ImportFileError(
                    "invalid_import_file",
                    f"El archivo supera el máximo de {max_columns} columnas.",
                )
            if non_empty_count > max_rows + 1:
                raise ImportFileError(
                    "invalid_import_file",
                    f"El archivo supera el máximo de {max_rows} filas de datos.",
                )
            raw_rows.append((row_number, values))
    except ImportFileError:
        raise
    except Exception:
        raise ImportFileError("invalid_import_file", "El archivo XLSX no es válido.") from None
    finally:
        workbook.close()
    return _table_from_rows(raw_rows=raw_rows, max_rows=max_rows, max_columns=max_columns)


def parse_table(
    data: bytes,
    *,
    file_kind: Literal["csv", "xlsx"],
    max_rows: int,
    max_columns: int,
    max_uncompressed_bytes: int,
) -> ParsedTable:
    if file_kind == "csv":
        return parse_csv(data, max_rows=max_rows, max_columns=max_columns)
    return parse_xlsx(
        data,
        max_rows=max_rows,
        max_columns=max_columns,
        max_uncompressed_bytes=max_uncompressed_bytes,
    )
