"""Catálogo fijo de categorías del sistema (fuente: docs/SPEC.md)."""

import uuid

SYSTEM_CATEGORY_SPECS: tuple[tuple[str, str], ...] = (
    ("jornal", "Jornal / trabajo diario"),
    ("servicios", "Servicios"),
    ("ventas", "Ventas"),
    ("propinas", "Propinas"),
    ("comisiones", "Comisiones"),
    ("otros", "Otros"),
)

SYSTEM_CATEGORY_NAMES: tuple[str, ...] = tuple(name for _key, name in SYSTEM_CATEGORY_SPECS)


def system_category_id(key: str) -> uuid.UUID:
    """UUID determinista de una categoría del sistema para seed y pruebas."""
    return uuid.uuid5(uuid.NAMESPACE_URL, f"pagos:category:{key}")


SYSTEM_CATEGORY_IDS: frozenset[uuid.UUID] = frozenset(
    system_category_id(key) for key, _name in SYSTEM_CATEGORY_SPECS
)
