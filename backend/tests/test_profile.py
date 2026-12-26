"""Pruebas de API para perfil, metadatos, avatar y aislamiento entre usuarios."""

import io
from pathlib import Path
from typing import cast

from fastapi.testclient import TestClient
from httpx import Response
from PIL import Image

from tests.support import (
    DEFAULT_EMAIL,
    DEFAULT_PASSWORD,
    login,
    register,
    register_and_login,
)


def _image_bytes(
    fmt: str = "JPEG",
    size: tuple[int, int] = (800, 600),
    color: tuple[int, int, int] = (20, 120, 200),
) -> bytes:
    buffer = io.BytesIO()
    Image.new("RGB", size, color).save(buffer, format=fmt)
    return buffer.getvalue()


def _upload_avatar(
    client: TestClient,
    content: bytes,
    filename: str = "foto.jpg",
    content_type: str = "image/jpeg",
) -> Response:
    return cast(
        Response,
        client.put(
            "/api/v1/profile/avatar",
            files={"file": (filename, content, content_type)},
        ),
    )


def test_meta_endpoints_are_public(client: TestClient) -> None:
    currencies = client.get("/api/v1/meta/currencies")
    assert currencies.status_code == 200
    items = {item["code"]: item for item in currencies.json()["items"]}
    assert set(items) == {"PEN", "USD", "EUR"}
    assert items["PEN"]["name"] == "Sol peruano"
    assert items["PEN"]["symbol"] == "S/"
    assert items["PEN"]["decimal_places"] == 2

    occupations = client.get("/api/v1/meta/occupations")
    assert occupations.status_code == 200
    occupation_items = occupations.json()["items"]
    assert len(occupation_items) == 16
    assert "Albañil" in occupation_items
    assert "Otro" in occupation_items


def test_get_profile_returns_defaults(client: TestClient) -> None:
    register_and_login(client)

    response = client.get("/api/v1/profile")

    assert response.status_code == 200
    data = response.json()
    assert data["display_name"] == "Ana Pérez"
    assert data["bio"] is None
    assert data["occupation"] == "Profesional independiente"
    assert data["occupation_custom"] is None
    assert data["currency_code"] == "PEN"
    assert data["timezone"] == "America/Lima"
    assert data["locale"] == "es"
    assert data["has_avatar"] is False
    assert data["updated_at"]


def test_update_profile_fields(client: TestClient) -> None:
    register_and_login(client)

    response = client.patch(
        "/api/v1/profile",
        json={
            "display_name": "  Ana María  ",
            "bio": "  Costurera independiente en Lima.  ",
            "occupation": "Cocinero",
            "currency_code": "usd",
            "timezone": "America/Bogota",
            "locale": "ES",
        },
    )

    assert response.status_code == 200
    data = response.json()
    assert data["display_name"] == "Ana María"
    assert data["bio"] == "Costurera independiente en Lima."
    assert data["occupation"] == "Cocinero"
    assert data["occupation_custom"] is None
    assert data["currency_code"] == "USD"
    assert data["timezone"] == "America/Bogota"
    assert data["locale"] == "es"

    me = client.get("/api/v1/auth/me")
    assert me.json()["profile"]["currency_code"] == "USD"
    assert me.json()["profile"]["display_name"] == "Ana María"

    cleared = client.patch("/api/v1/profile", json={"bio": None})
    assert cleared.status_code == 200
    assert cleared.json()["bio"] is None


def test_custom_occupation_requires_detail(client: TestClient) -> None:
    register_and_login(client)

    missing = client.patch("/api/v1/profile", json={"occupation": "Otro"})
    assert missing.status_code == 422
    assert missing.json()["code"] == "occupation_custom_required"

    with_detail = client.patch(
        "/api/v1/profile",
        json={"occupation": "Otro", "occupation_custom": "  Diseñadora gráfica  "},
    )
    assert with_detail.status_code == 200
    assert with_detail.json()["occupation"] == "Otro"
    assert with_detail.json()["occupation_custom"] == "Diseñadora gráfica"

    changed = client.patch("/api/v1/profile", json={"occupation": "Electricista"})
    assert changed.status_code == 200
    assert changed.json()["occupation"] == "Electricista"
    assert changed.json()["occupation_custom"] is None


def test_invalid_profile_values_are_rejected_without_side_effects(
    client: TestClient,
) -> None:
    register_and_login(client)
    before = client.get("/api/v1/profile").json()

    invalid_payloads = [
        ({"occupation": "Astronauta"}, 422, "invalid_occupation"),
        ({"timezone": "Marte/Olimpo"}, 422, "invalid_timezone"),
        ({"currency_code": "XYZ"}, 422, "invalid_currency"),
        ({"display_name": "   "}, 422, "invalid_display_name"),
        ({"bio": "x" * 301}, 422, "validation_error"),
        ({"occupation_custom": "x" * 61}, 422, "validation_error"),
        ({"display_name": ""}, 422, "validation_error"),
        ({"currency_code": None}, 422, "invalid_currency"),
        ({"timezone": None}, 422, "invalid_timezone"),
        ({"occupation": None}, 422, "invalid_occupation"),
        ({"user_id": "00000000-0000-0000-0000-000000000000"}, 422, "validation_error"),
        ({"is_admin": True}, 422, "validation_error"),
    ]
    for payload, expected_status, expected_code in invalid_payloads:
        response = client.patch("/api/v1/profile", json=payload)
        assert response.status_code == expected_status, (payload, response.text)
        assert response.json()["code"] == expected_code, payload

    after = client.get("/api/v1/profile").json()
    assert after == before


def test_user_cannot_see_or_touch_another_users_profile(client: TestClient) -> None:
    assert register(client, "ana@example.com", display_name="Ana").status_code == 201
    assert login(client, "ana@example.com").status_code == 200
    ana_updated = client.patch(
        "/api/v1/profile",
        json={"display_name": "Solo Ana", "bio": "Dato privado de Ana"},
    )
    assert ana_updated.status_code == 200
    ana_id = client.get("/api/v1/auth/me").json()["id"]
    ana_avatar = _upload_avatar(client, _image_bytes())
    assert ana_avatar.status_code == 200
    assert client.post("/api/v1/auth/logout").status_code == 204

    assert register(client, "bruno@example.com", display_name="Bruno").status_code == 201
    bruno_login = login(client, "bruno@example.com")
    assert bruno_login.status_code == 200
    bruno_profile = client.get("/api/v1/profile")
    assert bruno_profile.status_code == 200
    assert bruno_profile.json()["display_name"] == "Bruno"
    assert bruno_profile.json()["bio"] is None
    assert bruno_profile.json()["has_avatar"] is False
    # Bruno no puede obtener el avatar de Ana por su propia sesión.
    bruno_avatar = client.get("/api/v1/profile/avatar")
    assert bruno_avatar.status_code == 404
    assert bruno_avatar.json()["code"] == "avatar_not_found"

    # Intentar inyectar el id de Ana en su propio perfil se rechaza.
    injected = client.patch(
        "/api/v1/profile",
        json={"display_name": "Solo Bruno", "user_id": ana_id},
    )
    assert injected.status_code == 422
    assert client.get("/api/v1/profile").json()["display_name"] == "Bruno"

    assert client.post("/api/v1/auth/logout").status_code == 204
    assert login(client, "ana@example.com").status_code == 200
    ana_profile = client.get("/api/v1/profile").json()
    assert ana_profile["display_name"] == "Solo Ana"
    assert ana_profile["bio"] == "Dato privado de Ana"
    assert ana_profile["has_avatar"] is True
    assert client.get("/api/v1/profile/avatar").status_code == 200


def test_avatar_upload_get_and_delete(client: TestClient, uploads_dir: Path) -> None:
    register_and_login(client)

    uploaded = _upload_avatar(client, _image_bytes("PNG", (900, 600)), "foto.png", "image/png")
    assert uploaded.status_code == 200, uploaded.text
    assert uploaded.json()["has_avatar"] is True
    assert (uploads_dir / "avatars").is_dir()

    fetched = client.get("/api/v1/profile/avatar")
    assert fetched.status_code == 200
    assert fetched.headers["content-type"] == "image/webp"
    with Image.open(io.BytesIO(fetched.content)) as image:
        assert image.format == "WEBP"
        assert image.size == (512, 512)

    deleted = client.delete("/api/v1/profile/avatar")
    assert deleted.status_code == 204
    assert client.get("/api/v1/profile").json()["has_avatar"] is False
    gone = client.get("/api/v1/profile/avatar")
    assert gone.status_code == 404
    assert gone.json()["code"] == "avatar_not_found"


def test_avatar_rejects_invalid_files(client: TestClient) -> None:
    register_and_login(client)

    text_file = _upload_avatar(client, b"esto no es una imagen", "foto.txt", "text/plain")
    assert text_file.status_code == 422
    assert text_file.json()["code"] == "invalid_image"

    gif_file = _upload_avatar(client, _image_bytes("GIF", (100, 100)), "foto.gif", "image/gif")
    assert gif_file.status_code == 415
    assert gif_file.json()["code"] == "unsupported_image_type"

    too_big = _upload_avatar(client, b"\x89PNG\r\n\x1a\n" + b"0" * (2 * 1024 * 1024))
    assert too_big.status_code == 413
    assert too_big.json()["code"] == "file_too_large"

    assert client.get("/api/v1/profile").json()["has_avatar"] is False


def test_avatar_requires_authentication(client: TestClient) -> None:
    assert _upload_avatar(client, _image_bytes()).status_code == 401
    assert client.get("/api/v1/profile/avatar").status_code == 401
    assert client.delete("/api/v1/profile/avatar").status_code == 401


def test_login_still_works_after_profile_changes(client: TestClient) -> None:
    register_and_login(client)
    assert client.patch("/api/v1/profile", json={"display_name": "Nuevo Nombre"}).status_code == 200
    assert client.post("/api/v1/auth/logout").status_code == 204
    relogin = login(client, DEFAULT_EMAIL, DEFAULT_PASSWORD)

    assert relogin.status_code == 200
    assert relogin.json()["profile"]["display_name"] == "Nuevo Nombre"
