"""Consultas de usuarios y perfiles."""

import uuid

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.modules.users.models import Profile, User


def count_users(db: Session) -> int:
    total = db.scalar(select(func.count()).select_from(User))
    return int(total or 0)


def get_user_by_username(db: Session, username: str) -> User | None:
    return db.scalar(select(User).where(User.username == username))


def get_user_by_id(db: Session, user_id: uuid.UUID) -> User | None:
    return db.get(User, user_id)


def get_profile(db: Session, user_id: uuid.UUID) -> Profile | None:
    return db.get(Profile, user_id)


def add_user(db: Session, user: User) -> None:
    db.add(user)
