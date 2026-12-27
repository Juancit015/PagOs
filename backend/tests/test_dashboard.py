"""Pruebas de API y métricas del dashboard mensual."""

import uuid
from datetime import UTC, date, datetime
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.modules.dashboard import service as dashboard_service
from app.modules.payments.models import Payment
from tests.support import login, register, register_and_login

SUMMARY_URL = "/api/v1/dashboard/summary"
CONTRACT_FIELDS = {
    "month",
    "currency_code",
    "income_cents",
    "payment_count",
    "elapsed_days",
    "days_in_month",
    "average_daily_cents",
    "projection_cents",
    "is_current_month",
    "recent_payments",
    "other_currency_count",
}


def _user_id(client: TestClient) -> str:
    return str(client.get("/api/v1/auth/me").json()["id"])


def _logout(client: TestClient) -> None:
    assert client.post("/api/v1/auth/logout").status_code == 204


def _set_now(monkeypatch: pytest.MonkeyPatch, moment: datetime) -> None:
    monkeypatch.setattr(dashboard_service, "_utcnow", lambda: moment)


def _insert_payment(
    db_session: Session,
    *,
    user_id: str,
    amount_cents: int = 1000,
    currency_code: str = "USD",
    paid_on: date,
    created_at: datetime | None = None,
    payment_id: uuid.UUID | None = None,
    description: str | None = None,
) -> Payment:
    timestamp = created_at or datetime(paid_on.year, paid_on.month, paid_on.day, 12, tzinfo=UTC)
    payment = Payment(
        id=payment_id or uuid.uuid4(),
        user_id=user_id,
        amount_cents=amount_cents,
        currency_code=currency_code,
        paid_on=paid_on,
        description=description,
        source="manual",
        created_at=timestamp,
        updated_at=timestamp,
    )
    db_session.add(payment)
    db_session.commit()
    return payment


def _summary(client: TestClient, month: str | None = None) -> dict[str, Any]:
    params = {} if month is None else {"month": month}
    response = client.get(SUMMARY_URL, params=params)
    assert response.status_code == 200, response.text
    data: dict[str, Any] = response.json()
    assert set(data) == CONTRACT_FIELDS
    return data


def test_summary_requires_authentication(client: TestClient) -> None:
    assert client.get(SUMMARY_URL).status_code == 401
    assert client.get(SUMMARY_URL, params={"month": "2026-01"}).status_code == 401


def test_round_half_up_div_handles_ties() -> None:
    assert dashboard_service.round_half_up_div(0, 5) == 0
    assert dashboard_service.round_half_up_div(100, 3) == 33
    assert dashboard_service.round_half_up_div(101, 2) == 51
    assert dashboard_service.round_half_up_div(1, 2) == 1
    assert dashboard_service.round_half_up_div(3, 2) == 2
    with pytest.raises(ValueError):
        dashboard_service.round_half_up_div(1, 0)


def test_empty_current_month(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    register_and_login(client)
    _set_now(monkeypatch, datetime(2026, 12, 15, 12, 0, tzinfo=UTC))

    data = _summary(client)

    assert data["month"] == "2026-12"
    assert data["currency_code"] == "USD"
    assert data["income_cents"] == 0
    assert data["payment_count"] == 0
    assert data["elapsed_days"] == 15
    assert data["days_in_month"] == 31
    assert data["average_daily_cents"] == 0
    assert data["projection_cents"] == 0
    assert data["is_current_month"] is True
    assert data["recent_payments"] == []
    assert data["other_currency_count"] == 0


def test_current_month_spec_example(
    client: TestClient,
    db_session: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    register_and_login(client)
    user_id = _user_id(client)
    _set_now(monkeypatch, datetime(2026, 4, 25, 12, 0, tzinfo=UTC))
    _insert_payment(db_session, user_id=user_id, amount_cents=120000, paid_on=date(2026, 4, 1))
    _insert_payment(db_session, user_id=user_id, amount_cents=80000, paid_on=date(2026, 4, 25))

    data = _summary(client)

    assert data["month"] == "2026-04"
    assert data["income_cents"] == 200000
    assert data["payment_count"] == 2
    assert data["elapsed_days"] == 25
    assert data["days_in_month"] == 30
    assert data["average_daily_cents"] == 8000
    assert data["projection_cents"] == 240000
    assert data["is_current_month"] is True


def test_day_one_and_exact_projection_rounding(
    client: TestClient,
    db_session: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    register_and_login(client)
    user_id = _user_id(client)
    # Mayo de 2026 tiene 31 días; día 1.
    _set_now(monkeypatch, datetime(2026, 5, 1, 15, 0, tzinfo=UTC))
    _insert_payment(db_session, user_id=user_id, amount_cents=1000, paid_on=date(2026, 5, 1))
    day_one = _summary(client)
    assert day_one["elapsed_days"] == 1
    assert day_one["days_in_month"] == 31
    assert day_one["average_daily_cents"] == 1000
    assert day_one["projection_cents"] == 31000

    # 100 céntimos en 3 días de un mes de 31: promedio 33, proyección 1033.
    _set_now(monkeypatch, datetime(2026, 5, 3, 12, 0, tzinfo=UTC))
    # Se limpia lo anterior mediante la API para aislar el caso.
    listed = client.get("/api/v1/payments").json()
    for item in listed["items"]:
        assert client.delete(f"/api/v1/payments/{item['id']}").status_code == 204
    _insert_payment(db_session, user_id=user_id, amount_cents=100, paid_on=date(2026, 5, 2))
    exact = _summary(client)
    assert exact["elapsed_days"] == 3
    assert exact["average_daily_cents"] == 33
    assert exact["projection_cents"] == 1033

    # 101 céntimos en 2 días: promedio 51 (half-up).
    _set_now(monkeypatch, datetime(2026, 5, 2, 12, 0, tzinfo=UTC))
    for item in client.get("/api/v1/payments").json()["items"]:
        assert client.delete(f"/api/v1/payments/{item['id']}").status_code == 204
    _insert_payment(db_session, user_id=user_id, amount_cents=101, paid_on=date(2026, 5, 1))
    half_up = _summary(client)
    assert half_up["elapsed_days"] == 2
    assert half_up["average_daily_cents"] == 51
    assert half_up["projection_cents"] == 1566


def test_finished_leap_and_future_months(
    client: TestClient,
    db_session: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    register_and_login(client)
    user_id = _user_id(client)
    _set_now(monkeypatch, datetime(2026, 3, 15, 12, 0, tzinfo=UTC))

    past = _summary(client, "2026-02")
    assert past["month"] == "2026-02"
    assert past["elapsed_days"] == 28
    assert past["days_in_month"] == 28
    assert past["is_current_month"] is False
    assert past["projection_cents"] is None

    _insert_payment(db_session, user_id=user_id, amount_cents=5000, paid_on=date(2026, 2, 10))
    past_with_data = _summary(client, "2026-02")
    assert past_with_data["income_cents"] == 5000
    assert past_with_data["payment_count"] == 1
    assert past_with_data["average_daily_cents"] == dashboard_service.round_half_up_div(5000, 28)
    assert past_with_data["projection_cents"] is None

    leap = _summary(client, "2024-02")
    assert leap["days_in_month"] == 29
    assert leap["elapsed_days"] == 29
    assert leap["projection_cents"] is None

    future = _summary(client, "2026-05")
    assert future["elapsed_days"] == 0
    assert future["average_daily_cents"] == 0
    assert future["projection_cents"] is None
    assert future["is_current_month"] is False


def test_recent_payments_limit_order_and_month_bounds(
    client: TestClient,
    db_session: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    register_and_login(client)
    user_id = _user_id(client)
    _set_now(monkeypatch, datetime(2026, 6, 20, 12, 0, tzinfo=UTC))

    tie_time = datetime(2026, 6, 15, 10, 0, tzinfo=UTC)
    tie_one = _insert_payment(
        db_session,
        user_id=user_id,
        amount_cents=100,
        paid_on=date(2026, 6, 15),
        created_at=tie_time,
        payment_id=uuid.UUID("00000000-0000-0000-0000-000000000001"),
        description="Empate 1",
    )
    tie_two = _insert_payment(
        db_session,
        user_id=user_id,
        amount_cents=200,
        paid_on=date(2026, 6, 15),
        created_at=tie_time,
        payment_id=uuid.UUID("00000000-0000-0000-0000-000000000002"),
        description="Empate 2",
    )
    later = [
        _insert_payment(
            db_session,
            user_id=user_id,
            amount_cents=300 + index,
            paid_on=day,
        )
        for index, day in enumerate([date(2026, 6, 14), date(2026, 6, 13), date(2026, 6, 12)])
    ]
    older = [
        _insert_payment(
            db_session,
            user_id=user_id,
            amount_cents=400 + index,
            paid_on=day,
        )
        for index, day in enumerate([date(2026, 6, 11), date(2026, 6, 1)])
    ]
    outside = [
        _insert_payment(
            db_session,
            user_id=user_id,
            amount_cents=9999,
            paid_on=day,
        )
        for day in (date(2026, 5, 31), date(2026, 7, 1))
    ]

    data = _summary(client, "2026-06")
    in_month = [tie_one, tie_two, *later, *older]

    assert data["income_cents"] == sum(p.amount_cents for p in in_month)
    assert data["payment_count"] == 7
    recent = data["recent_payments"]
    assert len(recent) == 5
    assert [item["id"] for item in recent] == [
        str(tie_two.id),
        str(tie_one.id),
        str(later[0].id),
        str(later[1].id),
        str(later[2].id),
    ]
    assert recent[0]["description"] == "Empate 2"
    assert all(item["id"] not in {str(p.id) for p in outside} for item in recent)
    assert _summary(client)["income_cents"] == data["income_cents"]


def test_currency_and_user_isolation(
    client: TestClient,
    db_session: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    register_and_login(client)
    user_id = _user_id(client)
    _set_now(monkeypatch, datetime(2026, 12, 15, 12, 0, tzinfo=UTC))
    for _ in range(2):
        _insert_payment(
            db_session,
            user_id=user_id,
            amount_cents=1000,
            currency_code="USD",
            paid_on=date(2026, 12, 10),
        )
    for _ in range(3):
        _insert_payment(
            db_session,
            user_id=user_id,
            amount_cents=5000,
            currency_code="PEN",
            paid_on=date(2026, 12, 11),
        )
    # Otro usuario con ingresos en la misma moneda y mes: nunca se suman.
    assert register(client, "bruno").status_code == 201
    assert login(client, "bruno").status_code == 200
    bruno_id = _user_id(client)
    _insert_payment(
        db_session,
        user_id=bruno_id,
        amount_cents=777777,
        currency_code="USD",
        paid_on=date(2026, 12, 12),
    )
    _logout(client)
    assert login(client, "ana").status_code == 200

    usd = _summary(client)
    assert usd["currency_code"] == "USD"
    assert usd["income_cents"] == 2000
    assert usd["payment_count"] == 2
    assert usd["other_currency_count"] == 3
    assert len(usd["recent_payments"]) == 2
    assert all(item["currency_code"] == "USD" for item in usd["recent_payments"])

    assert client.patch("/api/v1/profile", json={"currency_code": "PEN"}).status_code == 200
    pen = _summary(client)
    assert pen["currency_code"] == "PEN"
    assert pen["income_cents"] == 15000
    assert pen["payment_count"] == 3
    assert pen["other_currency_count"] == 2
    assert len(pen["recent_payments"]) == 3
    assert all(item["currency_code"] == "PEN" for item in pen["recent_payments"])


def test_month_and_timezone_boundaries(
    client: TestClient,
    db_session: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    register_and_login(client)
    user_id = _user_id(client)
    # 2026-01-01 02:00 UTC = 2025-12-31 21:00 en America/Lima.
    _set_now(monkeypatch, datetime(2026, 1, 1, 2, 0, tzinfo=UTC))
    _insert_payment(
        db_session,
        user_id=user_id,
        amount_cents=5000,
        paid_on=date(2025, 12, 31),
    )

    december = _summary(client)
    assert december["month"] == "2025-12"
    assert december["is_current_month"] is True
    assert december["income_cents"] == 5000
    assert december["elapsed_days"] == 31
    assert december["projection_cents"] == 5000

    january = _summary(client, "2026-01")
    assert january["is_current_month"] is False
    assert january["elapsed_days"] == 0
    assert january["projection_cents"] is None
    assert january["income_cents"] == 0

    # La misma hora UTC en Tokio ya es 1 de enero de 2026.
    assert client.patch("/api/v1/profile", json={"timezone": "Asia/Tokyo"}).status_code == 200
    tokyo_current = _summary(client)
    assert tokyo_current["month"] == "2026-01"
    assert tokyo_current["is_current_month"] is True
    assert tokyo_current["elapsed_days"] == 1
    assert tokyo_current["projection_cents"] == 0

    tokyo_past = _summary(client, "2025-12")
    assert tokyo_past["is_current_month"] is False
    assert tokyo_past["elapsed_days"] == 31
    assert tokyo_past["projection_cents"] is None


def test_invalid_month_is_rejected(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    register_and_login(client)
    _set_now(monkeypatch, datetime(2026, 12, 15, 12, 0, tzinfo=UTC))

    for month in ("2026-13", "2026-1", "2026-00", "2026-12-01", "texto", "", "0000-01"):
        response = client.get(SUMMARY_URL, params={"month": month})
        assert response.status_code == 422, month
        assert response.json()["code"] == "invalid_month"
