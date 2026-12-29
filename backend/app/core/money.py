"""Aritmética entera para importes en céntimos y porcentajes."""


def round_half_up_div(numerator: int, denominator: int) -> int:
    """Divide enteros no negativos redondeando la mitad hacia arriba."""
    if denominator <= 0:
        raise ValueError("El denominador debe ser positivo.")
    return (2 * numerator + denominator) // (2 * denominator)


def round_half_up_signed_div(numerator: int, denominator: int) -> int:
    """Divide enteros con signo redondeando la mitad hacia arriba en valor absoluto."""
    if denominator <= 0:
        raise ValueError("El denominador debe ser positivo.")
    magnitude = (2 * abs(numerator) + denominator) // (2 * denominator)
    return magnitude if numerator >= 0 else -magnitude


def signed_percentage_hundredths(
    difference_cents: int,
    base_cents: int,
) -> int | None:
    """Variación porcentual en centésimas de punto; `None` si la base es cero."""
    if base_cents == 0:
        return None
    return round_half_up_signed_div(difference_cents * 10_000, base_cents)
