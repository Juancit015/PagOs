"""Esquemas de registro, sesión y cambio de contraseña."""

import re
import uuid

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.modules.users.schemas import ProfileRead

_USERNAME_RE = re.compile(r"^[a-z0-9][a-z0-9._-]{2,29}$")
USERNAME_ERROR = (
    "El usuario debe tener entre 3 y 30 caracteres y usar solo letras, números, "
    "punto, guion o guion bajo (sin espacios)."
)


def _validate_username(value: str) -> str:
    normalized = value.strip().lower()
    if not _USERNAME_RE.fullmatch(normalized):
        raise ValueError(USERNAME_ERROR)
    return normalized


def _validate_new_password(value: str) -> str:
    if len(value) < 8:
        raise ValueError("La contraseña debe tener al menos 8 caracteres.")
    if len(value) > 128:
        raise ValueError("La contraseña no puede superar 128 caracteres.")
    if not re.search(r"[A-Z]", value):
        raise ValueError("La contraseña debe incluir al menos una letra mayúscula.")
    if not re.search(r"[a-z]", value):
        raise ValueError("La contraseña debe incluir al menos una letra minúscula.")
    if not re.search(r"[0-9]", value):
        raise ValueError("La contraseña debe incluir al menos un número.")
    return value


class RegisterRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    display_name: str = Field(min_length=1, max_length=60)
    username: str
    password: str

    @field_validator("display_name")
    @classmethod
    def _display_name_rules(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("El nombre es obligatorio.")
        return cleaned

    @field_validator("username")
    @classmethod
    def _username_rules(cls, value: str) -> str:
        return _validate_username(value)

    @field_validator("password")
    @classmethod
    def _password_rules(cls, value: str) -> str:
        return _validate_new_password(value)


class LoginRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    username: str = Field(min_length=1, max_length=30)
    password: str = Field(min_length=1, max_length=128)

    @field_validator("username")
    @classmethod
    def _normalize_username(cls, value: str) -> str:
        return value.strip().lower()


class ChangePasswordRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    current_password: str = Field(min_length=1, max_length=128)
    new_password: str

    @field_validator("new_password")
    @classmethod
    def _password_rules(cls, value: str) -> str:
        return _validate_new_password(value)


class MeResponse(BaseModel):
    id: uuid.UUID
    username: str
    is_admin: bool
    profile: ProfileRead
