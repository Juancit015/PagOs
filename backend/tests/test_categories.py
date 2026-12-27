"""Pruebas de API para categorías de ingresos, reglas de dueño y sistema."""

from datetime import date
from typing import Any

from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.modules.categories.constants import SYSTEM_CATEGORY_IDS, SYSTEM_CATEGORY_NAMES
from app.modules.categories.models import Category
from app.modules.payments.models import Payment
from tests.support import login, register, register_and_login

CATEGORIES_URL = "/api/v1/categories"


def _current_user_id(client: TestClient) -> str:
    response = client.get("/api/v1/auth/me")
    assert response.status_code == 200
    return str(response.json()["id"])


def _category_names(response: Any) -> list[str]:
    return [item["name"] for item in response.json()["items"]]


def _add_payment(
    db_session: Session,
    user_id: str,
    *,
    category_id: str | None = None,
    amount_cents: int = 1000,
    currency_code: str = "USD",
) -> Payment:
    payment = Payment(
        user_id=user_id,
        amount_cents=amount_cents,
        currency_code=currency_code,
        paid_on=date(2026, 12, 26),
        category_id=category_id,
        source="manual",
    )
    db_session.add(payment)
    db_session.commit()
    return payment


def test_categories_require_authentication(client: TestClient) -> None:
    assert client.get(CATEGORIES_URL).status_code == 401
    assert client.post(CATEGORIES_URL, json={"name": "Delivery"}).status_code == 401
    assert client.patch(f"{CATEGORIES_URL}/no-existe", json={"name": "X"}).status_code == 401
    assert client.delete(f"{CATEGORIES_URL}/no-existe").status_code == 401


def test_default_list_returns_active_system_and_own_categories(client: TestClient) -> None:
    register_and_login(client)
    created = client.post(CATEGORIES_URL, json={"name": "  Delivery  "})
    assert created.status_code == 201
    own_id = created.json()["id"]

    listed = client.get(CATEGORIES_URL)

    assert listed.status_code == 200
    items = listed.json()["items"]
    assert _category_names(listed)[:6] == sorted(SYSTEM_CATEGORY_NAMES)
    assert len(items) == 7
    system_items = items[:6]
    assert all(item["is_system"] is True for item in system_items)
    assert all(item["is_active"] is True for item in system_items)
    assert all(item["payment_count"] == 0 for item in system_items)
    assert {item["id"] for item in system_items} == {str(i) for i in SYSTEM_CATEGORY_IDS}

    own = items[6]
    assert own["id"] == own_id
    assert own["name"] == "Delivery"
    assert own["is_system"] is False
    assert own["is_active"] is True
    assert own["payment_count"] == 0
    assert own["created_at"]
    assert own["updated_at"]


def test_include_inactive_and_payment_count(client: TestClient, db_session: Session) -> None:
    register_and_login(client)
    user_id = _current_user_id(client)
    with_payments = client.post(CATEGORIES_URL, json={"name": "Con ingresos"}).json()["id"]
    without_payments = client.post(CATEGORIES_URL, json={"name": "Sin ingresos"}).json()["id"]
    _add_payment(db_session, user_id, category_id=with_payments)
    _add_payment(db_session, user_id, category_id=with_payments, currency_code="PEN")
    _add_payment(db_session, user_id, category_id=None)

    assert client.delete(f"{CATEGORIES_URL}/{without_payments}").status_code == 204
    assert client.delete(f"{CATEGORIES_URL}/{with_payments}").status_code == 204

    default_list = client.get(CATEGORIES_URL)
    assert "Con ingresos" not in _category_names(default_list)
    assert "Sin ingresos" not in _category_names(default_list)

    full_list = client.get(CATEGORIES_URL, params={"include_inactive": "true"})
    assert full_list.status_code == 200
    by_name = {item["name"]: item for item in full_list.json()["items"]}
    assert by_name["Con ingresos"]["is_active"] is False
    assert by_name["Con ingresos"]["payment_count"] == 2
    assert "Sin ingresos" not in by_name


def test_create_category_validates_name_and_duplicates(client: TestClient) -> None:
    register_and_login(client)
    created = client.post(CATEGORIES_URL, json={"name": "  Delivery  "})
    assert created.status_code == 201
    assert created.json()["name"] == "Delivery"

    # Espacios internos colapsados y el mismo nombre propio sin distinguir mayúsculas.
    second = client.post(CATEGORIES_URL, json={"name": "  delivery  "})
    assert second.status_code == 409
    assert second.json()["code"] == "category_exists"

    for system_name in ("servicios", "JORNAL / TRABAJO DIARIO"):
        duplicated = client.post(CATEGORIES_URL, json={"name": system_name})
        assert duplicated.status_code == 409, system_name
        assert duplicated.json()["code"] == "category_exists"

    invalid_payloads: list[dict[str, Any]] = [
        {"name": ""},
        {"name": "   "},
        {"name": "x" * 41},
        {"name": "Delivery", "user_id": _current_user_id(client)},
    ]
    for payload in invalid_payloads:
        response = client.post(CATEGORIES_URL, json=payload)
        assert response.status_code == 422, payload
    assert len(client.get(CATEGORIES_URL).json()["items"]) == 7


def test_normalized_name_collapses_inner_spaces(client: TestClient) -> None:
    register_and_login(client)
    created = client.post(CATEGORIES_URL, json={"name": "  Delivery   express  "})
    assert created.status_code == 201
    assert created.json()["name"] == "Delivery express"
    assert created.json()["name"] != "Delivery   express"


def test_rename_category_rules(client: TestClient) -> None:
    register_and_login(client)
    own = client.post(CATEGORIES_URL, json={"name": "Delivery"}).json()
    other = client.post(CATEGORIES_URL, json={"name": "Ventas propias"}).json()

    renamed = client.patch(f"{CATEGORIES_URL}/{own['id']}", json={"name": "  Delivery moto  "})
    assert renamed.status_code == 200
    assert renamed.json()["name"] == "Delivery moto"
    assert renamed.json()["is_system"] is False

    same_name = client.patch(f"{CATEGORIES_URL}/{own['id']}", json={"name": "DELIVERY MOTO"})
    assert same_name.status_code == 200

    duplicate_own = client.patch(f"{CATEGORIES_URL}/{other['id']}", json={"name": "delivery moto"})
    assert duplicate_own.status_code == 409
    assert duplicate_own.json()["code"] == "category_exists"

    duplicate_system = client.patch(f"{CATEGORIES_URL}/{other['id']}", json={"name": "Servicios"})
    assert duplicate_system.status_code == 409
    assert duplicate_system.json()["code"] == "category_exists"

    invalid = client.patch(f"{CATEGORIES_URL}/{own['id']}", json={"name": "   "})
    assert invalid.status_code == 422

    extra = client.patch(
        f"{CATEGORIES_URL}/{own['id']}",
        json={"name": "Odontología", "user_id": _current_user_id(client)},
    )
    assert extra.status_code == 422

    system_id = next(iter(SYSTEM_CATEGORY_IDS))
    system_edit = client.patch(f"{CATEGORIES_URL}/{system_id}", json={"name": "Otra"})
    assert system_edit.status_code == 403
    assert system_edit.json()["code"] == "system_category"

    missing = client.patch(
        f"{CATEGORIES_URL}/00000000-0000-0000-0000-000000000001", json={"name": "X"}
    )
    assert missing.status_code == 404
    assert missing.json()["code"] == "category_not_found"


def test_delete_category_system_missing_and_own(client: TestClient, db_session: Session) -> None:
    register_and_login(client)
    user_id = _current_user_id(client)
    system_id = next(iter(SYSTEM_CATEGORY_IDS))

    system_delete = client.delete(f"{CATEGORIES_URL}/{system_id}")
    assert system_delete.status_code == 403
    assert system_delete.json()["code"] == "system_category"

    missing = client.delete(f"{CATEGORIES_URL}/00000000-0000-0000-0000-000000000001")
    assert missing.status_code == 404
    assert missing.json()["code"] == "category_not_found"

    unused = client.post(CATEGORIES_URL, json={"name": "Temporal"}).json()
    assert client.delete(f"{CATEGORIES_URL}/{unused['id']}").status_code == 204
    assert db_session.get(Category, unused["id"]) is None

    used = client.post(CATEGORIES_URL, json={"name": "Con ingresos"}).json()
    payment = _add_payment(db_session, user_id, category_id=used["id"])
    payment_id = payment.id
    assert client.delete(f"{CATEGORIES_URL}/{used['id']}").status_code == 204
    # Repetir la eliminación mantiene la categoría inactiva.
    assert client.delete(f"{CATEGORIES_URL}/{used['id']}").status_code == 204

    db_session.expire_all()
    stored = db_session.get(Category, used["id"])
    assert stored is not None
    assert stored.is_active is False
    stored_payment = db_session.get(Payment, payment_id)
    assert stored_payment is not None
    assert stored_payment.category_id == stored.id


def test_categories_are_isolated_between_users(client: TestClient, db_session: Session) -> None:
    assert register(client, "ana").status_code == 201
    assert login(client, "ana").status_code == 200
    ana_id = _current_user_id(client)
    ana_category = client.post(CATEGORIES_URL, json={"name": "Solo Ana"}).json()
    _add_payment(db_session, ana_id, category_id=ana_category["id"])
    assert client.post("/api/v1/auth/logout").status_code == 204

    assert register(client, "bruno").status_code == 201
    assert login(client, "bruno").status_code == 200

    bruno_list = client.get(CATEGORIES_URL)
    assert _category_names(bruno_list) == sorted(SYSTEM_CATEGORY_NAMES)
    bruno_full = client.get(CATEGORIES_URL, params={"include_inactive": "true"})
    assert all(item["is_system"] for item in bruno_full.json()["items"])
    assert all(item["payment_count"] == 0 for item in bruno_full.json()["items"])

    # Bruno no ve ni puede tocar la categoría de Ana.
    assert (
        client.patch(f"{CATEGORIES_URL}/{ana_category['id']}", json={"name": "Robada"}).status_code
        == 404
    )
    assert client.delete(f"{CATEGORIES_URL}/{ana_category['id']}").status_code == 404

    # El mismo nombre sí se puede crear para Bruno.
    same_name = client.post(CATEGORIES_URL, json={"name": "Solo Ana"})
    assert same_name.status_code == 201
    assert same_name.json()["id"] != ana_category["id"]

    assert client.post("/api/v1/auth/logout").status_code == 204
    assert login(client, "ana").status_code == 200
    ana_items = client.get(CATEGORIES_URL).json()["items"]
    own = next(item for item in ana_items if item["id"] == ana_category["id"])
    assert own["name"] == "Solo Ana"
    assert own["payment_count"] == 1
    stored = db_session.scalar(select(Category).where(Category.id == ana_category["id"]))
    assert stored is not None and stored.is_active is True
