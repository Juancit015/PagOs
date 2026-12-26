"""Esquemas de registro, sesión y cambio de contraseña."""

import uuid

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

from app.modules.users.schemas import ProfileRead


def _validate_new_password(value: str) -> str:
    if len(value) < 8:
        raise ValueError("La contraseña debe tener al menos 8 caracteres.")
    if len(value) > 128:
        raise ValueError("La contraseña no puede superar 128 caracteres.")
    return value


class RegisterRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    email: EmailStr
    password: str
    display_name: str | None = Field(default=None, max_length=60)

    @field_validator("password")
    @classmethod
    def _password_rules(cls, value: str) -> str:
        return _validate_new_password(value)


class LoginRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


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
    email: str
    is_admin: bool
    profile: ProfileRead
