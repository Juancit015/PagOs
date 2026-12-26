"""Utilidades compartidas por los tests de API."""

from typing import cast

from fastapi.testclient import TestClient
from httpx import Response

DEFAULT_PASSWORD = "ClaveSegura123"
DEFAULT_EMAIL = "ana@example.com"


def register(
    client: TestClient,
    email: str = DEFAULT_EMAIL,
    password: str = DEFAULT_PASSWORD,
    display_name: str | None = "Ana Pérez",
) -> Response:
    payload: dict[str, str] = {"email": email, "password": password}
    if display_name is not None:
        payload["display_name"] = display_name
    return cast(Response, client.post("/api/v1/auth/register", json=payload))


def login(
    client: TestClient,
    email: str = DEFAULT_EMAIL,
    password: str = DEFAULT_PASSWORD,
) -> Response:
    return cast(
        Response,
        client.post(
            "/api/v1/auth/login",
            json={"email": email, "password": password},
        ),
    )


def register_and_login(
    client: TestClient,
    email: str = DEFAULT_EMAIL,
    password: str = DEFAULT_PASSWORD,
    display_name: str | None = "Ana Pérez",
) -> Response:
    registered = register(client, email, password, display_name)
    assert registered.status_code == 201, registered.text
    logged_in = login(client, email, password)
    assert logged_in.status_code == 200, logged_in.text
    return logged_in
