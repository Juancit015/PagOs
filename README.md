# PagOs

Sistema web open source de gestión de ingresos personales para trabajadores independientes y pequeños emprendedores que cobran día a día.

> **Estado:** Etapa 5 completada — importación CSV/XLSX con vista previa y confirmación. Versión `0.5.0` con carga de CSV/XLSX de hasta 2 MB, 5 000 filas y 50 columnas, detección automática de columnas o mapeo manual con menús desplegables, vista previa paginada con errores, avisos y duplicados, opción explícita «Importar duplicadas», confirmación transaccional e idempotente que refleja los ingresos en Dashboard, Ingresos y Estadísticas, borradores con expiración a 24 h e historial con descarte; además conserva filtros combinables en Ingresos, Estadísticas con Recharts, menús desplegables accesibles y política de contraseñas con checklist en tiempo real; pruebas unitarias y E2E con Playwright en CI. Siguiente: Etapa 6 (PAGOs AI en modo lectura). Ver [hoja de ruta](docs/ROADMAP.md).

## Qué es PagOs

PagOs permite registrar los ingresos que recibes cada día, ver un dashboard con tus números reales, consultar tu historial y tus estadísticas, importar pagos desde Excel/CSV y conversar con un agente de IA (PAGOs AI) que consulta tus datos usando herramientas internas.

La app habla siempre de **ingresos** en su interfaz; "PagOs" queda como marca del producto.

## Funcionalidades disponibles (versión 0.5.0)

- **Cuentas y perfil:** registro con nombre de usuario, sesión con cookie `HttpOnly`, perfil editable con oficio, moneda (`USD` por defecto), zona horaria, foto de avatar y cambio de contraseña. Las contraseñas nuevas exigen 8–128 caracteres con mayúscula, minúscula y número, y se acompañan de una checklist accesible en tiempo real en Registro y Perfil.
- **Dashboard (`/`):** ingresos del mes, cantidad de ingresos, promedio diario, proyección mensual etiquetada como estimación, actividad reciente, estado vacío y aviso cuando hay ingresos en otra moneda.
- **Ingresos (`/payments`):** registro rápido con monto, fecha local, descripción opcional y categoría; lista paginada de 20 por página; edición; eliminación con confirmación en línea; y panel desplegable de **categorías** con seis categorías del sistema y categorías propias (crear, renombrar, eliminar o desactivar si tienen ingresos). Incluye **filtros combinables** por rango de fechas, categoría (también inactivas propias), texto en la descripción y orden (fecha o monto), con resumen de filtros activos, limpieza y estados vacíos claros.
- **Estadísticas (`/stats`):** periodo «Este mes», «Mes pasado», «Últimos 30 días», «Este año» o personalizado (máximo 366 días, con validación en cliente), granularidad por día, semana o mes, tarjetas de totales y promedio diario, mejores día/semana/mes, comparación con el periodo anterior de igual duración, gráfico de serie temporal con Recharts y tabla accesible «Ver datos de la serie», desglose por categoría con porcentajes y aviso de ingresos en otra moneda.
- **Importaciones (`/imports`):** subida de archivos CSV (UTF-8 con o sin BOM y respaldo `cp1252`) o XLSX (solo la primera hoja) de hasta 2 MB, 5 000 filas y 50 columnas; detección automática de columnas por alias o mapeo manual con menús desplegables; vista previa paginada con fecha, monto, descripción, categoría, errores, avisos y duplicados; opción «Importar duplicadas» desactivada por defecto; confirmación transaccional e idempotente que crea los ingresos y actualiza Dashboard, Ingresos y Estadísticas; borradores con expiración de 24 h, descarte e historial. El archivo original no se almacena.
- **Cálculo en el servidor:** montos en céntimos enteros y métricas con aritmética entera y redondeo half-up para evitar errores de coma flotante; las estadísticas se resuelven con un número constante de consultas SQL.
- **Interfaz:** menú lateral colapsado con el favicon oficial de PagOs, foto de perfil en la barra lateral junto a «Salir» (con la inicial como respaldo), una única acción principal «Registrar ingreso» en Inicio e Ingresos —conservando el panel de «Categorías»—, saludo con emoji en el dashboard y menús desplegables personalizados y accesibles (patrón ARIA `combobox`/`listbox`, navegación por teclado y cierre con Escape o clic fuera) en Perfil e Ingresos en lugar de los selects nativos.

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
1. Entra en **Crear cuenta** (`/register`) y registra tu nombre, usuario y contraseña (8 a 128 caracteres, con mayúscula, minúscula y número). La checklist bajo la contraseña indica en tiempo real qué requisitos faltan, incluida la confirmación. El usuario admite de 3 a 30 caracteres: letras, números, punto, guion o guion bajo.
2. Inicia sesión en `/login` con tu usuario y contraseña. El registro no abre sesión automáticamente. Puedes mostrar u ocultar la contraseña con el botón del ojo.
3. En **Inicio** verás tu dashboard. Entra en **Ingresos** (`/payments`) y pulsa **Registrar ingreso** para añadir tu primer cobro; el dashboard se actualiza al volver a Inicio. Desde el botón **Categorías** puedes gestionar tus propias categorías y en la barra de filtros puedes acotar el listado por fechas, categoría, texto y orden.
4. Entra en **Estadísticas** (`/stats`) para revisar totales, mejores periodos, comparación con el periodo anterior, la serie temporal por día, semana o mes y el desglose por categoría.
5. Entra en **Importar** (`/imports`) para subir un CSV o XLSX, revisar o completar el mapeo de columnas, previsualizar las filas con sus errores, avisos y duplicados y confirmar los ingresos válidos. El historial conserva los borradores (que expiran a las 24 h) y las importaciones confirmadas o descartadas.
6. Ve a **Perfil** para personalizar tu nombre, oficio, moneda, zona horaria y foto.
7. Al terminar, pulsa **Salir**. Tu sesión se guarda en una cookie `HttpOnly` y tu contraseña con Argon2id; la foto se recorta a 512×512 y se guarda como WebP sin metadatos.

El **primer usuario registrado** de la instalación es el administrador (podrá configurar la IA a partir de la Etapa 6; nunca ve datos financieros de otros usuarios).

| Servicio | Dirección | Notas |
|---|---|---|
| Frontend (Vite) | <http://localhost:5173> | Proxy de `/api` hacia el backend |
| Backend (FastAPI) | <http://localhost:8000> | Documentación interactiva en <http://localhost:8000/docs> |
| Salud de la API | <http://localhost:8000/api/v1/health> | Respuesta esperada: `{"status":"ok","database":"ok","version":"0.5.0"}` |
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

La integración continua (`.github/workflows/ci.yml`) ejecuta todo lo anterior en cada push a `main` y en cada pull request, con un PostgreSQL 17 de servicio para el backend. Además, el job `e2e` levanta un stack limpio con Docker Compose, instala Chromium y ejecuta las pruebas Playwright.

### Pruebas E2E (Playwright)

Las pruebas E2E (`frontend/e2e/`) están en `frontend/` y usan `@playwright/test` (dependencia de desarrollo). Necesitan el stack completo levantado en `http://localhost:5173` y `http://localhost:8000`. Para no dejar usuarios de prueba en tu base local, usa un proyecto Compose desechable (detén antes tu stack habitual si ocupa los mismos puertos):

```bash
# Desde la raíz del repositorio
docker compose -p pagos-e2e up -d --build
cd frontend
npx playwright install chromium   # solo la primera vez
npm run test:e2e
# Al terminar, desde la raíz:
docker compose -p pagos-e2e down -v --remove-orphans
```

Los flujos E2E actuales (`frontend/e2e/etapa-3.spec.ts`, `frontend/e2e/etapa-4.spec.ts` y `frontend/e2e/etapa-5.spec.ts`) cubren registro → inicio de sesión → dashboard → registro de ingresos → filtros en Ingresos → página de Estadísticas con periodo personalizado, granularidad, gráfico, tabla de serie, desglose por categoría y estado vacío de un rango sin datos → importación de un CSV con mapeo manual, vista previa con duplicado, confirmación y comprobación del ingreso en Ingresos y Dashboard, e incluyen la selección de opciones en los menús desplegables personalizados (también por teclado).

## Estructura del repositorio

```
PagOs/
├─ .github/workflows/ci.yml   # CI: backend + frontend + e2e
├─ docs/                      # especificación, arquitectura, IA, roadmap y decisiones
├─ backend/
│  ├─ alembic/versions/       # migraciones 0001_accounts, 0002_username_usd, 0003_categories_payments y 0004_imports
│  ├─ app/
│  │  ├─ main.py              # fábrica de FastAPI, CORS y manejo de errores
│  │  ├─ api/                 # /health y router raíz de la API v1
│  │  ├─ core/                # config, db, errors, security (Argon2/JWT) y rate_limit
│  │  ├─ modules/
│  │  │  ├─ auth/             # registro, login, logout, me y cambio de contraseña
│  │  │  ├─ users/            # perfil y avatar
│  │  │  ├─ meta/             # monedas y oficios
│  │  │  ├─ categories/       # categorías del sistema y propias
│  │  │  ├─ payments/         # ingresos, filtros y agregados para dashboard y estadísticas
│  │  │  ├─ dashboard/        # resumen mensual (sin tabla ni repositorio propios)
│  │  │  ├─ stats/            # resumen estadístico (sin tabla ni repositorio propios)
│  │  │  ├─ imports/          # subida CSV/XLSX, parser, mapeo, vista previa y confirmación
│  │  │  └─ settings/         # app_settings
│  │  └─ models_registry.py   # registra todos los modelos para Alembic
│  ├─ tests/                  # pytest: auth, perfil, categorías, ingresos, dashboard, estadísticas, importaciones y aislamiento
│  ├─ Dockerfile
│  └─ pyproject.toml
├─ frontend/
│  ├─ e2e/                    # pruebas Playwright de las etapas 3, 4 y 5
│  ├─ playwright.config.ts
│  ├─ src/
│  │  ├─ App.tsx              # proveedores (Query, Router, Auth) y rutas
│  │  ├─ app/                 # router, guards, layout e iconos
│  │  ├─ features/
│  │  │  ├─ auth/             # login, registro, sesión y API
│  │  │  ├─ profile/          # perfil, avatar, cambio de contraseña
│  │  │  ├─ dashboard/        # dashboard del mes y su API
│  │  │  ├─ payments/         # formulario, lista paginada con filtros y API de ingresos
│  │  │  ├─ stats/            # página de estadísticas, gráfico y API
│  │  │  ├─ imports/          # subida, mapeo, vista previa, resultado e historial
│  │  │  ├─ categories/       # panel de categorías y API
│  │  │  └─ about/            # acerca de PagOs
│  │  ├─ shared/              # cliente HTTP, tipos, formatos (dinero/fechas), UI y versión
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

- **Frontend:** React 19 + TypeScript + Vite 8, Tailwind CSS 4, React Router, TanStack Query, React Hook Form + Zod y Recharts.
- **Backend:** Python 3.13 con FastAPI, SQLAlchemy 2.0, Alembic, Pydantic v2, gestionado con `uv`; Argon2id (`pwdlib`), PyJWT, Pillow y `openpyxl` (CSV con el módulo estándar `csv`).
- **Base de datos:** PostgreSQL 17.
- **Calidad:** ruff, mypy, pytest, oxlint, Vitest, Playwright, GitHub Actions.
- **Infra local:** Docker Compose (PostgreSQL + backend + frontend).

## Hoja de ruta

| Etapa | Versión | Objetivo | Estado |
|---|---|---|---|
| 0 | 0.0.1 | Planificación y decisiones (documentos) | ✅ |
| 1 | 0.1.0 | Esqueleto del monorepo, Docker Compose y CI | ✅ |
| 2 | 0.2.0 | Cuentas, sesión y perfil | ✅ |
| 3 | 0.3.0 | Pagos y dashboard | ✅ |
| 4 | 0.4.0 | Historial y estadísticas | ✅ |
| 5 | 0.5.0 | Importación CSV/XLSX con vista previa y confirmación | ✅ |
| 6 | 0.6.0 | PAGOs AI en modo lectura (chat + herramientas) | Pendiente |
| 7 | 1.0.0 | Acciones de IA con confirmación, pulido y release | Pendiente |

Detalle de todas las etapas en [docs/ROADMAP.md](docs/ROADMAP.md).

## Licencia

MIT — ver [LICENSE](LICENSE).
