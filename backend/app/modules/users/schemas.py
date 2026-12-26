"""Esquemas de entrada y salida del perfil."""

import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class ProfileRead(BaseModel):
    display_name: str
    bio: str | None
    occupation: str
    occupation_custom: str | None
    currency_code: str
    timezone: str
    locale: str
    has_avatar: bool
    updated_at: datetime


class ProfileUpdate(BaseModel):
    """Cambios parciales del perfil; los campos no enviados no se modifican."""

    model_config = ConfigDict(extra="forbid")

    display_name: str | None = Field(default=None, min_length=1, max_length=60)
    bio: str | None = Field(default=None, max_length=300)
    occupation: str | None = Field(default=None, max_length=40)
    occupation_custom: str | None = Field(default=None, max_length=60)
    currency_code: str | None = Field(default=None, min_length=3, max_length=3)
    timezone: str | None = Field(default=None, max_length=64)
    locale: str | None = Field(default=None, min_length=2, max_length=10)


class UserSummary(BaseModel):
    """Datos públicos del usuario para respuestas propias (`/auth/me`)."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    username: str
    is_admin: bool
