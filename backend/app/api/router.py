"""Router raíz de la API v1. Los módulos de dominio se añaden aquí por etapa."""

from fastapi import APIRouter

from app.api import health
from app.modules.auth.router import router as auth_router
from app.modules.meta.router import router as meta_router
from app.modules.users.router import router as profile_router

api_router = APIRouter()
api_router.include_router(health.router)
api_router.include_router(auth_router)
api_router.include_router(profile_router)
api_router.include_router(meta_router)
