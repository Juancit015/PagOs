"""Importa todos los modelos para que Alembic y SQLAlchemy los conozcan."""

from app.modules.categories.models import Category
from app.modules.imports.models import Import, ImportRow
from app.modules.meta.models import Currency
from app.modules.payments.models import Payment
from app.modules.settings.models import AppSetting
from app.modules.users.models import Profile, User

__all__ = [
    "AppSetting",
    "Category",
    "Currency",
    "Import",
    "ImportRow",
    "Payment",
    "Profile",
    "User",
]
