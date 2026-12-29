"""Pruebas de API y métricas del resumen estadístico."""

import uuid
from datetime import UTC, date, datetime
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import event
from sqlalchemy.orm import Session

from app.core.db import engine
from app.modules.categories.constants import system_category_id
from app.modules.categories.models import Category
from app.modules.payments.models import Payment
from app.modules.stats import service as stats_service
from tests.support import login, register, register_and_login

STATS_URL = "/api/v1/stats/overview"
CONTRACT_FIELDS = {
    "from",
    "to",
    "granularity",
    "currency_code",
    "income_cents",
    "payment_count",
    "elapsed_days",
    "average_daily_cents",
    "best_day",
    "best_week",
    "best_month",
    "series",
    "categories",
    "comparison",
    "other_currency_count",
}


def _user_id(client: TestClient) -> str:
    return str(client.get("/api/v1/auth/me").json()["id"])


def _logout(client: TestClient) -> None:
    assert client.post("/api/v1/auth/logout").status_code == 204


def _set_now(monkeypatch: pytest.MonkeyPatch, moment: datetime) -> None:
    monkeypatch.setattr(stats_service, "_utcnow", lambda: moment)


def _insert_payment(
    db_session: Session,
    *,
    user_id: str,
    amount_cents: int = 1000,
    currency_code: str = "USD",
    paid_on: date,
    created_at: datetime | None = None,
    category_id: uuid.UUID | None = None,
    description: str | None = None,
) -> Payment:
    timestamp = created_at or datetime(paid_on.year, paid_on.month, paid_on.day, 12, tzinfo=UTC)
    payment = Payment(
        id=uuid.uuid4(),
        user_id=user_id,
        amount_cents=amount_cents,
        currency_code=currency_code,
        paid_on=paid_on,
        category_id=category_id,
        description=description,
        source="manual",
        created_at=timestamp,
        updated_at=timestamp,
    )
    db_session.add(payment)
    db_session.commit()
    return payment


def _insert_category(
    db_session: Session,
    *,
    user_id: str | None,
    name: str,
    is_active: bool = True,
) -> Category:
    category = Category(
        id=uuid.uuid4(),
        user_id=user_id,
        name=name,
        is_active=is_active,
    )
    db_session.add(category)
    db_session.commit()
    return category


def _overview(client: TestClient, **params: Any) -> dict[str, Any]:
    response = client.get(STATS_URL, params=params)
    assert response.status_code == 200, response.text
    data: dict[str, Any] = response.json()
    assert set(data) == CONTRACT_FIELDS
    return data


def test_overview_requires_authentication(client: TestClient) -> None:
    assert client.get(STATS_URL).status_code == 401
    assert (
        client.get(STATS_URL, params={"from": "2026-03-01", "to": "2026-03-31"}).status_code == 401
    )


def test_default_period_contract_timezone_and_timezone_change(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    register_and_login(client)
    # 2026-01-01 02:00 UTC = 2025-12-31 21:00 en America/Lima.
    _set_now(monkeypatch, datetime(2026, 1, 1, 2, 0, tzinfo=UTC))

    lima = _overview(client)
    assert lima["from"] == "2025-12-01"
    assert lima["to"] == "2025-12-31"
    assert lima["granularity"] == "day"
    assert lima["currency_code"] == "USD"
    assert lima["income_cents"] == 0
    assert lima["payment_count"] == 0
    assert lima["elapsed_days"] == 31
    assert lima["average_daily_cents"] == 0
    assert lima["best_day"] is None
    assert lima["best_week"] is None
    assert lima["best_month"] is None
    assert len(lima["series"]) == 31
    assert all(bucket["income_cents"] == 0 for bucket in lima["series"])
    assert all(bucket["payment_count"] == 0 for bucket in lima["series"])
    assert lima["series"][0]["start"] == "2025-12-01"
    assert lima["series"][0]["end"] == "2025-12-01"
    assert lima["series"][-1]["start"] == "2025-12-31"
    assert lima["categories"] == []
    assert lima["comparison"] == {
        "from": "2025-10-31",
        "to": "2025-11-30",
        "income_cents": 0,
        "payment_count": 0,
        "difference_cents": 0,
        "percentage_hundredths": None,
    }
    assert lima["other_currency_count"] == 0

    # La misma hora UTC en Tokio ya es 1 de enero de 2026.
    assert client.patch("/api/v1/profile", json={"timezone": "Asia/Tokyo"}).status_code == 200
    tokyo = _overview(client)
    assert tokyo["from"] == "2026-01-01"
    assert tokyo["to"] == "2026-01-31"
    assert tokyo["elapsed_days"] == 1
    assert len(tokyo["series"]) == 31


def test_explicit_range_and_validation_errors(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    register_and_login(client)
    _set_now(monkeypatch, datetime(2026, 6, 15, 12, 0, tzinfo=UTC))

    explicit = _overview(
        client,
        **{"from": "2026-03-01", "to": "2026-03-31", "granularity": "week"},
    )
    assert explicit["from"] == "2026-03-01"
    assert explicit["to"] == "2026-03-31"
    assert explicit["granularity"] == "week"

    exact_366 = _overview(
        client,
        **{"from": "2024-01-01", "to": "2024-12-31", "granularity": "day"},
    )
    assert len(exact_366["series"]) == 366
    assert exact_366["series"][0]["start"] == "2024-01-01"
    assert exact_366["series"][-1]["end"] == "2024-12-31"

    invalid_ranges = (
        {"from": "2026-03-01"},
        {"to": "2026-03-31"},
        {"from": "2026-03-31", "to": "2026-03-01"},
        {"from": "2026-02-30", "to": "2026-03-01"},
        {"from": "2026-3-1", "to": "2026-03-31"},
        {"from": "ayer", "to": "2026-03-31"},
        {"from": "2024-01-01", "to": "2025-01-01"},
    )
    for params in invalid_ranges:
        response = client.get(STATS_URL, params=params)
        assert response.status_code == 422, params
        assert response.json()["code"] == "invalid_date_range"

    for granularity in ("year", "days", "DAY", ""):
        response = client.get(STATS_URL, params={"granularity": granularity})
        assert response.status_code == 422, granularity
        assert response.json()["code"] == "invalid_granularity"


def test_totals_elapsed_days_and_average_rounding(
    client: TestClient,
    db_session: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    register_and_login(client)
    user_id = _user_id(client)
    _set_now(monkeypatch, datetime(2026, 3, 10, 12, 0, tzinfo=UTC))

    march = _overview(client, **{"from": "2026-03-01", "to": "2026-03-31"})
    assert march["elapsed_days"] == 10
    assert march["average_daily_cents"] == 0

    february = _overview(client, **{"from": "2026-02-01", "to": "2026-02-28"})
    assert february["elapsed_days"] == 28

    future = _overview(client, **{"from": "2026-04-01", "to": "2026-04-30"})
    assert future["elapsed_days"] == 0
    assert future["average_daily_cents"] == 0

    _insert_payment(
        db_session,
        user_id=user_id,
        amount_cents=101,
        paid_on=date(2026, 3, 5),
    )
    # 101 céntimos en 2 días transcurridos (05 y 06): 50.5 → 51 (half-up).
    _set_now(monkeypatch, datetime(2026, 3, 6, 12, 0, tzinfo=UTC))
    two_days = _overview(client, **{"from": "2026-03-05", "to": "2026-03-31"})
    assert two_days["elapsed_days"] == 2
    assert two_days["income_cents"] == 101
    assert two_days["average_daily_cents"] == 51

    # 100 céntimos en 3 días transcurridos: 33.33 → 33.
    _insert_payment(db_session, user_id=user_id, amount_cents=100, paid_on=date(2026, 4, 2))
    _set_now(monkeypatch, datetime(2026, 4, 4, 12, 0, tzinfo=UTC))
    three_days = _overview(client, **{"from": "2026-04-02", "to": "2026-04-30"})
    assert three_days["elapsed_days"] == 3
    assert three_days["income_cents"] == 100
    assert three_days["average_daily_cents"] == 33


def test_best_day_tie_goes_to_most_recent(
    client: TestClient,
    db_session: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    register_and_login(client)
    user_id = _user_id(client)
    _set_now(monkeypatch, datetime(2026, 3, 31, 12, 0, tzinfo=UTC))
    _insert_payment(db_session, user_id=user_id, amount_cents=300, paid_on=date(2026, 3, 5))
    _insert_payment(db_session, user_id=user_id, amount_cents=200, paid_on=date(2026, 3, 5))
    _insert_payment(db_session, user_id=user_id, amount_cents=500, paid_on=date(2026, 3, 20))

    data = _overview(client)
    assert data["best_day"] == {
        "date": "2026-03-20",
        "income_cents": 500,
        "payment_count": 1,
    }


def test_best_week_iso_truncated_and_tie(
    client: TestClient,
    db_session: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    register_and_login(client)
    user_id = _user_id(client)
    _set_now(monkeypatch, datetime(2026, 3, 31, 12, 0, tzinfo=UTC))

    # Semana ISO 10 recortada: 2026-03-04 (miércoles) a 2026-03-08 (domingo).
    _insert_payment(db_session, user_id=user_id, amount_cents=500, paid_on=date(2026, 3, 5))
    _insert_payment(db_session, user_id=user_id, amount_cents=500, paid_on=date(2026, 3, 8))
    # Semana ISO 11 recortada: 2026-03-09 (lunes) a 2026-03-10 (martes).
    _insert_payment(db_session, user_id=user_id, amount_cents=600, paid_on=date(2026, 3, 9))
    _insert_payment(db_session, user_id=user_id, amount_cents=500, paid_on=date(2026, 3, 10))

    data = _overview(client, **{"from": "2026-03-04", "to": "2026-03-10"})
    assert data["best_week"] == {
        "iso_year": 2026,
        "iso_week": 11,
        "start": "2026-03-09",
        "end": "2026-03-10",
        "income_cents": 1100,
        "payment_count": 2,
    }

    # Dos semanas empatan en 1100: gana la más reciente (semana ISO 11).
    _insert_payment(db_session, user_id=user_id, amount_cents=100, paid_on=date(2026, 3, 6))
    tied = _overview(client, **{"from": "2026-03-04", "to": "2026-03-15"})
    assert tied["best_week"] == {
        "iso_year": 2026,
        "iso_week": 11,
        "start": "2026-03-09",
        "end": "2026-03-15",
        "income_cents": 1100,
        "payment_count": 2,
    }

    empty = _overview(client, **{"from": "2025-01-01", "to": "2025-01-31"})
    assert empty["best_week"] is None


def test_best_month_truncated_and_tie(
    client: TestClient,
    db_session: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    register_and_login(client)
    user_id = _user_id(client)
    _set_now(monkeypatch, datetime(2026, 4, 10, 12, 0, tzinfo=UTC))
    # Fuera de rango por un día: no debe contar para enero.
    _insert_payment(db_session, user_id=user_id, amount_cents=5000, paid_on=date(2026, 1, 14))
    _insert_payment(db_session, user_id=user_id, amount_cents=1000, paid_on=date(2026, 1, 15))
    _insert_payment(db_session, user_id=user_id, amount_cents=1000, paid_on=date(2026, 2, 10))
    _insert_payment(db_session, user_id=user_id, amount_cents=1000, paid_on=date(2026, 3, 5))

    data = _overview(client, **{"from": "2026-01-15", "to": "2026-03-10"})
    assert data["best_month"] == {
        "month": "2026-03",
        "income_cents": 1000,
        "payment_count": 1,
    }


def test_series_daily_weekly_and_monthly_buckets(
    client: TestClient,
    db_session: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    register_and_login(client)
    user_id = _user_id(client)
    _set_now(monkeypatch, datetime(2026, 4, 1, 12, 0, tzinfo=UTC))
    _insert_payment(db_session, user_id=user_id, amount_cents=700, paid_on=date(2026, 3, 2))

    daily = _overview(client, **{"from": "2026-03-01", "to": "2026-03-04"})
    assert daily["series"] == [
        {"start": "2026-03-01", "end": "2026-03-01", "income_cents": 0, "payment_count": 0},
        {"start": "2026-03-02", "end": "2026-03-02", "income_cents": 700, "payment_count": 1},
        {"start": "2026-03-03", "end": "2026-03-03", "income_cents": 0, "payment_count": 0},
        {"start": "2026-03-04", "end": "2026-03-04", "income_cents": 0, "payment_count": 0},
    ]

    weekly = _overview(
        client,
        **{"from": "2026-03-04", "to": "2026-03-10", "granularity": "week"},
    )
    assert weekly["series"] == [
        {"start": "2026-03-04", "end": "2026-03-08", "income_cents": 0, "payment_count": 0},
        {"start": "2026-03-09", "end": "2026-03-10", "income_cents": 0, "payment_count": 0},
    ]

    monthly = _overview(
        client,
        **{"from": "2026-01-15", "to": "2026-03-10", "granularity": "month"},
    )
    assert monthly["series"] == [
        {"start": "2026-01-15", "end": "2026-01-31", "income_cents": 0, "payment_count": 0},
        {"start": "2026-02-01", "end": "2026-02-28", "income_cents": 0, "payment_count": 0},
        {"start": "2026-03-01", "end": "2026-03-10", "income_cents": 700, "payment_count": 1},
    ]

    # Mes bisiesto de febrero en buckets mensuales.
    leap = _overview(
        client,
        **{"from": "2024-01-01", "to": "2024-03-31", "granularity": "month"},
    )
    assert [bucket["end"] for bucket in leap["series"]] == [
        "2024-01-31",
        "2024-02-29",
        "2024-03-31",
    ]


def test_categories_breakdown_inactive_system_uncategorized_and_order(
    client: TestClient,
    db_session: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    register_and_login(client)
    user_id = _user_id(client)
    _set_now(monkeypatch, datetime(2026, 3, 31, 12, 0, tzinfo=UTC))

    own_active = _insert_category(db_session, user_id=user_id, name="Albañilería")
    own_inactive = _insert_category(db_session, user_id=user_id, name="Antigua", is_active=False)
    system_id = system_category_id("jornal")

    _insert_payment(
        db_session,
        user_id=user_id,
        amount_cents=600,
        paid_on=date(2026, 3, 5),
        category_id=own_inactive.id,
    )
    _insert_payment(
        db_session,
        user_id=user_id,
        amount_cents=200,
        paid_on=date(2026, 3, 6),
        category_id=system_id,
    )
    _insert_payment(
        db_session,
        user_id=user_id,
        amount_cents=200,
        paid_on=date(2026, 3, 7),
        category_id=own_active.id,
    )
    _insert_payment(
        db_session,
        user_id=user_id,
        amount_cents=400,
        paid_on=date(2026, 3, 8),
        category_id=None,
    )

    data = _overview(client)
    assert data["categories"] == [
        {
            "category_id": str(own_inactive.id),
            "category_name": "Antigua",
            "income_cents": 600,
            "payment_count": 1,
            "percentage_hundredths": 4286,
        },
        {
            "category_id": None,
            "category_name": "Sin categoría",
            "income_cents": 400,
            "payment_count": 1,
            "percentage_hundredths": 2857,
        },
        {
            "category_id": str(own_active.id),
            "category_name": "Albañilería",
            "income_cents": 200,
            "payment_count": 1,
            "percentage_hundredths": 1429,
        },
        {
            "category_id": str(system_id),
            "category_name": "Jornal / trabajo diario",
            "income_cents": 200,
            "payment_count": 1,
            "percentage_hundredths": 1429,
        },
    ]


def test_category_percentage_rounds_each_row_half_up(
    client: TestClient,
    db_session: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    register_and_login(client)
    user_id = _user_id(client)
    _set_now(monkeypatch, datetime(2026, 3, 31, 12, 0, tzinfo=UTC))
    categories = [
        _insert_category(db_session, user_id=user_id, name=f"Categoría {index}")
        for index in ("A", "B", "C")
    ]
    for category in categories:
        _insert_payment(
            db_session,
            user_id=user_id,
            amount_cents=100,
            paid_on=date(2026, 3, 10),
            category_id=category.id,
        )

    data = _overview(client)
    assert [row["percentage_hundredths"] for row in data["categories"]] == [3333, 3333, 3333]
    assert sum(row["percentage_hundredths"] for row in data["categories"]) == 9999
    assert [row["category_name"] for row in data["categories"]] == [
        "Categoría A",
        "Categoría B",
        "Categoría C",
    ]


def test_comparison_positive_negative_zero_and_rounding(
    client: TestClient,
    db_session: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    register_and_login(client)
    user_id = _user_id(client)
    _set_now(monkeypatch, datetime(2026, 3, 31, 12, 0, tzinfo=UTC))

    empty = _overview(client, **{"from": "2026-03-11", "to": "2026-03-20"})
    assert empty["comparison"] == {
        "from": "2026-03-01",
        "to": "2026-03-10",
        "income_cents": 0,
        "payment_count": 0,
        "difference_cents": 0,
        "percentage_hundredths": None,
    }

    _insert_payment(db_session, user_id=user_id, amount_cents=1000, paid_on=date(2026, 3, 2))
    _insert_payment(db_session, user_id=user_id, amount_cents=1500, paid_on=date(2026, 3, 12))

    positive = _overview(client, **{"from": "2026-03-11", "to": "2026-03-20"})
    assert positive["comparison"] == {
        "from": "2026-03-01",
        "to": "2026-03-10",
        "income_cents": 1000,
        "payment_count": 1,
        "difference_cents": 500,
        "percentage_hundredths": 5000,
    }

    # Rango actual con 500 frente al anterior con 1000: variación negativa.
    _insert_payment(db_session, user_id=user_id, amount_cents=500, paid_on=date(2026, 4, 1))
    _insert_payment(db_session, user_id=user_id, amount_cents=1000, paid_on=date(2026, 3, 22))
    negative = _overview(client, **{"from": "2026-04-01", "to": "2026-04-01"})
    assert negative["comparison"] == {
        "from": "2026-03-31",
        "to": "2026-03-31",
        "income_cents": 0,
        "payment_count": 0,
        "difference_cents": 500,
        "percentage_hundredths": None,
    }

    _insert_payment(db_session, user_id=user_id, amount_cents=1000, paid_on=date(2026, 3, 31))
    negative_with_base = _overview(client, **{"from": "2026-04-01", "to": "2026-04-01"})
    assert negative_with_base["comparison"] == {
        "from": "2026-03-31",
        "to": "2026-03-31",
        "income_cents": 1000,
        "payment_count": 1,
        "difference_cents": -500,
        "percentage_hundredths": -5000,
    }

    # Redondeo half-up con signo: 1/32 = 312.5 → 313 y -1/33 = -312.5 → -313.
    _insert_payment(db_session, user_id=user_id, amount_cents=33, paid_on=date(2026, 5, 1))
    _insert_payment(db_session, user_id=user_id, amount_cents=32, paid_on=date(2026, 4, 30))
    half_up = _overview(client, **{"from": "2026-05-01", "to": "2026-05-01"})
    assert half_up["comparison"]["income_cents"] == 32
    assert half_up["comparison"]["difference_cents"] == 1
    assert half_up["comparison"]["percentage_hundredths"] == 313

    _insert_payment(db_session, user_id=user_id, amount_cents=33, paid_on=date(2026, 5, 2))
    _insert_payment(db_session, user_id=user_id, amount_cents=32, paid_on=date(2026, 5, 3))
    negative_half = _overview(client, **{"from": "2026-05-03", "to": "2026-05-03"})
    assert negative_half["comparison"]["income_cents"] == 33
    assert negative_half["comparison"]["difference_cents"] == -1
    assert negative_half["comparison"]["percentage_hundredths"] == -303


def test_currency_and_user_isolation(
    client: TestClient,
    db_session: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    register_and_login(client)
    user_id = _user_id(client)
    _set_now(monkeypatch, datetime(2026, 3, 31, 12, 0, tzinfo=UTC))
    for _ in range(2):
        _insert_payment(
            db_session,
            user_id=user_id,
            amount_cents=1000,
            currency_code="USD",
            paid_on=date(2026, 3, 10),
        )
    _insert_payment(
        db_session,
        user_id=user_id,
        amount_cents=9999,
        currency_code="USD",
        paid_on=date(2026, 4, 1),
    )
    for _ in range(3):
        _insert_payment(
            db_session,
            user_id=user_id,
            amount_cents=5000,
            currency_code="PEN",
            paid_on=date(2026, 3, 11),
        )
    _insert_payment(
        db_session,
        user_id=user_id,
        amount_cents=4000,
        currency_code="PEN",
        paid_on=date(2025, 1, 1),
    )
    assert register(client, "bruno").status_code == 201
    assert login(client, "bruno").status_code == 200
    bruno_id = _user_id(client)
    _insert_payment(
        db_session,
        user_id=bruno_id,
        amount_cents=777777,
        currency_code="USD",
        paid_on=date(2026, 3, 12),
    )
    _insert_payment(
        db_session,
        user_id=bruno_id,
        amount_cents=888888,
        currency_code="PEN",
        paid_on=date(2026, 3, 12),
    )
    _logout(client)
    assert login(client, "ana").status_code == 200

    usd = _overview(client, **{"from": "2026-03-01", "to": "2026-03-31"})
    assert usd["currency_code"] == "USD"
    assert usd["income_cents"] == 2000
    assert usd["payment_count"] == 2
    assert usd["other_currency_count"] == 4
    assert len(usd["categories"]) == 1
    assert usd["categories"][0]["income_cents"] == 2000

    assert client.patch("/api/v1/profile", json={"currency_code": "PEN"}).status_code == 200
    pen = _overview(client, **{"from": "2026-03-01", "to": "2026-03-31"})
    assert pen["currency_code"] == "PEN"
    assert pen["income_cents"] == 15000
    assert pen["payment_count"] == 3
    assert pen["other_currency_count"] == 3


def test_overview_uses_constant_number_of_queries(
    client: TestClient,
    db_session: Session,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    register_and_login(client)
    user_id = _user_id(client)
    _set_now(monkeypatch, datetime(2026, 12, 31, 12, 0, tzinfo=UTC))
    _insert_payment(db_session, user_id=user_id, amount_cents=100, paid_on=date(2026, 3, 1))

    statements: list[str] = []

    def _before_cursor_execute(
        _conn: Any,
        _cursor: Any,
        statement: str,
        _parameters: Any,
        _context: Any,
        _executemany: bool,
    ) -> None:
        if statement.lstrip().upper().startswith("SELECT"):
            statements.append(statement)

    event.listen(engine, "before_cursor_execute", _before_cursor_execute)
    try:
        assert (
            client.get(
                STATS_URL,
                params={"from": "2026-03-01", "to": "2026-03-01"},
            ).status_code
            == 200
        )
        minimal_count = len(statements)

        category_ids: list[uuid.UUID] = []
        for index in range(25):
            category = _insert_category(db_session, user_id=user_id, name=f"Categoría {index}")
            category_ids.append(category.id)
        for index in range(60):
            _insert_payment(
                db_session,
                user_id=user_id,
                amount_cents=100 + index,
                paid_on=date(2024, 1, 1).replace(month=(index % 12) + 1, day=(index % 28) + 1),
                category_id=category_ids[index % len(category_ids)] if index % 7 else None,
            )

        statements.clear()
        assert (
            client.get(
                STATS_URL,
                params={"from": "2024-01-01", "to": "2024-12-31", "granularity": "day"},
            ).status_code
            == 200
        )
        heavy_count = len(statements)
    finally:
        event.remove(engine, "before_cursor_execute", _before_cursor_execute)

    assert minimal_count > 0
    assert heavy_count == minimal_count
    assert heavy_count <= 7
