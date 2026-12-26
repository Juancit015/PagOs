"""Pruebas de API para registro, sesión y cambio de contraseña."""

from datetime import timedelta

from fastapi.testclient import TestClient

from app.core.config import get_settings
from app.core.security import create_access_token
from tests.support import DEFAULT_EMAIL, DEFAULT_PASSWORD, login, register


def test_first_user_is_admin_and_second_is_not(client: TestClient) -> None:
    first = register(client, "Ana@Example.com", display_name="Ana")
    assert first.status_code == 201
    data = first.json()
    assert data["email"] == "ana@example.com"
    assert data["is_admin"] is True
    profile = data["profile"]
    assert profile["display_name"] == "Ana"
    assert profile["occupation"] == "Profesional independiente"
    assert profile["currency_code"] == "PEN"
    assert profile["timezone"] == "America/Lima"
    assert profile["locale"] == "es"
    assert profile["has_avatar"] is False
    # El registro no inicia sesión automáticamente.
    assert "pagos_session" not in client.cookies

    second = register(client, "luis@example.com", display_name="Luis")
    assert second.status_code == 201
    assert second.json()["is_admin"] is False


def test_register_duplicate_email_is_case_insensitive(client: TestClient) -> None:
    assert register(client, "ana@example.com").status_code == 201

    duplicate = register(client, "ANA@EXAMPLE.COM")

    assert duplicate.status_code == 409
    assert duplicate.json() == {
        "code": "email_taken",
        "message": "Ya existe una cuenta con ese email.",
    }


def test_register_rejects_weak_and_too_long_passwords(client: TestClient) -> None:
    weak = register(client, "ana@example.com", password="corta")
    assert weak.status_code == 422
    assert weak.json()["code"] == "validation_error"
    assert "contraseña" in weak.json()["message"]

    too_long = register(client, "ana@example.com", password="x" * 129)
    assert too_long.status_code == 422
    assert too_long.json()["code"] == "validation_error"


def test_register_rejects_invalid_email(client: TestClient) -> None:
    response = client.post(
        "/api/v1/auth/register",
        json={"email": "no-es-un-email", "password": DEFAULT_PASSWORD},
    )

    assert response.status_code == 422
    assert response.json()["code"] == "validation_error"


def test_register_derives_display_name_when_omitted(client: TestClient) -> None:
    response = register(client, "juan.perez@example.com", display_name=None)

    assert response.status_code == 201
    assert response.json()["profile"]["display_name"] == "juan.perez"


def test_login_sets_httponly_cookie_and_logout_clears_session(
    client: TestClient,
) -> None:
    assert register(client).status_code == 201

    logged_in = login(client)

    assert logged_in.status_code == 200
    assert logged_in.json()["email"] == DEFAULT_EMAIL
    assert logged_in.json()["profile"]["display_name"] == "Ana Pérez"
    cookie_header = logged_in.headers["set-cookie"].lower()
    assert "pagos_session=" in cookie_header
    assert "httponly" in cookie_header
    assert "samesite=lax" in cookie_header
    assert "path=/" in cookie_header

    me = client.get("/api/v1/auth/me")
    assert me.status_code == 200
    assert me.json()["email"] == DEFAULT_EMAIL

    logged_out = client.post("/api/v1/auth/logout")
    assert logged_out.status_code == 204

    after_logout = client.get("/api/v1/auth/me")
    assert after_logout.status_code == 401
    assert after_logout.json()["code"] == "unauthenticated"


def test_login_failures_are_generic(client: TestClient) -> None:
    assert register(client).status_code == 201

    wrong_password = login(client, DEFAULT_EMAIL, "OtraClave123")
    unknown_email = login(client, "nadie@example.com", "OtraClave123")

    assert wrong_password.status_code == 401
    assert unknown_email.status_code == 401
    assert wrong_password.json() == {
        "code": "invalid_credentials",
        "message": "Credenciales inválidas.",
    }
    assert unknown_email.json() == wrong_password.json()


def test_protected_endpoints_require_session(client: TestClient) -> None:
    assert client.get("/api/v1/auth/me").status_code == 401
    assert client.get("/api/v1/profile").status_code == 401
    assert client.patch("/api/v1/profile", json={"display_name": "X"}).status_code == 401
    assert (
        client.put(
            "/api/v1/profile/avatar",
            files={"file": ("foto.png", b"contenido", "image/png")},
        ).status_code
        == 401
    )
    assert client.delete("/api/v1/profile/avatar").status_code == 401
    assert client.get("/api/v1/profile/avatar").status_code == 401
    assert (
        client.post(
            "/api/v1/auth/change-password",
            json={
                "current_password": DEFAULT_PASSWORD,
                "new_password": "NuevaClave123",
            },
        ).status_code
        == 401
    )


def test_tampered_or_expired_cookie_is_rejected(client: TestClient) -> None:
    created = register(client)
    assert created.status_code == 201
    user_id = created.json()["id"]
    settings = get_settings()

    client.cookies.set(settings.cookie_name, "esto.no.es.un.jwt")
    tampered = client.get("/api/v1/auth/me")
    assert tampered.status_code == 401
    assert tampered.json()["code"] == "invalid_session"

    expired_token = create_access_token(user_id, expires_delta=timedelta(seconds=-5))
    client.cookies.set(settings.cookie_name, expired_token)
    expired = client.get("/api/v1/auth/me")
    assert expired.status_code == 401
    assert expired.json()["code"] == "invalid_session"


def test_change_password_requires_current_and_replaces_it(client: TestClient) -> None:
    assert register(client).status_code == 201
    assert login(client).status_code == 200

    wrong_current = client.post(
        "/api/v1/auth/change-password",
        json={
            "current_password": "Incorrecta123",
            "new_password": "NuevaClave456",
        },
    )
    assert wrong_current.status_code == 400
    assert wrong_current.json()["code"] == "invalid_current_password"

    weak_new = client.post(
        "/api/v1/auth/change-password",
        json={"current_password": DEFAULT_PASSWORD, "new_password": "corta"},
    )
    assert weak_new.status_code == 422

    changed = client.post(
        "/api/v1/auth/change-password",
        json={
            "current_password": DEFAULT_PASSWORD,
            "new_password": "NuevaClave456",
        },
    )
    assert changed.status_code == 204

    assert client.post("/api/v1/auth/logout").status_code == 204
    assert login(client, DEFAULT_EMAIL, DEFAULT_PASSWORD).status_code == 401
    assert login(client, DEFAULT_EMAIL, "NuevaClave456").status_code == 200


def test_login_rate_limit_blocks_after_failures(client: TestClient) -> None:
    assert register(client).status_code == 201

    for _ in range(5):
        assert login(client, DEFAULT_EMAIL, "Incorrecta123").status_code == 401

    blocked = login(client, DEFAULT_EMAIL, "Incorrecta123")
    assert blocked.status_code == 429
    assert blocked.json()["code"] == "rate_limited"
    assert int(blocked.headers["Retry-After"]) >= 1

    # Incluso la contraseña correcta queda bloqueada durante la ventana.
    assert login(client, DEFAULT_EMAIL, DEFAULT_PASSWORD).status_code == 429


def test_register_rate_limit_blocks_after_attempts(client: TestClient) -> None:
    for index in range(5):
        created = register(client, f"user{index}@example.com")
        assert created.status_code == 201

    blocked = register(client, "user5@example.com")

    assert blocked.status_code == 429
    assert blocked.json()["code"] == "rate_limited"
    assert "Retry-After" in blocked.headers


def test_unknown_route_uses_error_format(client: TestClient) -> None:
    response = client.get("/api/v1/no-existe")

    assert response.status_code == 404
    assert response.json() == {
        "code": "not_found",
        "message": "Recurso no encontrado.",
    }
