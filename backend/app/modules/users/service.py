"""Reglas de negocio de usuarios, perfil y avatar."""

import io
import os
import uuid
from datetime import UTC, datetime
from pathlib import Path
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from fastapi import status
from PIL import Image, ImageOps, UnidentifiedImageError
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.errors import AppError
from app.modules.meta import service as meta_service
from app.modules.meta.constants import (
    DEFAULT_CURRENCY,
    DEFAULT_LOCALE,
    DEFAULT_OCCUPATION,
    DEFAULT_TIMEZONE,
    OCCUPATIONS,
    OTHER_OCCUPATION,
)
from app.modules.users import repository
from app.modules.users.models import Profile, User
from app.modules.users.schemas import ProfileRead, ProfileUpdate

ALLOWED_AVATAR_FORMATS = {"JPEG", "PNG", "WEBP"}
AVATAR_SIZE = 512
MAX_AVATAR_PIXELS = 40_000_000
AVATAR_SUBDIR = "avatars"


def _utcnow() -> datetime:
    return datetime.now(UTC)


def get_user_by_id(db: Session, user_id: uuid.UUID) -> User | None:
    return repository.get_user_by_id(db, user_id)


def get_user_by_username(db: Session, username: str) -> User | None:
    return repository.get_user_by_username(db, username)


def count_users(db: Session) -> int:
    return repository.count_users(db)


def create_user_with_profile(
    db: Session,
    *,
    username: str,
    password_hash: str,
    display_name: str,
    is_admin: bool,
) -> User:
    """Crea usuario y perfil con valores por defecto (USD, America/Lima)."""
    user = User(username=username, password_hash=password_hash, is_admin=is_admin)
    user.profile = Profile(
        display_name=display_name,
        occupation=DEFAULT_OCCUPATION,
        currency_code=DEFAULT_CURRENCY,
        timezone=DEFAULT_TIMEZONE,
        locale=DEFAULT_LOCALE,
    )
    repository.add_user(db, user)
    db.flush()
    return user


def profile_to_read(profile: Profile) -> ProfileRead:
    return ProfileRead(
        display_name=profile.display_name,
        bio=profile.bio,
        occupation=profile.occupation,
        occupation_custom=profile.occupation_custom,
        currency_code=profile.currency_code,
        timezone=profile.timezone,
        locale=profile.locale,
        has_avatar=bool(profile.avatar_path),
        updated_at=profile.updated_at,
    )


def _get_profile_or_raise(db: Session, user: User) -> Profile:
    profile = repository.get_profile(db, user.id)
    if profile is None:
        raise AppError(status.HTTP_404_NOT_FOUND, "profile_not_found", "Perfil no encontrado.")
    return profile


def get_profile(db: Session, user: User) -> ProfileRead:
    return profile_to_read(_get_profile_or_raise(db, user))


def update_profile(db: Session, user: User, data: ProfileUpdate) -> ProfileRead:
    """Aplica cambios parciales validando todas las reglas antes de modificar."""
    profile = _get_profile_or_raise(db, user)
    fields = data.model_dump(exclude_unset=True)

    new_display_name = profile.display_name
    new_bio = profile.bio
    new_occupation = profile.occupation
    new_custom = profile.occupation_custom
    new_currency = profile.currency_code
    new_timezone = profile.timezone
    new_locale = profile.locale

    if "display_name" in fields:
        value = fields["display_name"]
        if not isinstance(value, str) or not value.strip():
            raise AppError(
                status.HTTP_422_UNPROCESSABLE_CONTENT,
                "invalid_display_name",
                "El nombre visible es obligatorio.",
            )
        new_display_name = value.strip()

    if "bio" in fields:
        raw_bio = fields["bio"]
        if raw_bio is None:
            new_bio = None
        elif isinstance(raw_bio, str):
            new_bio = raw_bio.strip() or None
        else:
            raise AppError(
                status.HTTP_422_UNPROCESSABLE_CONTENT,
                "invalid_bio",
                "La descripción no es válida.",
            )
        if new_bio is not None and len(new_bio) > 300:
            raise AppError(
                status.HTTP_422_UNPROCESSABLE_CONTENT,
                "invalid_bio",
                "La descripción no puede superar 300 caracteres.",
            )

    if "occupation" in fields:
        raw_occupation = fields["occupation"]
        if not isinstance(raw_occupation, str) or raw_occupation not in OCCUPATIONS:
            raise AppError(
                status.HTTP_422_UNPROCESSABLE_CONTENT,
                "invalid_occupation",
                "El oficio seleccionado no es válido.",
            )
        new_occupation = raw_occupation

    if "occupation_custom" in fields:
        raw_custom = fields["occupation_custom"]
        new_custom = raw_custom.strip() if isinstance(raw_custom, str) else None
        if new_custom == "":
            new_custom = None

    if new_occupation == OTHER_OCCUPATION:
        if not new_custom:
            raise AppError(
                status.HTTP_422_UNPROCESSABLE_CONTENT,
                "occupation_custom_required",
                "Especifica tu oficio cuando eliges «Otro».",
            )
        if len(new_custom) > 60:
            raise AppError(
                status.HTTP_422_UNPROCESSABLE_CONTENT,
                "invalid_occupation_custom",
                "El detalle del oficio no puede superar 60 caracteres.",
            )
    else:
        new_custom = None

    if "currency_code" in fields:
        raw_currency = fields["currency_code"]
        if not isinstance(raw_currency, str):
            raise AppError(
                status.HTTP_422_UNPROCESSABLE_CONTENT,
                "invalid_currency",
                "La moneda seleccionada no es válida.",
            )
        code = raw_currency.strip().upper()
        meta_service.ensure_currency_exists(db, code)
        new_currency = code

    if "timezone" in fields:
        raw_timezone = fields["timezone"]
        if not isinstance(raw_timezone, str) or not raw_timezone.strip():
            raise AppError(
                status.HTTP_422_UNPROCESSABLE_CONTENT,
                "invalid_timezone",
                "La zona horaria no es válida.",
            )
        tz_name = raw_timezone.strip()
        try:
            ZoneInfo(tz_name)
        except (ZoneInfoNotFoundError, ValueError):
            raise AppError(
                status.HTTP_422_UNPROCESSABLE_CONTENT,
                "invalid_timezone",
                "La zona horaria no es válida.",
            ) from None
        new_timezone = tz_name

    if "locale" in fields:
        raw_locale = fields["locale"]
        if not isinstance(raw_locale, str) or not raw_locale.strip():
            raise AppError(
                status.HTTP_422_UNPROCESSABLE_CONTENT,
                "invalid_locale",
                "El idioma no es válido.",
            )
        new_locale = raw_locale.strip().lower()

    profile.display_name = new_display_name
    profile.bio = new_bio
    profile.occupation = new_occupation
    profile.occupation_custom = new_custom
    profile.currency_code = new_currency
    profile.timezone = new_timezone
    profile.locale = new_locale
    profile.updated_at = _utcnow()
    db.commit()
    db.refresh(profile)
    return profile_to_read(profile)


def _upload_root() -> Path:
    return Path(get_settings().upload_dir).resolve()


def _reencode_avatar(data: bytes) -> bytes:
    """Valida el contenido real de la imagen, recorta a 512×512 y re-codifica a WebP."""
    if not data:
        raise AppError(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            "invalid_image",
            "El archivo está vacío.",
        )
    try:
        with Image.open(io.BytesIO(data)) as probe:
            image_format = probe.format
            width, height = probe.size
            probe.verify()
    except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombError):
        raise AppError(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            "invalid_image",
            "El archivo no es una imagen válida (JPEG, PNG o WebP).",
        ) from None

    if image_format not in ALLOWED_AVATAR_FORMATS:
        raise AppError(
            status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            "unsupported_image_type",
            "La foto debe ser JPEG, PNG o WebP.",
        )
    if width * height > MAX_AVATAR_PIXELS:
        raise AppError(
            status.HTTP_413_CONTENT_TOO_LARGE,
            "image_too_large",
            "La imagen tiene demasiados píxeles.",
        )

    try:
        with Image.open(io.BytesIO(data)) as img:
            img.load()
            normalized = ImageOps.exif_transpose(img)
            has_alpha = normalized.mode in ("RGBA", "LA") or (
                normalized.mode == "P" and "transparency" in normalized.info
            )
            converted = normalized.convert("RGBA" if has_alpha else "RGB")
            square = ImageOps.fit(
                converted,
                (AVATAR_SIZE, AVATAR_SIZE),
                method=Image.Resampling.LANCZOS,
                centering=(0.5, 0.5),
            )
            output = io.BytesIO()
            # WebP sin EXIF ni metadatos del archivo original.
            square.save(output, format="WEBP", quality=85, method=4)
            return output.getvalue()
    except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombError):
        raise AppError(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            "invalid_image",
            "No se pudo procesar la imagen.",
        ) from None


def set_avatar(db: Session, user: User, data: bytes) -> ProfileRead:
    """Valida, recorta, re-codifica y guarda la foto de perfil del usuario."""
    settings = get_settings()
    if len(data) > settings.max_avatar_bytes:
        max_mb = settings.max_avatar_bytes // (1024 * 1024)
        raise AppError(
            status.HTTP_413_CONTENT_TOO_LARGE,
            "file_too_large",
            f"La foto supera el máximo permitido ({max_mb} MB).",
        )

    processed = _reencode_avatar(data)
    profile = _get_profile_or_raise(db, user)

    avatars_dir = _upload_root() / AVATAR_SUBDIR
    avatars_dir.mkdir(parents=True, exist_ok=True)
    final_path = avatars_dir / f"{user.id}.webp"
    temp_path = avatars_dir / f"{user.id}.{uuid.uuid4().hex}.tmp"
    temp_path.write_bytes(processed)
    os.replace(temp_path, final_path)

    profile.avatar_path = f"{AVATAR_SUBDIR}/{user.id}.webp"
    profile.updated_at = _utcnow()
    db.commit()
    db.refresh(profile)
    return profile_to_read(profile)


def delete_avatar(db: Session, user: User) -> None:
    """Borra la foto de perfil (archivo y referencia)."""
    profile = _get_profile_or_raise(db, user)
    if profile.avatar_path:
        root = _upload_root()
        candidate = (root / profile.avatar_path).resolve()
        if candidate.is_relative_to(root):
            candidate.unlink(missing_ok=True)
    profile.avatar_path = None
    profile.updated_at = _utcnow()
    db.commit()


def get_avatar_path(db: Session, user: User) -> Path:
    """Devuelve la ruta segura del archivo de avatar o lanza 404."""
    profile = _get_profile_or_raise(db, user)
    not_found = AppError(
        status.HTTP_404_NOT_FOUND,
        "avatar_not_found",
        "No hay foto de perfil para este usuario.",
    )
    if not profile.avatar_path:
        raise not_found
    root = _upload_root()
    candidate = (root / profile.avatar_path).resolve()
    if not candidate.is_relative_to(root) or not candidate.is_file():
        raise not_found
    return candidate
