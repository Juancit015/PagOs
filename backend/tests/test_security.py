"""Pruebas unitarias de hash de contraseñas y JWT."""

import uuid
from datetime import timedelta

from app.core.security import (
    create_access_token,
    decode_access_token,
    hash_password,
    verify_password,
)


def test_password_hash_is_argon2id_and_verifies() -> None:
    password_hash = hash_password("ClaveSegura123")

    assert password_hash.startswith("$argon2id$")
    assert password_hash != "ClaveSegura123"
    assert verify_password("ClaveSegura123", password_hash) is True
    assert verify_password("OtraClave123", password_hash) is False


def test_verify_password_handles_invalid_hash() -> None:
    assert verify_password("ClaveSegura123", "no-es-un-hash") is False


def test_access_token_roundtrip() -> None:
    subject = str(uuid.uuid4())

    token = create_access_token(subject)

    assert decode_access_token(token) == subject


def test_expired_and_tampered_tokens_are_rejected() -> None:
    subject = str(uuid.uuid4())
    expired = create_access_token(subject, expires_delta=timedelta(seconds=-10))

    assert decode_access_token(expired) is None
    assert decode_access_token("token.invalido.firma") is None
    assert decode_access_token(create_access_token(subject) + "x") is None
