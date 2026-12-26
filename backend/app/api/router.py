"""Router raíz de la API v1. Los módulos de dominio se añadirán aquí por etapa."""

from fastapi import APIRouter

from app.api import health

api_router = APIRouter()
api_router.include_router(health.router)
