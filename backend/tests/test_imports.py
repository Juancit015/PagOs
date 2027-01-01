"""Pruebas de API del flujo de importación CSV/XLSX."""

import hashlib
import uuid
from datetime import UTC, date, datetime, timedelta
from pathlib import Path
from typing import cast

import pytest
from fastapi.testclient import TestClient
from httpx import Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.modules.categories.constants import system_category_id
from app.modules.imports import repository as imports_repository
from app.modules.imports import service as imports_service
from app.modules.imports.models import Import, ImportRow
from app.modules.payments.models import Payment
from tests.support import login, register_and_login

IMPORTS_URL = "/api/v1/imports"
FIXTURES = Path(__file__).parent / "fixtures" / "imports"
FIXED_NOW = datetime(2026, 12, 31, 15, 0, tzinfo=UTC)


def _fixture_bytes(name: str) -> bytes:
    return (FIXTURES / name).read_bytes()


def _upload(
    client: TestClient,
    filename: str,
    content: bytes,
    content_type: str = "application/octet-stream",
) -> Response:
    return cast(
        Response,
        client.post(
            IMPORTS_URL,
            files={"file": (filename, content, content_type)},
        ),
    )


def _logout(client: TestClient) -> None:
    assert client.post("/api/v1/auth/logout").status_code == 204


def _me_id(client: TestClient) -> uuid.UUID:
    response = client.get("/api/v1/auth/me")
    assert response.status_code == 200
    return uuid.UUID(str(response.json()["id"]))


def _fixed_clock(monkeypatch: pytest.MonkeyPatch) -> list[datetime]:
    current = [FIXED_NOW]

    def _now() -> datetime:
        return current[0]

    monkeypatch.setattr(imports_service, "_utcnow", _now)
    return current


def _insert_payment(
    db_session: Session,
    *,
    user_id: uuid.UUID,
    amount_cents: int = 8000,
    paid_on: date = date(2026, 3, 5),
    description: str | None = "Jornal diario",
) -> Payment:
    payment = Payment(
        id=uuid.uuid4(),
        user_id=user_id,
        amount_cents=amount_cents,
        currency_code="USD",
        paid_on=paid_on,
        description=description,
        source="manual",
        created_at=FIXED_NOW,
        updated_at=FIXED_NOW,
    )
    db_session.add(payment)
    db_session.commit()
    return payment


def _csv(*lines: str) -> bytes:
    return ("\n".join(lines) + "\n").encode("utf-8")


def _payment_count(db_session: Session) -> int:
    return len(db_session.scalars(select(Payment)).all())


# --- Autenticación y carga ---------------------------------------------------


def test_imports_require_authentication(client: TestClient) -> None:
    missing_id = "00000000-0000-0000-0000-000000000099"
    assert client.get(IMPORTS_URL).status_code == 401
    assert _upload(client, "datos.csv", b"Fecha,Importe\n").status_code == 401
    assert client.get(f"{IMPORTS_URL}/{missing_id}").status_code == 401
    assert client.get(f"{IMPORTS_URL}/{missing_id}/rows").status_code == 401
    assert (
        client.put(f"{IMPORTS_URL}/{missing_id}/mapping", json={"mapping": {}}).status_code == 401
    )
    assert client.post(f"{IMPORTS_URL}/{missing_id}/confirm").status_code == 401
    assert client.delete(f"{IMPORTS_URL}/{missing_id}").status_code == 401


def test_upload_csv_utf8_bom_creates_draft_without_storing_file(
    client: TestClient,
    db_session: Session,
    uploads_dir: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _fixed_clock(monkeypatch)
    register_and_login(client)
    data = _fixture_bytes("utf8_bom.csv")

    response = _upload(client, "C:\\fakepath\\ingresos marzo.csv", data, "text/csv")

    assert response.status_code == 201, response.text
    body = response.json()
    assert body["status"] == "draft"
    assert body["original_filename"] == "ingresos marzo.csv"
    assert body["currency_code"] == "USD"
    assert body["skip_duplicates"] is True
    assert body["pending_mapping"] is False
    assert body["columns"] == ["Fecha", "Importe", "Descripción", "Categoría"]
    assert body["mapping"] == {"date": 0, "amount": 1, "description": 2, "category": 3}
    assert body["summary"] == {
        "total": 2,
        "valid": 2,
        "error": 0,
        "duplicate": 0,
        "imported": 0,
        "skipped": 0,
    }
    assert body["created_at"].startswith("2026-12-31T15:00:00")
    assert body["expires_at"].startswith("2027-01-01T15:00:00")
    assert body["confirmed_at"] is None

    # No se almacena el archivo original en uploads.
    assert not uploads_dir.exists() or not any(uploads_dir.rglob("*"))

    stored = db_session.get(Import, uuid.UUID(body["id"]))
    assert stored is not None
    assert stored.file_hash == hashlib.sha256(data).hexdigest()
    assert stored.original_filename == "ingresos marzo.csv"
    rows = db_session.scalars(
        select(ImportRow).where(ImportRow.import_id == stored.id).order_by(ImportRow.row_number)
    ).all()
    assert [row.row_number for row in rows] == [2, 3]
    assert all(row.payment_id is None and row.status == "valid" for row in rows)

    rows_response = client.get(f"{IMPORTS_URL}/{body['id']}/rows")
    assert rows_response.status_code == 200
    rows_body = rows_response.json()
    assert rows_body["total"] == 2
    first = rows_body["items"][0]
    assert first["row_number"] == 2
    assert first["raw"]["0"] == "05/03/2026"
    assert first["parsed_date"] == "2026-03-05"
    assert first["parsed_amount_cents"] == 8050
    assert first["parsed_description"] == "Jornal de hoy"
    assert first["category_id"] == str(system_category_id("jornal"))
    assert first["category_name"] == "Jornal / trabajo diario"
    assert first["status"] == "valid"
    assert first["error_message"] is None
    assert first["warning"] is None
    second = rows_body["items"][1]
    assert second["parsed_amount_cents"] == 123456
    assert second["parsed_description"] == "Servicio de gasfitería"
    assert second["category_name"] == "Servicios"


def test_upload_xlsx_reads_first_sheet(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _fixed_clock(monkeypatch)
    register_and_login(client)

    response = _upload(
        client,
        "libro.xlsx",
        _fixture_bytes("two_sheets.xlsx"),
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    )

    assert response.status_code == 201, response.text
    body = response.json()
    assert body["summary"]["total"] == 2
    assert body["summary"]["valid"] == 2
    assert body["pending_mapping"] is False
    rows = client.get(f"{IMPORTS_URL}/{body['id']}/rows").json()["items"]
    assert rows[0]["parsed_date"] == "2026-03-05"
    assert rows[0]["parsed_amount_cents"] == 8050
    assert rows[0]["parsed_description"] == "Jornal desde Excel"
    assert rows[1]["parsed_amount_cents"] == 123456
    assert all("No debe importarse" not in str(row["raw"]) for row in rows)


def test_reject_unsupported_corrupt_and_oversized_files(
    client: TestClient,
    db_session: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _fixed_clock(monkeypatch)
    register_and_login(client)

    xls = _upload(client, "datos.xls", b"contenido xls", "application/vnd.ms-excel")
    assert xls.status_code == 415
    assert xls.json()["code"] == "unsupported_file_type"

    txt = _upload(client, "datos.txt", b"Fecha,Importe\n")
    assert txt.status_code == 415
    assert txt.json()["code"] == "unsupported_file_type"

    corrupt = _upload(client, "roto.xlsx", b"no es un zip")
    assert corrupt.status_code == 422
    assert corrupt.json()["code"] == "invalid_import_file"

    bad_encoding = _upload(client, "malo.csv", b"\x81\x8d\x90")
    assert bad_encoding.status_code == 422
    assert bad_encoding.json()["code"] == "invalid_import_file"

    too_large = _upload(client, "grande.csv", b"a" * (2 * 1024 * 1024 + 1))
    assert too_large.status_code == 413
    assert too_large.json()["code"] == "file_too_large"

    many_rows = _csv(
        "Fecha,Importe",
        *[f"2026-03-{(index % 28) + 1:02d},{index + 1}" for index in range(5001)],
    )
    too_many_rows = _upload(client, "filas.csv", many_rows)
    assert too_many_rows.status_code == 422
    assert too_many_rows.json()["code"] == "invalid_import_file"

    columns = [f"c{index}" for index in range(51)]
    too_wide = _upload(
        client,
        "columnas.csv",
        _csv(",".join(columns), ",".join("1" for _ in columns)),
    )
    assert too_wide.status_code == 422
    assert too_wide.json()["code"] == "invalid_import_file"

    assert client.get(IMPORTS_URL).json()["total"] == 0
    assert db_session.scalars(select(Import)).all() == []


# --- Mapeo y normalización ---------------------------------------------------


def test_pending_mapping_and_manual_update(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _fixed_clock(monkeypatch)
    register_and_login(client)
    content = _csv(
        "Columna A,Columna B,Columna C",
        "05/03/2026,80,Cobro de prueba",
    )

    uploaded = _upload(client, "sin_alias.csv", content)
    assert uploaded.status_code == 201, uploaded.text
    draft = uploaded.json()
    assert draft["pending_mapping"] is True
    assert draft["mapping"] == {
        "date": None,
        "amount": None,
        "description": None,
        "category": None,
    }
    assert draft["summary"]["error"] == 1
    assert draft["summary"]["valid"] == 0
    rows = client.get(f"{IMPORTS_URL}/{draft['id']}/rows").json()["items"]
    assert rows[0]["status"] == "error"
    assert rows[0]["error_message"] == "Mapeo pendiente."

    # Mapeo incompleto y columna inexistente no modifican el borrador.
    incomplete = client.put(
        f"{IMPORTS_URL}/{draft['id']}/mapping",
        json={"mapping": {"date": 0, "amount": None}},
    )
    assert incomplete.status_code == 422
    assert incomplete.json()["code"] == "invalid_mapping"

    out_of_range = client.put(
        f"{IMPORTS_URL}/{draft['id']}/mapping",
        json={"mapping": {"date": 0, "amount": 9, "description": 2, "category": None}},
    )
    assert out_of_range.status_code == 422
    assert out_of_range.json()["code"] == "invalid_mapping"

    unchanged = client.get(f"{IMPORTS_URL}/{draft['id']}").json()
    assert unchanged["pending_mapping"] is True
    assert unchanged["mapping"]["amount"] is None

    mapped = client.put(
        f"{IMPORTS_URL}/{draft['id']}/mapping",
        json={
            "mapping": {"date": 0, "amount": 1, "description": 2, "category": None},
            "skip_duplicates": True,
        },
    )
    assert mapped.status_code == 200, mapped.text
    updated = mapped.json()
    assert updated["pending_mapping"] is False
    assert updated["summary"] == {
        "total": 1,
        "valid": 1,
        "error": 0,
        "duplicate": 0,
        "imported": 0,
        "skipped": 0,
    }
    mapped_rows = client.get(f"{IMPORTS_URL}/{draft['id']}/rows").json()["items"]
    assert mapped_rows[0]["status"] == "valid"
    assert mapped_rows[0]["parsed_date"] == "2026-03-05"
    assert mapped_rows[0]["parsed_amount_cents"] == 8000
    assert mapped_rows[0]["parsed_description"] == "Cobro de prueba"
    assert mapped_rows[0]["category_id"] is None


def test_validation_errors_categories_and_warnings(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _fixed_clock(monkeypatch)
    register_and_login(client)
    own_category = client.post("/api/v1/categories", json={"name": "Delivery"}).json()
    inactive_category = client.post("/api/v1/categories", json={"name": "Cursos"}).json()
    assert client.delete(f"/api/v1/categories/{inactive_category['id']}").status_code == 204

    content = _csv(
        "Fecha,Importe,Descripción,Categoría",
        "05/03/2026,80,Jornal diario,Jornal",
        "06/03/2026,90,Cobro con tilde,jornál",
        "07/03/2026,70,Entrega a domicilio,DELIVERY",
        "08/03/2026,50,Categoría inactiva,Cursos",
        "09/03/2026,60,Categoría rara,Inventada",
        f"10/03/2026,40,{'x' * 201},Ventas",
        "11/03/2026,0,Cero,Ventas",
        "12/03/2026,1.234,Tres decimales,Ventas",
        "13/03/2026,10,negativo,Ventas",
        "32/01/2026,20,Fecha imposible,Ventas",
        "31/12/2099,20,Fecha futura,Ventas",
    ).replace(b",10,negativo", b",-10,negativo")

    response = _upload(client, "mixto.csv", content)
    assert response.status_code == 201, response.text
    body = response.json()
    assert body["summary"] == {
        "total": 11,
        "valid": 5,
        "error": 6,
        "duplicate": 0,
        "imported": 0,
        "skipped": 0,
    }
    rows = client.get(f"{IMPORTS_URL}/{body['id']}/rows", params={"limit": 100}).json()
    assert rows["total"] == 11
    items = rows["items"]
    assert items[0]["category_id"] == str(system_category_id("jornal"))
    assert items[1]["category_id"] == str(system_category_id("jornal"))
    assert items[1]["parsed_description"] == "Cobro con tilde"
    assert items[2]["category_id"] == own_category["id"]
    assert items[3]["category_id"] is None
    assert "Categoría no encontrada" in items[3]["warning"]
    assert items[4]["category_id"] is None
    assert "Inventada" in items[4]["warning"]
    assert items[5]["status"] == "error"
    assert "200" in items[5]["error_message"]
    assert all(item["status"] == "error" for item in items[6:])
    assert "mayor que cero" in items[6]["error_message"]
    assert "2 decimales" in items[7]["error_message"]
    assert "mayor que cero" in items[8]["error_message"]
    assert "existe" in items[9]["error_message"]
    assert "futura" in items[10]["error_message"]

    # Filas paginadas y filtro por estado.
    page = client.get(
        f"{IMPORTS_URL}/{body['id']}/rows",
        params={"limit": 2, "offset": 1},
    ).json()
    assert page["total"] == 11
    assert [item["row_number"] for item in page["items"]] == [3, 4]
    only_errors = client.get(
        f"{IMPORTS_URL}/{body['id']}/rows",
        params={"status": "error", "limit": 100},
    ).json()
    assert only_errors["total"] == 6
    assert all(item["status"] == "error" for item in only_errors["items"])


def test_duplicates_against_existing_payments_and_within_file(
    client: TestClient,
    db_session: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _fixed_clock(monkeypatch)
    register_and_login(client)
    user_id = _me_id(client)
    existing = _insert_payment(db_session, user_id=user_id)
    content = _csv(
        "Fecha,Importe,Descripción,Categoría",
        "05/03/2026,80,Jornal diario,Jornal",
        "06/03/2026,90,  SERVICIO   nuevo  ,Servicios",
        "06/03/2026,90,servicio nuevo,Servicios",
    )

    uploaded = _upload(client, "duplicados.csv", content)
    assert uploaded.status_code == 201, uploaded.text
    body = uploaded.json()
    assert body["summary"] == {
        "total": 3,
        "valid": 1,
        "error": 0,
        "duplicate": 2,
        "imported": 0,
        "skipped": 2,
    }
    items = client.get(f"{IMPORTS_URL}/{body['id']}/rows").json()["items"]
    assert items[0]["status"] == "duplicate"
    assert items[0]["duplicate_of_payment_id"] == str(existing.id)
    assert items[1]["status"] == "valid"
    assert items[2]["status"] == "duplicate"
    assert items[2]["duplicate_of_payment_id"] is None

    toggled = client.put(
        f"{IMPORTS_URL}/{body['id']}/mapping",
        json={
            "mapping": body["mapping"],
            "skip_duplicates": False,
        },
    )
    assert toggled.status_code == 200, toggled.text
    assert toggled.json()["skip_duplicates"] is False
    assert toggled.json()["summary"] == {
        "total": 3,
        "valid": 1,
        "error": 0,
        "duplicate": 2,
        "imported": 0,
        "skipped": 0,
    }
    assert _payment_count(db_session) == 1

    confirmed = client.post(
        f"{IMPORTS_URL}/{body['id']}/confirm",
        json={"skip_duplicates": False},
    )
    assert confirmed.status_code == 200, confirmed.text
    result = confirmed.json()
    assert result["status"] == "confirmed"
    assert result["summary"] == {
        "total": 3,
        "valid": 0,
        "error": 0,
        "duplicate": 0,
        "imported": 3,
        "skipped": 0,
    }
    assert _payment_count(db_session) == 4


# --- Confirmación, idempotencia y transacción -------------------------------


def test_confirm_creates_payments_and_second_attempt_conflicts(
    client: TestClient,
    db_session: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _fixed_clock(monkeypatch)
    register_and_login(client)
    content = _csv(
        "Fecha,Importe,Descripción,Categoría",
        "20/12/2026,100,Jornal de diciembre,Jornal",
        "21/12/2026,50.50,Servicio de diciembre,Servicios",
        "22/12/2026,0,Error de monto,Ventas",
        "20/12/2026,100,Jornal de diciembre,Jornal",
    )
    uploaded = _upload(client, "diciembre.csv", content).json()
    assert uploaded["summary"]["valid"] == 2
    assert uploaded["summary"]["duplicate"] == 1
    assert uploaded["summary"]["error"] == 1

    confirmed = client.post(f"{IMPORTS_URL}/{uploaded['id']}/confirm")
    assert confirmed.status_code == 200, confirmed.text
    body = confirmed.json()
    assert body["status"] == "confirmed"
    assert body["confirmed_at"].startswith("2026-12-31T15:00:00")
    assert body["summary"] == {
        "total": 4,
        "valid": 0,
        "error": 1,
        "duplicate": 0,
        "imported": 2,
        "skipped": 1,
    }
    rows = client.get(f"{IMPORTS_URL}/{uploaded['id']}/rows").json()["items"]
    assert [row["status"] for row in rows] == ["imported", "imported", "error", "skipped"]
    assert rows[0]["payment_id"] is not None
    assert rows[3]["payment_id"] is None

    payments = db_session.scalars(
        select(Payment).where(Payment.import_id == uuid.UUID(uploaded["id"]))
    ).all()
    assert len(payments) == 2
    assert all(payment.source == "import" for payment in payments)
    assert all(payment.currency_code == "USD" for payment in payments)
    assert {payment.amount_cents for payment in payments} == {10000, 5050}
    assert sum(1 for payment in payments if payment.category_id is not None) == 2

    second = client.post(f"{IMPORTS_URL}/{uploaded['id']}/confirm")
    assert second.status_code == 409
    assert second.json()["code"] == "import_already_confirmed"
    assert _payment_count(db_session) == 2

    # Los pagos aparecen en listados, dashboard y estadísticas.
    listed = client.get(
        "/api/v1/payments",
        params={"from": "2026-12-01", "to": "2026-12-31"},
    ).json()
    assert listed["total"] == 2
    assert {item["source"] for item in listed["items"]} == {"import"}
    assert {item["amount_cents"] for item in listed["items"]} == {10000, 5050}

    dashboard = client.get("/api/v1/dashboard/summary", params={"month": "2026-12"}).json()
    assert dashboard["income_cents"] == 15050
    assert dashboard["payment_count"] == 2
    descriptions = [item["description"] for item in dashboard["recent_payments"]]
    assert "Jornal de diciembre" in descriptions

    stats = client.get(
        "/api/v1/stats/overview",
        params={"from": "2026-12-01", "to": "2026-12-31"},
    ).json()
    assert stats["income_cents"] == 15050
    assert stats["payment_count"] == 2
    breakdown = {item["category_name"]: item for item in stats["categories"]}
    assert breakdown["Jornal / trabajo diario"]["income_cents"] == 10000
    assert breakdown["Servicios"]["income_cents"] == 5050

    # Borrar un pago conserva el snapshot y vacía la referencia.
    payment_id = rows[0]["payment_id"]
    assert client.delete(f"/api/v1/payments/{payment_id}").status_code == 204
    db_session.expire_all()
    after_delete = client.get(f"{IMPORTS_URL}/{uploaded['id']}/rows").json()["items"]
    assert after_delete[0]["status"] == "imported"
    assert after_delete[0]["payment_id"] is None
    assert after_delete[0]["parsed_amount_cents"] == 10000
    assert after_delete[0]["parsed_description"] == "Jornal de diciembre"
    detail = client.get(f"{IMPORTS_URL}/{uploaded['id']}").json()
    assert detail["status"] == "confirmed"
    assert detail["summary"]["imported"] == 2
    assert client.get(f"{IMPORTS_URL}/{uploaded['id']}/rows").status_code == 200
    assert (
        client.get(
            "/api/v1/payments",
            params={"from": "2026-12-01", "to": "2026-12-31"},
        ).json()["total"]
        == 1
    )
    assert client.get(f"/api/v1/payments/{payment_id}").status_code == 404
    assert _payment_count(db_session) == 1


def test_confirm_revalidates_profile_and_categories(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _fixed_clock(monkeypatch)
    register_and_login(client)
    category = client.post("/api/v1/categories", json={"name": "Delivery"}).json()
    content = _csv(
        "Fecha,Importe,Descripción,Categoría",
        "20/12/2026,80,Entrega,Delivery",
    )
    uploaded = _upload(client, "categoria.csv", content).json()
    rows = client.get(f"{IMPORTS_URL}/{uploaded['id']}/rows").json()["items"]
    assert rows[0]["category_id"] == category["id"]

    assert client.patch("/api/v1/profile", json={"currency_code": "PEN"}).status_code == 200
    assert client.delete(f"/api/v1/categories/{category['id']}").status_code == 204

    confirmed = client.post(f"{IMPORTS_URL}/{uploaded['id']}/confirm")
    assert confirmed.status_code == 200, confirmed.text
    body = confirmed.json()
    assert body["currency_code"] == "PEN"
    assert body["summary"]["imported"] == 1
    rows_after = client.get(f"{IMPORTS_URL}/{uploaded['id']}/rows").json()["items"]
    assert rows_after[0]["category_id"] is None
    assert "Categoría no encontrada" in rows_after[0]["warning"]

    listed = client.get(
        "/api/v1/payments",
        params={"from": "2026-12-01", "to": "2026-12-31"},
    ).json()
    assert listed["total"] == 1
    assert listed["items"][0]["currency_code"] == "PEN"
    assert listed["items"][0]["category"] is None


def test_confirm_persistence_failure_rolls_back_everything(
    client: TestClient,
    db_session: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _fixed_clock(monkeypatch)
    register_and_login(client)
    content = _csv(
        "Fecha,Importe,Descripción,Categoría",
        "20/12/2026,80,Jornal diario,Jornal",
        "20/12/2026,80,Jornal diario,Jornal",
    )
    uploaded = _upload(client, "fallo.csv", content).json()
    assert uploaded["summary"]["duplicate"] == 1

    def _fail(_db: Session, _payments: list[Payment]) -> None:
        raise RuntimeError("fallo simulado de persistencia")

    monkeypatch.setattr(imports_repository, "add_payments", _fail)
    failed = client.post(f"{IMPORTS_URL}/{uploaded['id']}/confirm")
    assert failed.status_code == 500
    monkeypatch.undo()
    _fixed_clock(monkeypatch)

    assert _payment_count(db_session) == 0
    detail = client.get(f"{IMPORTS_URL}/{uploaded['id']}").json()
    assert detail["status"] == "draft"
    assert detail["confirmed_at"] is None
    assert detail["summary"]["valid"] == 1
    assert detail["summary"]["duplicate"] == 1
    assert detail["summary"]["imported"] == 0
    rows = client.get(f"{IMPORTS_URL}/{uploaded['id']}/rows").json()["items"]
    assert [row["status"] for row in rows] == ["valid", "duplicate"]
    assert all(row["payment_id"] is None for row in rows)


def test_expired_draft_is_discarded_and_cannot_confirm_or_map(
    client: TestClient,
    db_session: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    clock = _fixed_clock(monkeypatch)
    register_and_login(client)
    uploaded = _upload(
        client,
        "vence.csv",
        _csv("Fecha,Importe,Descripción", "20/12/2026,80,Jornal"),
    ).json()
    assert uploaded["status"] == "draft"

    clock[0] = FIXED_NOW + timedelta(hours=24, seconds=1)
    confirm = client.post(f"{IMPORTS_URL}/{uploaded['id']}/confirm")
    assert confirm.status_code == 409
    assert confirm.json()["code"] == "import_expired"
    assert _payment_count(db_session) == 0

    detail = client.get(f"{IMPORTS_URL}/{uploaded['id']}").json()
    assert detail["status"] == "discarded"
    assert db_session.get(Import, uuid.UUID(uploaded["id"])).status == "discarded"  # type: ignore[union-attr]

    mapping = client.put(
        f"{IMPORTS_URL}/{uploaded['id']}/mapping",
        json={"mapping": {"date": 0, "amount": 1, "description": 2, "category": None}},
    )
    assert mapping.status_code == 409
    assert mapping.json()["code"] == "import_expired"


def test_list_detail_and_rows_mark_expired_draft_lazily(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    clock = _fixed_clock(monkeypatch)
    register_and_login(client)
    uploaded = _upload(
        client,
        "vence2.csv",
        _csv("Fecha,Importe,Descripción", "20/12/2026,80,Jornal"),
    ).json()

    clock[0] = FIXED_NOW + timedelta(hours=25)
    listed = client.get(IMPORTS_URL).json()
    assert listed["items"][0]["status"] == "discarded"
    assert listed["items"][0]["summary"]["valid"] == 1
    assert client.get(f"{IMPORTS_URL}/{uploaded['id']}").json()["status"] == "discarded"
    assert client.post(f"{IMPORTS_URL}/{uploaded['id']}/confirm").json()["code"] == "import_expired"


# --- Descarte, historial y aislamiento --------------------------------------


def test_discard_history_and_confirmed_delete_conflict(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    clock = _fixed_clock(monkeypatch)
    register_and_login(client)

    first = _upload(
        client,
        "primera.csv",
        _csv("Fecha,Importe,Descripción", "20/12/2026,80,Primera"),
    ).json()
    clock[0] = FIXED_NOW + timedelta(minutes=1)
    second = _upload(
        client,
        "segunda.csv",
        _csv("Fecha,Importe,Descripción", "20/12/2026,90,Segunda"),
    ).json()
    clock[0] = FIXED_NOW + timedelta(minutes=2)
    third = _upload(
        client,
        "tercera.csv",
        _csv("Fecha,Importe,Descripción", "20/12/2026,100,Tercera"),
    ).json()

    assert client.post(f"{IMPORTS_URL}/{second['id']}/confirm").status_code == 200
    assert client.delete(f"{IMPORTS_URL}/{third['id']}").status_code == 204
    assert client.delete(f"{IMPORTS_URL}/{third['id']}").status_code == 204

    discarded_detail = client.get(f"{IMPORTS_URL}/{third['id']}").json()
    assert discarded_detail["status"] == "discarded"
    assert client.post(f"{IMPORTS_URL}/{third['id']}/confirm").status_code == 409
    assert client.delete(f"{IMPORTS_URL}/{second['id']}").status_code == 409
    assert client.delete(f"{IMPORTS_URL}/{second['id']}").json()["code"] == "import_not_draft"

    history = client.get(IMPORTS_URL, params={"limit": 10, "offset": 0}).json()
    assert history["total"] == 3
    assert [item["id"] for item in history["items"]] == [
        third["id"],
        second["id"],
        first["id"],
    ]
    assert [item["status"] for item in history["items"]] == [
        "discarded",
        "confirmed",
        "draft",
    ]
    assert history["items"][1]["summary"]["imported"] == 1
    assert history["items"][0]["original_filename"] == "tercera.csv"
    page = client.get(IMPORTS_URL, params={"limit": 1, "offset": 1}).json()
    assert page["total"] == 3
    assert [item["id"] for item in page["items"]] == [second["id"]]


def test_isolation_between_users_including_admin(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _fixed_clock(monkeypatch)
    register_and_login(client, username="ana", display_name="Ana")
    ana_import = _upload(
        client,
        "ana.csv",
        _csv("Fecha,Importe,Descripción", "20/12/2026,80,De Ana"),
    ).json()
    _logout(client)

    register_and_login(client, username="beto", display_name="Beto")
    beto_import = _upload(
        client,
        "beto.csv",
        _csv("Fecha,Importe,Descripción", "20/12/2026,90,De Beto"),
    ).json()
    assert client.get(IMPORTS_URL).json()["total"] == 1
    _logout(client)

    # Ana es la administradora, pero no puede ver ni tocar datos de Beto.
    login(client, username="ana")
    assert client.get(IMPORTS_URL).json()["total"] == 1
    assert client.get(IMPORTS_URL).json()["items"][0]["id"] == ana_import["id"]
    missing_or_foreign = beto_import["id"]
    assert client.get(f"{IMPORTS_URL}/{missing_or_foreign}").status_code == 404
    assert client.get(f"{IMPORTS_URL}/{missing_or_foreign}/rows").status_code == 404
    mapping = client.put(
        f"{IMPORTS_URL}/{missing_or_foreign}/mapping",
        json={"mapping": {"date": 0, "amount": 1, "description": 2, "category": None}},
    )
    assert mapping.status_code == 404
    assert mapping.json()["code"] == "import_not_found"
    assert client.post(f"{IMPORTS_URL}/{missing_or_foreign}/confirm").status_code == 404
    assert client.delete(f"{IMPORTS_URL}/{missing_or_foreign}").status_code == 404
    _logout(client)

    login(client, username="beto")
    assert client.get(f"{IMPORTS_URL}/{beto_import['id']}").json()["status"] == "draft"
    assert client.get(f"{IMPORTS_URL}/{ana_import['id']}").status_code == 404
    assert (
        client.put(
            f"{IMPORTS_URL}/{ana_import['id']}/mapping",
            json={"mapping": {"date": 0, "amount": 1, "description": 2, "category": None}},
        ).status_code
        == 404
    )
