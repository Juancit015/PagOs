"""Pruebas unitarias del parser y la normalización de importaciones."""

import io
import zipfile
from datetime import date
from pathlib import Path

import pytest

from app.modules.imports import parser

FIXTURES = Path(__file__).parent / "fixtures" / "imports"


def _read(name: str) -> bytes:
    return (FIXTURES / name).read_bytes()


def test_parse_csv_utf8_bom_and_detect_columns() -> None:
    table = parser.parse_table(
        _read("utf8_bom.csv"),
        file_kind="csv",
        max_rows=5000,
        max_columns=50,
        max_uncompressed_bytes=50 * 1024 * 1024,
    )

    assert table.columns == ["Fecha", "Importe", "Descripción", "Categoría"]
    assert len(table.rows) == 2
    assert table.rows[0].row_number == 2
    assert table.rows[0].values["1"] == "80.50"
    assert table.rows[1].values["2"] == " Servicio de gasfitería "
    assert parser.detect_mapping(table.columns) == {
        "date": 0,
        "amount": 1,
        "description": 2,
        "category": 3,
    }


def test_parse_csv_cp1252_fallback() -> None:
    table = parser.parse_table(
        _read("cp1252.csv"),
        file_kind="csv",
        max_rows=5000,
        max_columns=50,
        max_uncompressed_bytes=50 * 1024 * 1024,
    )

    assert table.columns == ["Fecha", "Importe", "Descripción", "Categoría"]
    assert table.rows[0].values["2"] == "Café con leche"
    assert parser.parse_amount_cents(table.rows[0].values["1"]) == 8050


def test_detect_mapping_alternative_headers_and_case_accents() -> None:
    table = parser.parse_table(
        _read("alternative_headers.csv"),
        file_kind="csv",
        max_rows=5000,
        max_columns=50,
        max_uncompressed_bytes=50 * 1024 * 1024,
    )

    assert parser.detect_mapping(table.columns) == {
        "date": 0,
        "amount": 1,
        "description": 2,
        "category": 3,
    }
    assert parser.detect_mapping(["  FECHA  ", "Importe", "Descripción", "Categoría"]) == {
        "date": 0,
        "amount": 1,
        "description": 2,
        "category": 3,
    }
    assert parser.detect_mapping(["Col1", "Col2"]) == {
        "date": None,
        "amount": None,
        "description": None,
        "category": None,
    }


def test_parse_xlsx_uses_first_sheet_only() -> None:
    table = parser.parse_table(
        _read("two_sheets.xlsx"),
        file_kind="xlsx",
        max_rows=5000,
        max_columns=50,
        max_uncompressed_bytes=50 * 1024 * 1024,
    )

    assert table.columns == ["Fecha", "Importe", "Descripción", "Categoría"]
    assert len(table.rows) == 2
    assert table.rows[0].values["0"] == "2026-03-05"
    assert table.rows[0].values["1"] == "80.5"
    assert table.rows[0].values["2"] == "Jornal desde Excel"
    assert table.rows[1].values["0"] == "06/03/2026"
    assert table.rows[1].values["1"] == "S/ 1,234.56"
    assert all("No debe importarse" not in row.values.values() for row in table.rows)


def test_parse_empty_rows_preserve_row_numbers() -> None:
    data = b"Fecha,Importe,Descripcion\n\n05/03/2026,80,Jornal\n,,\n06/03/2026,20,Servicio\n"
    table = parser.parse_csv(data, max_rows=5000, max_columns=50)

    assert [row.row_number for row in table.rows] == [3, 5]
    assert table.rows[0].values["0"] == "05/03/2026"


def test_reject_unsupported_extensions() -> None:
    for filename in ("datos.xls", "datos.txt", "datos", "datos.csv.exe"):
        with pytest.raises(parser.ImportFileError) as exc_info:
            parser.validate_extension(filename)
        assert exc_info.value.status_code == 415
        assert exc_info.value.code == "unsupported_file_type"
    assert parser.validate_extension("C:\\fakepath\\Ingresos.CSV") == "csv"
    assert parser.validate_extension("libro.XLSX") == "xlsx"


def test_reject_corrupt_and_illegible_files() -> None:
    with pytest.raises(parser.ImportFileError) as csv_error:
        parser.parse_csv(b"\x81\x8d\x90", max_rows=5000, max_columns=50)
    assert csv_error.value.code == "invalid_import_file"

    with pytest.raises(parser.ImportFileError) as nul_error:
        parser.parse_csv(b"Fecha,Importe\n2026-01-01,1\x00", max_rows=5000, max_columns=50)
    assert nul_error.value.code == "invalid_import_file"

    with pytest.raises(parser.ImportFileError) as xlsx_error:
        parser.parse_xlsx(
            b"no es un zip",
            max_rows=5000,
            max_columns=50,
            max_uncompressed_bytes=50 * 1024 * 1024,
        )
    assert xlsx_error.value.code == "invalid_import_file"

    with pytest.raises(parser.ImportFileError):
        parser.parse_csv(b"Fecha,Importe\n", max_rows=5000, max_columns=50)

    with pytest.raises(parser.ImportFileError):
        parser.parse_csv(b"", max_rows=5000, max_columns=50)


def test_xlsx_rejects_zip_container_over_uncompressed_limit() -> None:
    # Un ZIP válido con una entrada que declara un tamaño descomprimido grande.
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", compression=zipfile.ZIP_DEFLATED) as archive:
        archive.writestr("[Content_Types].xml", "x")
        archive.writestr("xl/workbook.xml", "x" * 5000)
    data = buffer.getvalue()

    with pytest.raises(parser.ImportFileError) as exc_info:
        parser.parse_xlsx(
            data,
            max_rows=5000,
            max_columns=50,
            max_uncompressed_bytes=1000,
        )
    assert exc_info.value.code == "invalid_import_file"


def test_limits_rows_and_columns() -> None:
    header = "Fecha,Importe\n"
    many_rows = (
        header + "".join(f"2026-03-{((index % 28) + 1):02d},{index + 1}\n" for index in range(5001))
    ).encode()

    with pytest.raises(parser.ImportFileError) as rows_error:
        parser.parse_csv(many_rows, max_rows=5000, max_columns=50)
    assert rows_error.value.code == "invalid_import_file"

    cols = ",".join(f"c{index}" for index in range(51))
    with pytest.raises(parser.ImportFileError) as cols_error:
        parser.parse_csv(
            f"{cols}\n{','.join('1' for _ in range(51))}\n".encode(),
            max_rows=5000,
            max_columns=50,
        )
    assert cols_error.value.code == "invalid_import_file"

    wide_row = b"Fecha,Importe\n2026-03-05," + b",".join(b"1" for _ in range(60)) + b"\n"
    with pytest.raises(parser.ImportFileError):
        parser.parse_csv(wide_row, max_rows=5000, max_columns=50)

    exact = parser.parse_csv(
        b"Fecha,Importe\n2026-03-05,1\n",
        max_rows=1,
        max_columns=2,
    )
    assert len(exact.rows) == 1


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("05/03/2026", date(2026, 3, 5)),
        ("5/3/26", date(2026, 3, 5)),
        ("2026-03-05", date(2026, 3, 5)),
        ("05-03-2026", date(2026, 3, 5)),
        (" 5/3/2026 ", date(2026, 3, 5)),
        ("01/01/2024", date(2024, 1, 1)),
    ],
)
def test_parse_date_valid_variants(raw: str, expected: date) -> None:
    assert parser.parse_date_value(raw, date(2026, 12, 31)) == expected


@pytest.mark.parametrize(
    ("raw", "message"),
    [
        ("31/02/2026", "no existe"),
        ("2026-13-01", "no existe"),
        ("01/01/2027", "futura"),
        ("2026/03/05", "formato"),
        ("", "vacía"),
        ("mañana", "formato"),
    ],
)
def test_parse_date_invalid_and_future(raw: str, message: str) -> None:
    with pytest.raises(ValueError, match=message):
        parser.parse_date_value(raw, date(2026, 12, 31))


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("80", 8000),
        ("80.50", 8050),
        ("80,50", 8050),
        ("S/ 1,234.56", 123456),
        ("$ 1.234,56", 123456),
        ("S/. 80", 8000),
        ("€ 12,5", 1250),
        ("  1 234,5 ", 123450),
        ("0.50", 50),
        ("80.500", 8050),
        ("999,999,999.99", 99_999_999_999),
    ],
)
def test_parse_amount_valid(raw: str, expected: int) -> None:
    assert parser.parse_amount_cents(raw) == expected


@pytest.mark.parametrize(
    "raw",
    [
        "",
        "abc",
        "0",
        "0.00",
        "-10",
        "$ -10",
        "12.345",
        "12,3456",
        "1,23,456",
        "1.234.567",
        "100000000000.00",
        "1,234.567",
        "80.",
    ],
)
def test_parse_amount_invalid(raw: str) -> None:
    with pytest.raises(ValueError):
        parser.parse_amount_cents(raw)


def test_description_and_normalization_helpers() -> None:
    assert parser.parse_description("  Jornal del día  ") == "Jornal del día"
    assert parser.parse_description("   ") is None
    with pytest.raises(ValueError, match="200"):
        parser.parse_description("x" * 201)
    assert parser.parse_description("x" * 200) == "x" * 200

    assert parser.normalize_category_aliases("Jornal / trabajo diario") == (
        "jornal / trabajo diario",
        "jornal",
    )
    assert parser.duplicate_key(date(2026, 3, 5), 8000, "  JORNAL   Diario ") == (
        date(2026, 3, 5),
        8000,
        "jornal diario",
    )
    assert parser.duplicate_key(date(2026, 3, 5), 8000, None) == (date(2026, 3, 5), 8000, "")
