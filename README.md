# PagOs

Sistema web open source de gestión de ingresos personales para trabajadores independientes y pequeños emprendedores que cobran día a día.

> **Estado:** Etapa 2 completada — cuentas, sesión y perfil (registro con usuario, login, perfil editable, foto de avatar, moneda y zona horaria). Versión `0.2.1` con los ajustes de acceso (usuario en lugar de email, USD por defecto, ver contraseña y placeholders). Siguiente: Etapa 3 (ingresos y dashboard). Ver [hoja de ruta](docs/ROADMAP.md).

## Qué es PagOs

PagOs permite registrar los ingresos que recibes cada día, ver un dashboard con tus números reales, consultar tu historial y tus estadísticas, importar pagos desde Excel/CSV y conversar con un agente de IA (PAGOs AI) que consulta tus datos usando herramientas internas.

La app habla siempre de **ingresos** en su interfaz; "PagOs" queda como marca del producto.

## Alcance de la v1 (resumen)

- Solo **ingresos** (no gastos, no saldos, no presupuestos).
- Cuentas de usuario con nombre de usuario y contraseña, con **aislamiento total de datos** entre usuarios.
- Perfil editable: nombre, descripción, foto, oficio, moneda (por defecto `USD`) y zona horaria.
- Registro de pagos diarios con monto, fecha, descripción y categoría.
- Dashboard con ingresos del mes, pagos registrados, promedio diario, proyección estimada y actividad reciente.
- Historial con filtros y estadísticas (mejor día, mejor semana, mejor mes, categorías, series).
- Importación de **CSV y XLSX** con vista previa, validación, detección de duplicados y confirmación manual.
- **PAGOs AI:** chat con agente que consulta tus datos mediante herramientas. Las acciones de escritura (crear un pago) requieren confirmación explícita.
- Configuración de proveedor de IA (OpenAI, Anthropic, Gemini u OpenAI-compatible) a nivel de instancia, con clave cifrada en el servidor.
- Ejecución **local** con Docker Compose, distribuible como proyecto open source.

## Arranque rápido con Docker

Requisitos: [Docker Desktop](https://www.docker.com/products/docker-desktop/) en marcha (con Docker Compose v2+).

```bash
git clone https://github.com/Juancit015/PagOs.git
cd PagOs
docker compose up --build
```

Abre **<http://localhost:5173>**. Si aún no hay sesión, te llevará a la pantalla de inicio de sesión.

**Primer uso:**
1. Entra en **Crear cuenta** (`/register`) y registra tu nombre, usuario y contraseña (mínimo 8 caracteres). El usuario admite de 3 a 30 caracteres: letras, números, punto, guion o guion bajo.
2. Inicia sesión en `/login` con tu usuario y contraseña. El registro no abre sesión automáticamente. Puedes mostrar u ocultar la contraseña con el botón del ojo.
3. Ve a **Perfil** para personalizar tu nombre, oficio, moneda, zona horaria y foto.
4. Al terminar, pulsa **Salir**. Tu sesión se guarda en una cookie `HttpOnly` y tu contraseña con Argon2id; la foto se recorta a 512×512 y se guarda como WebP sin metadatos.

El **primer usuario registrado** de la instalación es el administrador (podrá configurar la IA a partir de la Etapa 6; nunca ve datos financieros de otros usuarios).

| Servicio | Dirección | Notas |
|---|---|---|
| Frontend (Vite) | <http://localhost:5173> | Proxy de `/api` hacia el backend |
| Backend (FastAPI) | <http://localhost:8000> | Documentación interactiva en <http://localhost:8000/docs> |
| Salud de la API | <http://localhost:8000/api/v1/health> | Respuesta esperada: `{"status":"ok","database":"ok","version":"0.2.1"}` |
| PostgreSQL 17 | `localhost:5432` | Datos persistentes en el volumen `pagos_pgdata` |

`docker compose` funciona sin `.env` gracias a valores por defecto. Si quieres personalizar algo, copia `.env.example` a `.env` (en PowerShell: `Copy-Item .env.example .env`). **Nunca subas `.env` a git.**

Comandos útiles:

```bash
docker compose logs -f backend   # ver registros del backend
docker compose down              # detener servicios (conserva la base de datos)
docker compose down -v           # detener y borrar también los datos locales
```

## Desarrollo local (sin contenedores para la app)

Útil para depurar con recarga rápida. Necesitas: Docker (solo para la base de datos), [uv](https://docs.astral.sh/uv/), Python 3.13 (uv lo gestiona), Node 24 LTS y npm.

### 1. Base de datos

```bash
docker compose up -d db
```

### 2. Backend

```bash
cd backend
uv sync
uv run alembic upgrade head
uv run uvicorn app.main:app --reload
```

La URL por defecto del backend local es `postgresql+psycopg://pagos:pagos@localhost:5432/pagos` (se puede cambiar con `DATABASE_URL` en `.env`).

### 3. Frontend

En otra terminal:

```bash
cd frontend
npm install
npm run dev
```

El servidor de Vite en `http://localhost:5173` reenvía `/api` a `http://localhost:8000`. Si tu backend está en otra dirección, define `VITE_PROXY_TARGET`.

## Pruebas y calidad

Backend (desde `backend/`, con la base de datos levantada):

```bash
uv run ruff check .              # lint y orden de imports
uv run ruff format --check .     # formato
uv run mypy app tests            # tipos estrictos
uv run pytest                    # pruebas
```

Frontend (desde `frontend/`):

```bash
npm run lint        # oxlint
npm run typecheck   # TypeScript
npm test            # Vitest + Testing Library
npm run build       # compilación de producción
```

La integración continua (`.github/workflows/ci.yml`) ejecuta todo lo anterior en cada push a `main` y en cada pull request, con un PostgreSQL 17 de servicio para el backend.

## Estructura del repositorio

```
PagOs/
├─ .github/workflows/ci.yml   # CI: backend + frontend
├─ docs/                      # especificación, arquitectura, IA, roadmap y decisiones
├─ backend/
│  ├─ alembic/versions/       # migraciones 0001_accounts y 0002_username_usd (monedas, usuarios, perfiles, ajustes)
│  ├─ app/
│  │  ├─ main.py              # fábrica de FastAPI, CORS y manejo de errores
│  │  ├─ api/                 # /health y router raíz de la API v1
│  │  ├─ core/                # config, db, errors, security (Argon2/JWT) y rate_limit
│  │  ├─ modules/
│  │  │  ├─ auth/             # registro, login, logout, me y cambio de contraseña
│  │  │  ├─ users/            # perfil y avatar
│  │  │  ├─ meta/             # monedas y oficios
│  │  │  └─ settings/         # app_settings
│  │  └─ models_registry.py   # registra todos los modelos para Alembic
│  ├─ tests/                  # pytest: seguridad, auth, perfil, avatar y aislamiento
│  ├─ Dockerfile
│  └─ pyproject.toml
├─ frontend/
│  ├─ src/
│  │  ├─ App.tsx              # proveedores (Query, Router, Auth) y rutas
│  │  ├─ app/                 # router, guards, layout, inicio
│  │  ├─ features/
│  │  │  ├─ auth/             # login, registro, sesión y API
│  │  │  ├─ profile/          # perfil, avatar, cambio de contraseña
│  │  │  ├─ about/            # acerca de PagOs
│  │  │  └─ health/           # hook de estado de la API
│  │  ├─ shared/              # cliente HTTP, tipos, UI, versión
│  │  └─ test/                # configuración de Vitest y utilidades de prueba
│  ├─ Dockerfile
│  └─ package.json
├─ docker-compose.yml
├─ .env.example
├─ CHANGELOG.md
├─ LICENSE
└─ README.md
```

El backend organiza cada dominio en `backend/app/modules/<modulo>/` con capas `router → service → repository` siguiendo [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). El frontend agrupa la UI por funcionalidad en `frontend/src/features/` y comparte cliente HTTP y componentes en `frontend/src/shared/`.

## Documentación

| Documento | Contenido |
|---|---|
| [docs/SPEC.md](docs/SPEC.md) | Especificación funcional: módulos, reglas de negocio y definiciones de métricas |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Stack, estructura del repositorio, modelo de datos, API y seguridad |
| [docs/AI.md](docs/AI.md) | Agente PAGOs AI: proveedores, herramientas, confirmaciones y privacidad |
| [docs/ROADMAP.md](docs/ROADMAP.md) | Etapas de desarrollo con entregables y criterios de "terminado" |
| [docs/DECISIONS.md](docs/DECISIONS.md) | Registro de decisiones tomadas y sus motivos |
| [CHANGELOG.md](CHANGELOG.md) | Cambios de cada etapa/versión |

## Stack

- **Frontend:** React 19 + TypeScript + Vite 8, Tailwind CSS 4, React Router, TanStack Query, React Hook Form + Zod (Recharts se añadirá en la Etapa 4).
- **Backend:** Python 3.13 con FastAPI, SQLAlchemy 2.0, Alembic, Pydantic v2, gestionado con `uv`; Argon2id (`pwdlib`), PyJWT y Pillow.
- **Base de datos:** PostgreSQL 17.
- **Calidad:** ruff, mypy, pytest, oxlint, Vitest, GitHub Actions.
- **Infra local:** Docker Compose (PostgreSQL + backend + frontend).

## Hoja de ruta

| Etapa | Versión | Objetivo | Estado |
|---|---|---|---|
| 0 | 0.0.1 | Planificación y decisiones (documentos) | ✅ |
| 1 | 0.1.0 | Esqueleto del monorepo, Docker Compose y CI | ✅ |
| 2 | 0.2.0 | Cuentas, sesión y perfil | ✅ |
| 3 | 0.3.0 | Pagos y dashboard | Pendiente |
| 4 | 0.4.0 | Historial y estadísticas | Pendiente |
| 5 | 0.5.0 | Importación CSV/XLSX con vista previa y confirmación | Pendiente |
| 6 | 0.6.0 | PAGOs AI en modo lectura (chat + herramientas) | Pendiente |
| 7 | 1.0.0 | Acciones de IA con confirmación, pulido y release | Pendiente |

> Los ajustes de la Etapa 2 (usuario en lugar de email, moneda por defecto USD, ver contraseña y placeholders) se publicaron como `0.2.1`.

Detalle de todas las etapas en [docs/ROADMAP.md](docs/ROADMAP.md).

## Licencia

MIT — ver [LICENSE](LICENSE).
