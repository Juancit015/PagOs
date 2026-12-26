# Changelog

Todos los cambios importantes de **PagOs** se documentan en este archivo. El formato sigue las ideas de [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y cada etapa de [docs/ROADMAP.md](docs/ROADMAP.md) corresponde a una versión:

| Etapa | Versión |
|---|---|
| 0 — Planificación | `0.0.1` |
| 1 — Esqueleto, Docker Compose y CI | `0.1.0` |
| 2 — Cuentas, sesión y perfil | `0.2.0` |
| 3 — Pagos y dashboard | `0.3.0` |
| 4 — Historial y estadísticas | `0.4.0` |
| 5 — Importación CSV/XLSX | `0.5.0` |
| 6 — PAGOs AI en modo lectura | `0.6.0` |
| 7 — Acciones de IA con confirmación y release | `1.0.0` |

## [0.1.0] - 2026-12-25 — Etapa 1: Esqueleto, Docker Compose y CI

### Añadido

- **Backend (FastAPI + Python 3.13):**
  - Estructura modular inicial (`app/core`, `app/api`, `app/main.py`) con fábrica `create_app()`.
  - Configuración por entorno con `pydantic-settings` (`app/core/config.py`).
  - Conexión a PostgreSQL con SQLAlchemy 2 y sesión por petición (`app/core/db.py`).
  - Endpoint `GET /api/v1/health` que comprueba la base de datos con `SELECT 1` y devuelve `200` u `503`.
  - Alembic inicializado y conectado a `DATABASE_URL` y a los metadatos de la app.
  - Pruebas con pytest: raíz de la API, salud correcta y salud con base caída (`503`).
  - `Dockerfile`, `.dockerignore`, configuración de `ruff`, `mypy` estricto y `pytest`.
- **Frontend (React 19 + TypeScript + Vite 8 + Tailwind CSS 4):**
  - Página de bienvenida de PagOs que consulta `GET /api/v1/health` a través del proxy de Vite y muestra el estado de la API y la base de datos.
  - Cliente HTTP base en `src/shared/api/client.ts` y hook `src/features/health/useHealth.ts`.
  - Pruebas con Vitest + Testing Library (estado conectado y estado de error).
  - `Dockerfile` para el servidor de desarrollo con proxy hacia el servicio `backend`.
- **Entorno local:**
  - `docker-compose.yml` con `db` (PostgreSQL 17 con volumen persistente y healthcheck), `backend` (migraciones Alembic + Uvicorn con recarga) y `frontend` (Vite en `http://localhost:5173`).
  - `.env.example` con todas las variables previstas, sin secretos reales.
- **Integración continua:**
  - Flujo de GitHub Actions (`.github/workflows/ci.yml`) con dos trabajos: backend (PostgreSQL de servicio, ruff, mypy, Alembic, pytest) y frontend (oxlint, tsc, Vitest, build).
- **Documentación:**
  - `CHANGELOG.md` (este archivo) y `README.md` actualizado con instrucciones de arranque, desarrollo local y pruebas.

### Decisiones

- D-024: se fijan Python 3.13 y Node 24 LTS para desarrollo y contenedores; el lint del frontend usa `oxlint` (el incluido por la plantilla oficial de Vite) en lugar de ESLint.

## [0.0.1] - 2026-12-25 — Etapa 0: Planificación

### Añadido

- Documentos de producto y técnica: `README.md`, `docs/SPEC.md`, `docs/ARCHITECTURE.md`, `docs/AI.md`, `docs/ROADMAP.md` y `docs/DECISIONS.md` (D-001 a D-023).
- Licencia MIT (`LICENSE`) y `.gitignore`.
- Repositorio público en GitHub: <https://github.com/Juancit015/PagOs>.
