"""Pruebas de los endpoints de salud y de la raíz de la API."""

from collections.abc import Generator

from fastapi.testclient import TestClient
from sqlalchemy.exc import OperationalError

from app.core.db import get_db
from app.main import app


class BrokenSession:
    """Sesión falsa que simula una base de datos caída."""

    def execute(self, statement: object) -> object:
        raise OperationalError("SELECT 1", {}, Exception("base de datos no disponible"))


def _broken_db() -> Generator[BrokenSession, None, None]:
    yield BrokenSession()


def test_root_reports_api_info(client: TestClient) -> None:
    response = client.get("/")

    assert response.status_code == 200
    assert response.json()["name"] == "PagOs API"
    assert response.json()["version"] == "0.2.1"


def test_health_ok(client: TestClient) -> None:
    response = client.get("/api/v1/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok", "database": "ok", "version": "0.2.1"}


def test_health_returns_503_when_database_is_unavailable(client: TestClient) -> None:
    app.dependency_overrides[get_db] = _broken_db
    try:
        response = client.get("/api/v1/health")
    finally:
        app.dependency_overrides.clear()

    assert response.status_code == 503
    assert response.json() == {
        "status": "error",
        "database": "unavailable",
        "version": "0.2.1",
    }
