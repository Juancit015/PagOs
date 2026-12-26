"""Esquemas de salida de metadatos (monedas y oficios)."""

from pydantic import BaseModel, ConfigDict


class CurrencyRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    code: str
    name: str
    symbol: str
    decimal_places: int


class CurrenciesResponse(BaseModel):
    items: list[CurrencyRead]


class OccupationsResponse(BaseModel):
    items: list[str]
