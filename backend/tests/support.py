"""Utilidades compartidas por los tests de API."""

from typing import cast

from fastapi.testclient import TestClient
from httpx import Response

DEFAULT_PASSWORD = "ClaveSegura123"
DEFAULT_USERNAME = "ana"
DEFAULT_DISPLAY_NAME = "Ana Pérez"


def register(
    client: TestClient,
    username: str = DEFAULT_USERNAME,
    password: str = DEFAULT_PASSWORD,
    display_name: str | None = DEFAULT_DISPLAY_NAME,
) -> Response:
    payload: dict[str, str] = {"username": username, "password": password}
    if display_name is not None:
        payload["display_name"] = display_name
    return cast(Response, client.post("/api/v1/auth/register", json=payload))


def login(
    client: TestClient,
    username: str = DEFAULT_USERNAME,
    password: str = DEFAULT_PASSWORD,
) -> Response:
    return cast(
        Response,
        client.post(
            "/api/v1/auth/login",
            json={"username": username, "password": password},
        ),
    )


def register_and_login(
    client: TestClient,
    username: str = DEFAULT_USERNAME,
    password: str = DEFAULT_PASSWORD,
    display_name: str | None = DEFAULT_DISPLAY_NAME,
) -> Response:
    registered = register(client, username, password, display_name)
    assert registered.status_code == 201, registered.text
    logged_in = login(client, username, password)
    assert logged_in.status_code == 200, logged_in.text
    return logged_in
