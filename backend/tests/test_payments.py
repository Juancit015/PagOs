"""Pruebas de API para ingresos: validaciones, edición, paginación y aislamiento."""

import uuid
from datetime import UTC, date, datetime
from typing import Any, cast

from fastapi.testclient import TestClient
from httpx import Response
from sqlalchemy.orm import Session

from app.modules.categories.constants import SYSTEM_CATEGORY_IDS
from app.modules.payments import service as payments_service
from app.modules.payments.models import Payment
from tests.support import login, register, register_and_login

PAYMENTS_URL = "/api/v1/payments"
CATEGORIES_URL = "/api/v1/categories"
MAX_CENTS = 99_999_999_999


def _me_id(client: TestClient) -> str:
    response = client.get("/api/v1/auth/me")
    assert response.status_code == 200
    return str(response.json()["id"])


def _logout(client: TestClient) -> None:
    assert client.post("/api/v1/auth/logout").status_code == 204


def _create_category(client: TestClient, name: str) -> str:
    response = client.post(CATEGORIES_URL, json={"name": name})
    assert response.status_code == 201, response.text
    return str(response.json()["id"])


def _insert_payment(
    db_session: Session,
    *,
    user_id: str,
    amount_cents: int = 1000,
    currency_code: str = "USD",
    paid_on: date = date(2026, 12, 20),
    created_at: datetime | None = None,
    payment_id: uuid.UUID | None = None,
    category_id: uuid.UUID | None = None,
    description: str | None = None,
) -> Payment:
    timestamp = created_at or datetime(2026, 12, 20, 12, 0, tzinfo=UTC)
    payment = Payment(
        id=payment_id or uuid.uuid4(),
        user_id=user_id,
        amount_cents=amount_cents,
        currency_code=currency_code,
        paid_on=paid_on,
        description=description,
        category_id=category_id,
        source="manual",
        created_at=timestamp,
        updated_at=timestamp,
    )
    db_session.add(payment)
    db_session.commit()
    return payment


def _post_payment(client: TestClient, payload: dict[str, Any]) -> Response:
    return cast(Response, client.post(PAYMENTS_URL, json=payload))


def test_payments_require_authentication(client: TestClient) -> None:
    missing_id = "00000000-0000-0000-0000-000000000099"
    assert client.get(PAYMENTS_URL).status_code == 401
    assert client.post(PAYMENTS_URL, json={"amount_cents": 100}).status_code == 401
    assert client.get(f"{PAYMENTS_URL}/{missing_id}").status_code == 401
    assert (
        client.patch(f"{PAYMENTS_URL}/{missing_id}", json={"amount_cents": 100}).status_code == 401
    )
    assert client.delete(f"{PAYMENTS_URL}/{missing_id}").status_code == 401


def test_create_payment_with_defaults_and_trimmed_description(client: TestClient) -> None:
    register_and_login(client)

    response = _post_payment(client, {"amount_cents": 2550, "description": "  Jornal del día  "})

    assert response.status_code == 201, response.text
    data = response.json()
    assert data["amount_cents"] == 2550
    assert data["currency_code"] == "USD"
    assert data["source"] == "manual"
    assert data["description"] == "Jornal del día"
    assert data["category"] is None
    # El perfil por defecto usa America/Lima; la fecha es la de hoy en esa zona.
    assert data["paid_on"] == payments_service._today_in_timezone("America/Lima").isoformat()
    assert data["id"]
    assert data["created_at"]
    assert data["updated_at"]
    assert "user_id" not in data


def test_create_payment_with_system_or_own_active_category(client: TestClient) -> None:
    register_and_login(client)
    system_id = str(next(iter(SYSTEM_CATEGORY_IDS)))
    own_id = _create_category(client, "Delivery")

    system_payment = _post_payment(client, {"amount_cents": 100, "category_id": system_id})
    assert system_payment.status_code == 201, system_payment.text
    system_category = system_payment.json()["category"]
    assert system_category["id"] == system_id
    assert system_category["is_active"] is True
    assert system_category["name"]

    own_payment = _post_payment(client, {"amount_cents": 200, "category_id": own_id})
    assert own_payment.status_code == 201, own_payment.text
    assert own_payment.json()["category"] == {
        "id": own_id,
        "name": "Delivery",
        "is_active": True,
    }


def test_create_payment_rejects_extra_fields_and_currency_fixed_by_profile(
    client: TestClient,
) -> None:
    register_and_login(client)
    assert client.patch("/api/v1/profile", json={"currency_code": "PEN"}).status_code == 200

    created = _post_payment(client, {"amount_cents": 500})
    assert created.status_code == 201
    assert created.json()["currency_code"] == "PEN"

    for extra_field, value in (
        ("currency_code", "USD"),
        ("source", "import"),
        ("user_id", _me_id(client)),
    ):
        response = _post_payment(client, {"amount_cents": 500, extra_field: value})
        assert response.status_code == 422, extra_field
    assert client.get(PAYMENTS_URL).json()["total"] == 1

    # El perfil cambiado no modifica los ingresos ya guardados.
    assert client.patch("/api/v1/profile", json={"currency_code": "USD"}).status_code == 200
    listed = client.get(PAYMENTS_URL).json()
    assert listed["total"] == 0
    assert listed["other_currency_count"] == 1


def test_create_payment_amount_limits(client: TestClient) -> None:
    register_and_login(client)

    for amount in (1, MAX_CENTS):
        response = _post_payment(client, {"amount_cents": amount})
        assert response.status_code == 201, amount
        assert response.json()["amount_cents"] == amount

    invalid_amounts: list[Any] = [0, -1, MAX_CENTS + 1, "100", 10.5, 10.0, True, None]
    for amount in invalid_amounts:
        payload = {} if amount is None else {"amount_cents": amount}
        response = client.post(PAYMENTS_URL, json=payload)
        assert response.status_code == 422, amount
    assert client.get(PAYMENTS_URL).json()["total"] == 2


def test_create_payment_description_rules(client: TestClient) -> None:
    register_and_login(client)

    blank = _post_payment(client, {"amount_cents": 100, "description": "   "})
    assert blank.status_code == 201
    assert blank.json()["description"] is None

    exact = "x" * 200
    accepted = _post_payment(client, {"amount_cents": 100, "description": f"  {exact}  "})
    assert accepted.status_code == 201
    assert accepted.json()["description"] == exact

    too_long = _post_payment(client, {"amount_cents": 100, "description": "x" * 201})
    assert too_long.status_code == 422
    assert client.get(PAYMENTS_URL).json()["total"] == 2


def test_create_payment_rejects_invalid_categories(client: TestClient) -> None:
    register_and_login(client)
    own_id = _create_category(client, "Con ingresos")
    assert _post_payment(client, {"amount_cents": 500, "category_id": own_id}).status_code == 201
    # Al tener un ingreso, eliminar la categoría la desactiva.
    assert client.delete(f"{CATEGORIES_URL}/{own_id}").status_code == 204

    invalid_ids = [
        own_id,
        "00000000-0000-0000-0000-000000000001",
    ]
    for category_id in invalid_ids:
        response = _post_payment(client, {"amount_cents": 700, "category_id": category_id})
        assert response.status_code == 422, category_id
        assert response.json()["code"] == "invalid_category"
    assert client.get(PAYMENTS_URL).json()["total"] == 1

    # Categoría de otro usuario: mismo error, sin revelar información.
    _logout(client)
    register_and_login(client, "bruno", display_name="Bruno")
    _logout(client)
    assert login(client, "ana").status_code == 200
    ana_category_id = _create_category(client, "De Ana")
    _logout(client)
    assert login(client, "bruno").status_code == 200
    foreign = _post_payment(client, {"amount_cents": 700, "category_id": ana_category_id})
    assert foreign.status_code == 422
    assert foreign.json()["code"] == "invalid_category"


def test_paid_on_future_and_timezone_boundary(
    client: TestClient,
    monkeypatch: Any,
) -> None:
    register_and_login(client)
    # 2026-01-01 02:00 UTC = 2025-12-31 21:00 en America/Lima.
    monkeypatch.setattr(
        payments_service,
        "_utcnow",
        lambda: datetime(2026, 1, 1, 2, 0, tzinfo=UTC),
    )

    local_today = _post_payment(client, {"amount_cents": 100, "paid_on": "2025-12-31"})
    assert local_today.status_code == 201
    assert local_today.json()["paid_on"] == "2025-12-31"

    defaulted = _post_payment(client, {"amount_cents": 100})
    assert defaulted.status_code == 201
    assert defaulted.json()["paid_on"] == "2025-12-31"

    future = _post_payment(client, {"amount_cents": 100, "paid_on": "2026-01-01"})
    assert future.status_code == 422
    assert future.json()["code"] == "invalid_paid_on"

    for bad_date in ("31-12-2025", "2025-1-1", "2025-02-30", "2025-12-31T00:00:00", "ayer"):
        response = _post_payment(client, {"amount_cents": 100, "paid_on": bad_date})
        assert response.status_code == 422, bad_date
    assert client.get(PAYMENTS_URL).json()["total"] == 2


def test_update_payment_partial_and_immutable_fields(
    client: TestClient,
    monkeypatch: Any,
) -> None:
    register_and_login(client)
    monkeypatch.setattr(
        payments_service,
        "_utcnow",
        lambda: datetime(2026, 12, 26, 12, 0, tzinfo=UTC),
    )
    own_id = _create_category(client, "Delivery")
    created = _post_payment(
        client,
        {
            "amount_cents": 1500,
            "paid_on": "2026-12-20",
            "description": "Original",
            "category_id": own_id,
        },
    ).json()

    updated = client.patch(
        f"{PAYMENTS_URL}/{created['id']}",
        json={"amount_cents": 2500, "description": "  Nuevo  "},
    )
    assert updated.status_code == 200, updated.text
    data = updated.json()
    assert data["amount_cents"] == 2500
    assert data["description"] == "Nuevo"
    assert data["paid_on"] == "2026-12-20"
    assert data["currency_code"] == "USD"
    assert data["source"] == "manual"
    assert data["category"]["id"] == own_id

    for field, value in (
        ("currency_code", "PEN"),
        ("source", "import"),
        ("user_id", _me_id(client)),
        ("unknown", 1),
        ("amount_cents", 0),
        ("amount_cents", None),
        ("paid_on", "2026-12-27"),
        ("paid_on", None),
        ("paid_on", "2026-12-20T00:00:00"),
    ):
        response = client.patch(f"{PAYMENTS_URL}/{created['id']}", json={field: value})
        assert response.status_code == 422, (field, value)

    unchanged = client.get(f"{PAYMENTS_URL}/{created['id']}").json()
    assert unchanged["amount_cents"] == 2500
    assert unchanged["description"] == "Nuevo"
    assert unchanged["paid_on"] == "2026-12-20"
    assert unchanged["currency_code"] == "USD"
    assert unchanged["source"] == "manual"

    cleared = client.patch(
        f"{PAYMENTS_URL}/{created['id']}",
        json={"description": None, "category_id": None},
    )
    assert cleared.status_code == 200
    assert cleared.json()["description"] is None
    assert cleared.json()["category"] is None


def test_update_payment_preserves_inactive_current_category(
    client: TestClient,
    db_session: Session,
) -> None:
    register_and_login(client)
    first = _create_category(client, "Primera")
    second = _create_category(client, "Segunda")
    created = _post_payment(client, {"amount_cents": 1000, "category_id": first}).json()
    # Desactiva Primera (tiene el ingreso) y Segunda (le asignamos otro ingreso y la borramos).
    assert client.delete(f"{CATEGORIES_URL}/{first}").status_code == 204
    other = _post_payment(client, {"amount_cents": 500, "category_id": second}).json()
    assert client.delete(f"{CATEGORIES_URL}/{second}").status_code == 204

    # Conservar la misma categoría inactiva se acepta.
    kept = client.patch(
        f"{PAYMENTS_URL}/{created['id']}",
        json={"category_id": first, "amount_cents": 1200},
    )
    assert kept.status_code == 200, kept.text
    assert kept.json()["category"]["id"] == first
    assert kept.json()["category"]["is_active"] is False

    # Cambiar a otra categoría inactiva, ajena o inexistente se rechaza.
    for category_id in (second, "00000000-0000-0000-0000-000000000001"):
        response = client.patch(
            f"{PAYMENTS_URL}/{created['id']}", json={"category_id": category_id}
        )
        assert response.status_code == 422, category_id
        assert response.json()["code"] == "invalid_category"

    # El otro ingreso (de Segunda) conserva su categoría inactiva al editar otro campo.
    edited_other = client.patch(f"{PAYMENTS_URL}/{other['id']}", json={"description": "Sigue"})
    assert edited_other.status_code == 200
    assert edited_other.json()["category"]["id"] == second


def test_delete_payment_and_isolation_between_users(client: TestClient) -> None:
    assert register(client, "ana").status_code == 201
    assert login(client, "ana").status_code == 200
    ana_payment = _post_payment(client, {"amount_cents": 900, "description": "De Ana"}).json()
    _logout(client)

    assert register(client, "bruno").status_code == 201
    assert login(client, "bruno").status_code == 200
    assert client.get(PAYMENTS_URL).json()["total"] == 0
    missing_id = "00000000-0000-0000-0000-000000000001"
    for payment_id in (ana_payment["id"], missing_id):
        get_response = client.get(f"{PAYMENTS_URL}/{payment_id}")
        assert get_response.status_code == 404
        assert get_response.json()["code"] == "payment_not_found"
        patch_response = client.patch(f"{PAYMENTS_URL}/{payment_id}", json={"amount_cents": 1})
        assert patch_response.status_code == 404
        assert patch_response.json()["code"] == "payment_not_found"
        delete_response = client.delete(f"{PAYMENTS_URL}/{payment_id}")
        assert delete_response.status_code == 404
        assert delete_response.json()["code"] == "payment_not_found"

    _logout(client)
    assert login(client, "ana").status_code == 200
    still_there = client.get(f"{PAYMENTS_URL}/{ana_payment['id']}")
    assert still_there.status_code == 200
    assert still_there.json()["amount_cents"] == 900

    assert client.delete(f"{PAYMENTS_URL}/{ana_payment['id']}").status_code == 204
    assert client.get(f"{PAYMENTS_URL}/{ana_payment['id']}").status_code == 404
    assert client.get(PAYMENTS_URL).json()["total"] == 0


def test_list_payments_pagination_and_stable_order(
    client: TestClient,
    db_session: Session,
) -> None:
    register_and_login(client)
    user_id = _me_id(client)
    base_time = datetime(2026, 12, 20, 12, 0, tzinfo=UTC)
    tie_time = datetime(2026, 12, 21, 12, 0, tzinfo=UTC)
    tie_ids = [
        uuid.UUID("00000000-0000-0000-0000-000000000001"),
        uuid.UUID("00000000-0000-0000-0000-000000000002"),
    ]
    for tie_id in tie_ids:
        _insert_payment(
            db_session,
            user_id=user_id,
            paid_on=date(2026, 12, 21),
            created_at=tie_time,
            payment_id=tie_id,
        )
    newer_ids: list[str] = []
    for paid_on in (date(2026, 12, 22), date(2026, 12, 23)):
        inserted = _insert_payment(
            db_session,
            user_id=user_id,
            paid_on=paid_on,
            created_at=base_time,
            amount_cents=100,
        )
        newer_ids.append(str(inserted.id))
    older_ids: list[uuid.UUID] = []
    for index in range(21):
        inserted = _insert_payment(
            db_session,
            user_id=user_id,
            paid_on=date(2026, 12, 1),
            created_at=base_time,
            amount_cents=100 + index,
        )
        older_ids.append(inserted.id)
    older_ids.sort(reverse=True)
    # Orden esperado: fecha descendente; empates por creación e id descendentes.
    ids_by_expected_order = [
        newer_ids[1],
        newer_ids[0],
        str(tie_ids[1]),
        str(tie_ids[0]),
        *[str(value) for value in older_ids],
    ]
    assert len(ids_by_expected_order) == 25

    first_page = client.get(PAYMENTS_URL)
    assert first_page.status_code == 200
    data = first_page.json()
    assert data["total"] == 25
    assert data["limit"] == 20
    assert data["offset"] == 0
    assert data["currency_code"] == "USD"
    assert data["other_currency_count"] == 0
    assert len(data["items"]) == 20
    assert [item["id"] for item in data["items"]] == ids_by_expected_order[:20]

    second_page = client.get(PAYMENTS_URL, params={"limit": 20, "offset": 20})
    assert second_page.status_code == 200
    data = second_page.json()
    assert data["total"] == 25
    assert len(data["items"]) == 5
    assert [item["id"] for item in data["items"]] == ids_by_expected_order[20:]

    for params in ({"limit": 0}, {"limit": 101}, {"offset": -1}, {"limit": "x"}):
        assert client.get(PAYMENTS_URL, params=params).status_code == 422, params


def test_list_filters_by_current_currency_and_counts_other_currency(
    client: TestClient,
    db_session: Session,
) -> None:
    register_and_login(client)
    user_id = _me_id(client)
    for _ in range(2):
        _insert_payment(db_session, user_id=user_id, currency_code="USD", amount_cents=1000)
    pen_ids: list[str] = []
    for _ in range(3):
        pen = _insert_payment(db_session, user_id=user_id, currency_code="PEN", amount_cents=2000)
        pen_ids.append(str(pen.id))

    listed = client.get(PAYMENTS_URL).json()
    assert listed["total"] == 2
    assert listed["currency_code"] == "USD"
    assert listed["other_currency_count"] == 3
    assert len(listed["items"]) == 2
    assert all(item["currency_code"] == "USD" for item in listed["items"])

    # Un ingreso propio de otra moneda se puede consultar individualmente.
    individual = client.get(f"{PAYMENTS_URL}/{pen_ids[0]}")
    assert individual.status_code == 200
    assert individual.json()["currency_code"] == "PEN"

    assert client.patch("/api/v1/profile", json={"currency_code": "PEN"}).status_code == 200
    listed_pen = client.get(PAYMENTS_URL).json()
    assert listed_pen["total"] == 3
    assert listed_pen["currency_code"] == "PEN"
    assert listed_pen["other_currency_count"] == 2
    assert {item["id"] for item in listed_pen["items"]} == set(pen_ids)
    assert client.get(f"{PAYMENTS_URL}/{pen_ids[0]}").json()["currency_code"] == "PEN"


def test_list_filters_by_date_range_and_open_limits(
    client: TestClient,
    db_session: Session,
) -> None:
    register_and_login(client)
    user_id = _me_id(client)
    first = _insert_payment(db_session, user_id=user_id, paid_on=date(2026, 3, 1))
    middle = _insert_payment(db_session, user_id=user_id, paid_on=date(2026, 3, 15))
    last = _insert_payment(db_session, user_id=user_id, paid_on=date(2026, 3, 31))

    bounded = client.get(PAYMENTS_URL, params={"from": "2026-03-01", "to": "2026-03-15"})
    assert bounded.status_code == 200
    assert bounded.json()["total"] == 2
    assert {item["id"] for item in bounded.json()["items"]} == {str(first.id), str(middle.id)}

    only_from = client.get(PAYMENTS_URL, params={"from": "2026-03-20"})
    assert only_from.status_code == 200
    assert [item["id"] for item in only_from.json()["items"]] == [str(last.id)]
    assert only_from.json()["total"] == 1

    only_to = client.get(PAYMENTS_URL, params={"to": "2026-03-10"})
    assert only_to.status_code == 200
    assert [item["id"] for item in only_to.json()["items"]] == [str(first.id)]

    for params in (
        {"from": "2026-03-20", "to": "2026-03-01"},
        {"from": "2026-3-1"},
        {"to": "2026-02-30"},
        {"from": "ayer"},
    ):
        response = client.get(PAYMENTS_URL, params=params)
        assert response.status_code == 422, params
        assert response.json()["code"] == "invalid_date_range"


def test_list_filter_by_category_including_inactive_and_foreign(
    client: TestClient,
    db_session: Session,
) -> None:
    register_and_login(client)
    user_id = _me_id(client)
    own_id = _create_category(client, "Propia")
    system_id = str(next(iter(SYSTEM_CATEGORY_IDS)))
    created_ids: list[str] = []
    for day in (date(2026, 3, 1), date(2026, 3, 2)):
        response = _post_payment(
            client,
            {"amount_cents": 500, "paid_on": day.isoformat(), "category_id": own_id},
        )
        assert response.status_code == 201, response.text
        created_ids.append(response.json()["id"])
    other = _post_payment(
        client, {"amount_cents": 300, "paid_on": "2026-03-03", "category_id": system_id}
    )
    assert other.status_code == 201, other.text
    uncategorized = _insert_payment(
        db_session,
        user_id=user_id,
        amount_cents=200,
        paid_on=date(2026, 3, 4),
    )
    assert uncategorized.category_id is None

    assert client.delete(f"{CATEGORIES_URL}/{own_id}").status_code == 204
    inactive = client.get(PAYMENTS_URL, params={"category_id": own_id})
    assert inactive.status_code == 200
    assert inactive.json()["total"] == 2
    assert {item["id"] for item in inactive.json()["items"]} == set(created_ids)

    malformed = client.get(PAYMENTS_URL, params={"category_id": "no-es-uuid"})
    assert malformed.status_code == 422
    assert malformed.json()["code"] == "validation_error"

    missing = client.get(
        PAYMENTS_URL, params={"category_id": "00000000-0000-0000-0000-000000000099"}
    )
    assert missing.status_code == 200
    assert missing.json()["items"] == []
    assert missing.json()["total"] == 0

    _logout(client)
    assert register(client, "bruno").status_code == 201
    assert login(client, "bruno").status_code == 200
    foreign_id = _create_category(client, "De Bruno")
    _logout(client)
    assert login(client, "ana").status_code == 200
    foreign = client.get(PAYMENTS_URL, params={"category_id": foreign_id})
    assert foreign.status_code == 200
    assert foreign.json()["items"] == []
    assert foreign.json()["total"] == 0


def test_list_search_description_case_insensitive_literals_and_limit(
    client: TestClient,
    db_session: Session,
) -> None:
    register_and_login(client)
    user_id = _me_id(client)
    jornal = _insert_payment(
        db_session,
        user_id=user_id,
        description="Jornal de obra",
        paid_on=date(2026, 3, 1),
    )
    jornalero = _insert_payment(
        db_session,
        user_id=user_id,
        description="Cobro jornalero",
        paid_on=date(2026, 3, 2),
    )
    _insert_payment(
        db_session,
        user_id=user_id,
        description=None,
        paid_on=date(2026, 3, 3),
    )
    percent = _insert_payment(
        db_session,
        user_id=user_id,
        description="100% cobrado",
        paid_on=date(2026, 3, 4),
    )
    _insert_payment(
        db_session,
        user_id=user_id,
        description="1000 cobrado",
        paid_on=date(2026, 3, 5),
    )
    underscore = _insert_payment(
        db_session,
        user_id=user_id,
        description="a_b",
        paid_on=date(2026, 3, 6),
    )
    _insert_payment(
        db_session,
        user_id=user_id,
        description="axb",
        paid_on=date(2026, 3, 7),
    )
    backslash = _insert_payment(
        db_session,
        user_id=user_id,
        description="a\\b",
        paid_on=date(2026, 3, 8),
    )
    category_id = _create_category(client, "Jornal")
    category_payment = _post_payment(
        client,
        {
            "amount_cents": 100,
            "paid_on": "2026-03-09",
            "description": "Cobro",
            "category_id": category_id,
        },
    )
    assert category_payment.status_code == 201

    jornal_result = client.get(PAYMENTS_URL, params={"q": "  JORNAL  "})
    assert jornal_result.status_code == 200
    assert jornal_result.json()["total"] == 2
    assert {item["id"] for item in jornal_result.json()["items"]} == {
        str(jornal.id),
        str(jornalero.id),
    }

    percent_result = client.get(PAYMENTS_URL, params={"q": "%"})
    assert percent_result.status_code == 200
    assert [item["id"] for item in percent_result.json()["items"]] == [str(percent.id)]

    underscore_result = client.get(PAYMENTS_URL, params={"q": "_"})
    assert underscore_result.status_code == 200
    assert [item["id"] for item in underscore_result.json()["items"]] == [str(underscore.id)]

    backslash_result = client.get(PAYMENTS_URL, params={"q": "\\"})
    assert backslash_result.status_code == 200
    assert [item["id"] for item in backslash_result.json()["items"]] == [str(backslash.id)]

    blank_ignored = client.get(PAYMENTS_URL, params={"q": "   "})
    assert blank_ignored.status_code == 200
    assert blank_ignored.json()["total"] == 9

    too_long = client.get(PAYMENTS_URL, params={"q": "x" * 201})
    assert too_long.status_code == 422
    assert too_long.json()["code"] == "invalid_query"


def test_list_combined_filters_pagination_and_other_currency(
    client: TestClient,
    db_session: Session,
) -> None:
    register_and_login(client)
    user_id = _me_id(client)
    category_id = _create_category(client, "Cumplen")
    other_category_id = _create_category(client, "Otra")
    matching_ids: list[str] = []
    for index in range(25):
        inserted = _insert_payment(
            db_session,
            user_id=user_id,
            amount_cents=100 + index,
            paid_on=date(2026, 3, (index % 25) + 1),
            description=f"Cumple {index}",
            category_id=uuid.UUID(category_id),
        )
        matching_ids.append(str(inserted.id))
    _insert_payment(
        db_session,
        user_id=user_id,
        paid_on=date(2026, 3, 10),
        description="Cumple pero otra categoría",
        category_id=uuid.UUID(other_category_id),
    )
    _insert_payment(
        db_session,
        user_id=user_id,
        paid_on=date(2026, 4, 1),
        description="Cumple fuera de rango",
        category_id=uuid.UUID(category_id),
    )
    _insert_payment(
        db_session,
        user_id=user_id,
        paid_on=date(2026, 3, 11),
        description="No coincide",
        category_id=uuid.UUID(category_id),
    )
    other_currency = _insert_payment(
        db_session,
        user_id=user_id,
        currency_code="PEN",
        paid_on=date(2026, 3, 12),
        description="Cumple en otra moneda",
        category_id=uuid.UUID(category_id),
    )

    params = {
        "from": "2026-03-01",
        "to": "2026-03-31",
        "category_id": category_id,
        "q": "cumple",
        "limit": 20,
        "offset": 20,
    }
    second_page = client.get(PAYMENTS_URL, params=params)
    assert second_page.status_code == 200
    data = second_page.json()
    assert data["total"] == 25
    assert len(data["items"]) == 5
    assert data["offset"] == 20
    assert {item["id"] for item in second_page.json()["items"]}.issubset(set(matching_ids))
    assert all(item["currency_code"] == "USD" for item in data["items"])
    assert data["other_currency_count"] == 1
    assert str(other_currency.id) not in {item["id"] for item in data["items"]}

    first_page = client.get(PAYMENTS_URL, params={**params, "offset": 0})
    assert first_page.status_code == 200
    assert len(first_page.json()["items"]) == 20
    assert first_page.json()["total"] == 25


def test_list_sort_orders_and_invalid_sort(
    client: TestClient,
    db_session: Session,
) -> None:
    register_and_login(client)
    user_id = _me_id(client)
    old = _insert_payment(
        db_session,
        user_id=user_id,
        amount_cents=1000,
        paid_on=date(2026, 3, 1),
        created_at=datetime(2026, 3, 1, 10, 0, tzinfo=UTC),
    )
    small = _insert_payment(
        db_session,
        user_id=user_id,
        amount_cents=500,
        paid_on=date(2026, 3, 5),
        created_at=datetime(2026, 3, 5, 9, 0, tzinfo=UTC),
    )
    tie_early = _insert_payment(
        db_session,
        user_id=user_id,
        amount_cents=1000,
        paid_on=date(2026, 3, 10),
        created_at=datetime(2026, 3, 10, 11, 0, tzinfo=UTC),
    )
    tie_late = _insert_payment(
        db_session,
        user_id=user_id,
        amount_cents=1000,
        paid_on=date(2026, 3, 10),
        created_at=datetime(2026, 3, 10, 12, 0, tzinfo=UTC),
    )

    cases = {
        None: [tie_late, tie_early, small, old],
        "date_desc": [tie_late, tie_early, small, old],
        "date_asc": [old, small, tie_late, tie_early],
        "amount_desc": [tie_late, tie_early, old, small],
        "amount_asc": [small, tie_late, tie_early, old],
    }
    for sort, expected in cases.items():
        params = {} if sort is None else {"sort": sort}
        response = client.get(PAYMENTS_URL, params=params)
        assert response.status_code == 200, sort
        assert [item["id"] for item in response.json()["items"]] == [
            str(payment.id) for payment in expected
        ], sort

    invalid = client.get(PAYMENTS_URL, params={"sort": "recent"})
    assert invalid.status_code == 422
    assert invalid.json()["code"] == "invalid_sort"
