"""Fixtures compartidas de las pruebas del backend."""

from collections.abc import Generator

import pytest
from fastapi.testclient import TestClient

from app.main import app


@pytest.fixture
def client() -> Generator[TestClient, None, None]:
    """Cliente HTTP contra la app real (usa la base de datos configurada)."""
    with TestClient(app) as test_client:
        yield test_client
