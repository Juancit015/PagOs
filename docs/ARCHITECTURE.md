# Arquitectura técnica — PagOs v1

> Este documento describe cómo se construirá PagOs para evitar código espagueti: un **monolito modular** con módulos por dominio, capas claras y reglas de dependencia.

## 1. Stack

| Capa | Tecnología | Motivo |
|---|---|---|
| Frontend | React + TypeScript + Vite | Ecosistema maduro, tipado, arranque rápido |
| Ruteo / datos / UI | React Router, TanStack Query, Tailwind CSS, Recharts, React Hook Form + Zod | Servidor como fuente de verdad, estilos y gráficos simples |
| Backend | Python 3.12+, FastAPI, Pydantic v2 | API tipada, documentación OpenAPI automática |
| Persistencia | PostgreSQL 17, SQLAlchemy 2.0, Alembic, psycopg 3 | Relacional, transaccional, migraciones versionadas |
| Archivos | `openpyxl` + módulo estándar `csv` | Parseo determinista de CSV/XLSX sin dependencias pesadas (D-041) |
| IA | SDK oficiales por proveedor + capa de adaptadores propia | Proveedor intercambiable |
| Seguridad | Argon2id (`pwdlib`/`argon2-cffi`), PyJWT, `cryptography` (Fernet) | Estándares actuales |
| Pruebas | pytest + httpx, Vitest + Testing Library, Playwright | Unitarias, integración y E2E |
| Calidad | ruff, mypy, oxlint, Vitest, GitHub Actions | CI obligatoria |
| Entorno | Docker Compose | Instalación local reproducible |

Gestores: `uv` 0.14 para Python y `npm` para Node. Versiones fijadas en la Etapa 1 (D-024): Python 3.13, Node 24 LTS, React 19, Vite 8, Tailwind CSS 4, PostgreSQL 17.

## 2. Estructura del repositorio (objetivo)

```
PagOs/
├─ docs/
├─ backend/
│  ├─ pyproject.toml
│  ├─ alembic.ini
│  ├─ alembic/versions/
│  ├─ app/
│  │  ├─ main.py
│  │  ├─ core/            # config, db, seguridad, dependencias, errores, cifrado
│  │  ├─ modules/
│  │  │  ├─ auth/         # router, schemas, service, repository, models
│  │  │  ├─ users/        # perfil, avatar, cuenta
│  │  │  ├─ meta/         # monedas, oficios
│  │  │  ├─ categories/
│  │  │  ├─ payments/
│  │  │  ├─ dashboard/
│  │  │  ├─ stats/
│  │  │  ├─ imports/      # parser csv/xlsx, validación, servicio
│  │  │  ├─ ai/           # chat, agente, herramientas, adaptadores proveedor
│  │  │  └─ settings/     # configuración de proveedores IA (admin)
│  │  └─ tests/           # conftest y tests por módulo
│  └─ uploads/            # (ignorado por git) avatares
├─ frontend/
│  ├─ package.json
│  ├─ vite.config.ts
│  └─ src/
│     ├─ app/             # router, providers, layout
│     ├─ shared/          # api client, componentes UI, utilidades, formatos
│     └─ features/
│        ├─ auth/  profile/  payments/  dashboard/  stats/
│        ├─ imports/  ai/  settings/  about/
├─ scripts/
├─ docker-compose.yml
├─ .env.example
└─ README.md / LICENSE
```

### Reglas del backend

Cada módulo de `app/modules/<modulo>/` contiene:

- `router.py`: endpoints finos. Valida entrada, obtiene el usuario autenticado, delega al servicio y traduce el resultado. **Sin lógica de negocio.**
- `service.py`: reglas de negocio y transacciones. Único lugar que decide.
- `repository.py`: consultas SQL/SQLAlchemy. No conoce HTTP.
- `models.py`: tablas SQLAlchemy del módulo.
- `schemas.py`: modelos Pydantic de entrada/salida.

Dirección de dependencias: `router → service → repository`. Los módulos **no** importan el `repository` de otro módulo; si necesitan datos ajenos, llaman a su `service`. `core/` no importa módulos. Las herramientas de IA viven en `modules/ai/tools/` y llaman a servicios de dominio (`payments`, `stats`, etc.) con el `user_id` de la sesión.

El módulo `stats` es de solo lectura y no tiene `models.py` ni `repository.py`: `stats.service` orquesta el perfil y las funciones agregadas que expone `payments.service` (`daily_totals`, `categories_breakdown`, `month_totals`, `count_other_currency_payments`), de modo que las consultas sobre `payments` y `categories` siguen viviendo en `payments/repository.py`. El resumen se calcula con una cantidad constante de consultas (sin N+1 por bucket ni por categoría). La aritmética de redondeo half-up compartida vive en `app/core/money.py`.

## 3. Frontend

- `features/<nombre>/` agrupa `api.ts`, `components/`, `hooks/`, `pages/`.
- `shared/` tiene el cliente HTTP (fetch con cookies, manejo de errores), componentes UI reutilizables, formateadores de moneda/fecha y utilidades de permisos.
- Los controles de selección única usan `SelectMenu` en `shared/ui/`: componente propio y accesible (ARIA `combobox`/`listbox`/`option`, navegación por teclado y cierre al pulsar fuera) que sustituye a los `<select>` nativos y mantiene la apariencia esmeralda/slate sin dependencias de UI externas (D-039).
- Estado del servidor con TanStack Query; estado global mínimo (sesión en un contexto de autenticación). Sin Redux.
- Rutas: `/login`, `/register` (públicas); `/` dashboard, `/payments`, `/stats`, `/imports`, `/ai`, `/profile`, `/settings`, `/about` (protegidas).
- La UI nunca confía en permisos del cliente: solo oculta opciones según el rol que devuelve la API.

## 4. API REST

Prefijo `/api/v1`. JSON en UTF-8. Fechas `YYYY-MM-DD`. Paginación `limit` (máx. 100, defecto 20) y `offset`, con `{ "items": [...], "total": n }`. Errores: `{ "code": "...", "message": "..." }`. OpenAPI disponible en `/docs` en desarrollo.

| Módulo | Endpoints principales |
|---|---|
| Salud | `GET /health` |
| Auth | `POST /auth/register`, `POST /auth/login`, `POST /auth/logout`, `GET /auth/me`, `POST /auth/change-password`, `DELETE /auth/account` |
| Perfil | `GET /profile`, `PATCH /profile`, `PUT /profile/avatar`, `DELETE /profile/avatar`, `GET /profile/avatar` (imagen) |
| Meta | `GET /meta/currencies`, `GET /meta/occupations` |
| Categorías | `GET /categories`, `POST /categories`, `PATCH /categories/{id}`, `DELETE /categories/{id}` |
| Pagos | `GET /payments?from&to&category_id&q&sort&limit&offset`, `POST /payments`, `GET /payments/{id}`, `PATCH /payments/{id}`, `DELETE /payments/{id}` |
| Dashboard | `GET /dashboard/summary?month=YYYY-MM` |
| Estadísticas | `GET /stats/overview?from&to&granularity=day\|week\|month` |
| Importaciones | `POST /imports` (multipart), `GET /imports`, `GET /imports/{id}`, `GET /imports/{id}/rows`, `PUT /imports/{id}/mapping`, `POST /imports/{id}/confirm`, `DELETE /imports/{id}` |
| IA (usuario) | `GET/POST /ai/conversations`, `GET/DELETE /ai/conversations/{id}`, `POST /ai/conversations/{id}/messages`, `POST /ai/actions/{id}/confirm`, `POST /ai/actions/{id}/cancel` |
| IA (admin) | `GET /ai/config`, `PUT /ai/config/{provider}`, `DELETE /ai/config/{provider}`, `POST /ai/config/{provider}/test`, `PUT /ai/config/active` |

Reglas de estado: crear = 201; eliminar = 204; conflicto (p. ej. confirmar importación dos veces) = 409; sin sesión = 401; sin permiso = 403; recurso de otro usuario = 404 (no revelar que existe).

En `GET /payments`, los filtros opcionales `from`/`to` (`paid_on` inclusive, límites abiertos), `category_id` y `q` (texto en `description`) se combinan con Y y afectan a `items` y `total`; `sort` admite `date_desc` (defecto), `date_asc`, `amount_desc` y `amount_asc`. `other_currency_count` sigue siendo el total histórico en otras monedas, sin filtrar.

En `GET /stats/overview`, sin `from`/`to` se usa el mes calendario actual en la zona horaria del perfil; el rango máximo es de 366 días inclusive y `granularity` admite `day` (defecto), `week` (semanas ISO de lunes a domingo recortadas al rango) y `month` (meses calendario recortados). Los montos son enteros de céntimos y los porcentajes enteros en centésimas de punto porcentual (`10000 = 100 %`), calculados con aritmética entera y redondeo half-up.

En `/imports`, `POST /imports` acepta un único multipart `file` `.csv`/`.xlsx` de hasta 2 MB, 5 000 filas de datos y 50 columnas; responde `201` con el borrador (`columns`, `mapping` detectado por alias, `pending_mapping`, `summary`, `expires_at` a 24 h) o `413 file_too_large`, `415 unsupported_file_type` y `422 invalid_import_file`. El original no se almacena: solo nombre, hash SHA-256, metadatos, encabezados, mapeo y filas crudas `raw` indexadas por columna. `PUT /imports/{id}/mapping` exige fecha y monto y recalcula todas las filas desde `raw`; `POST /imports/{id}/confirm` revalida perfil/categorías, bloquea la importación con `SELECT ... FOR UPDATE`, crea pagos `source=import` con `import_id` en una única transacción y devuelve `409 import_already_confirmed` en reintentos; `DELETE /imports/{id}` descarta borradores (`204`), es idempotente en descartadas y responde `409 import_not_draft` en confirmadas. Un borrador vencido se marca `discarded` de forma perezosa y las operaciones de edición/confirmación responden `409 import_expired`; recurso ajeno o inexistente = `404 import_not_found`. Los duplicados se detectan por fecha, monto y descripción normalizada contra pagos del usuario y filas previas del archivo; se omiten por defecto y solo se importan con `skip_duplicates=false`.

## 5. Modelo de datos

```mermaid
erDiagram
    users ||--|| profiles : tiene
    users ||--o{ categories : crea
    users ||--o{ payments : registra
    users ||--o{ imports : sube
    users ||--o{ ai_conversations : conversa
    currencies ||--o{ profiles : usa
    currencies ||--o{ payments : moneda
    categories ||--o{ payments : clasifica
    imports ||--o{ payments : origina
    imports ||--o{ import_rows : contiene
    ai_conversations ||--o{ ai_messages : contiene
    ai_conversations ||--o{ ai_actions : propone
    ai_actions ||--o| payments : confirma
```

### Tablas

**users**
`id UUID PK`, `username CITEXT UNIQUE NOT NULL` (3–30 caracteres, normalizado a minúsculas), `password_hash TEXT NOT NULL`, `is_admin BOOL NOT NULL DEFAULT false`, `is_active BOOL NOT NULL DEFAULT true`, `created_at`, `updated_at TIMESTAMPTZ`.

**profiles**
`user_id UUID PK FK→users ON DELETE CASCADE`, `display_name VARCHAR(60) NOT NULL`, `bio VARCHAR(300)`, `avatar_path TEXT NULL`, `occupation VARCHAR(40) NOT NULL`, `occupation_custom VARCHAR(60) NULL`, `currency_code CHAR(3) NOT NULL DEFAULT 'USD' FK→currencies`, `timezone VARCHAR(64) NOT NULL DEFAULT 'America/Lima'`, `locale VARCHAR(10) NOT NULL DEFAULT 'es'`, `created_at`, `updated_at`.

**currencies** (seed: PEN, USD, EUR)
`code CHAR(3) PK`, `name VARCHAR(60)`, `symbol VARCHAR(8)`, `decimal_places SMALLINT NOT NULL DEFAULT 2`.

**categories**
`id UUID PK`, `user_id UUID NULL FK→users ON DELETE CASCADE` (NULL = categoría del sistema), `name VARCHAR(40) NOT NULL`, `is_active BOOL NOT NULL DEFAULT true`, `created_at`, `updated_at`.
Índice único funcional por `(COALESCE(user_id, '00000000-0000-0000-0000-000000000000'), lower(name))` para evitar duplicados.

**payments**
`id UUID PK`, `user_id UUID NOT NULL FK→users ON DELETE CASCADE`, `amount_cents BIGINT NOT NULL CHECK (amount_cents > 0 AND amount_cents <= 99999999999)`, `currency_code CHAR(3) NOT NULL FK→currencies`, `paid_on DATE NOT NULL`, `description VARCHAR(200) NULL`, `category_id UUID NULL FK→categories ON DELETE SET NULL`, `source VARCHAR(10) NOT NULL CHECK (source IN ('manual','import'))`, `import_id UUID NULL FK→imports ON DELETE SET NULL`, `created_at`, `updated_at`.
Índices: `(user_id, paid_on DESC)`, `(user_id, currency_code, paid_on)`, `(user_id, category_id)`, `(import_id)`.

**imports**
`id UUID PK`, `user_id UUID NOT NULL FK→users ON DELETE CASCADE`, `original_filename VARCHAR(255) NOT NULL`, `file_hash CHAR(64) NOT NULL` (SHA-256), `status VARCHAR(12) NOT NULL CHECK (status IN ('draft','confirmed','discarded'))`, `mapping JSONB NULL`, `columns JSONB NOT NULL` (encabezados por índice), `skip_duplicates BOOL NOT NULL DEFAULT true`, `currency_code CHAR(3) NOT NULL FK→currencies`, `row_count INT NOT NULL DEFAULT 0`, `imported_count INT NOT NULL DEFAULT 0`, `skipped_count INT NOT NULL DEFAULT 0`, `error_count INT NOT NULL DEFAULT 0`, `created_at`, `expires_at TIMESTAMPTZ NOT NULL`, `confirmed_at TIMESTAMPTZ NULL`.
Índice: `(user_id, created_at DESC)`.

**import_rows**
`id BIGSERIAL PK`, `import_id UUID NOT NULL FK→imports ON DELETE CASCADE`, `row_number INT NOT NULL`, `raw JSONB NOT NULL`, `parsed_date DATE NULL`, `parsed_amount_cents BIGINT NULL`, `parsed_description VARCHAR(200) NULL`, `parsed_category_name VARCHAR(80) NULL`, `category_id UUID NULL FK→categories ON DELETE SET NULL`, `status VARCHAR(12) NOT NULL CHECK (status IN ('valid','error','duplicate','imported','skipped'))`, `error_message VARCHAR(300) NULL`, `duplicate_of_payment_id UUID NULL FK→payments ON DELETE SET NULL`, `payment_id UUID NULL FK→payments ON DELETE SET NULL`.
Restricción única `(import_id, row_number)` e índice `(import_id)`.

**ai_conversations**
`id UUID PK`, `user_id UUID NOT NULL FK→users ON DELETE CASCADE`, `title VARCHAR(80) NOT NULL`, `created_at`, `updated_at`. Índice `(user_id, updated_at DESC)`.

**ai_messages**
`id BIGSERIAL PK`, `conversation_id UUID NOT NULL FK→ai_conversations ON DELETE CASCADE`, `role VARCHAR(10) NOT NULL CHECK (role IN ('user','assistant','tool'))`, `content TEXT NOT NULL DEFAULT ''`, `tool_name VARCHAR(60) NULL`, `tool_call_id VARCHAR(120) NULL`, `tool_payload JSONB NULL`, `created_at`. Índice `(conversation_id, id)`.

**ai_actions**
`id UUID PK`, `user_id UUID NOT NULL FK→users ON DELETE CASCADE`, `conversation_id UUID NOT NULL FK→ai_conversations ON DELETE CASCADE`, `tool_name VARCHAR(60) NOT NULL`, `payload JSONB NOT NULL`, `status VARCHAR(10) NOT NULL CHECK (status IN ('pending','confirmed','cancelled','expired'))`, `result_payment_id UUID NULL FK→payments ON DELETE SET NULL`, `created_at`, `expires_at TIMESTAMPTZ NOT NULL`, `resolved_at TIMESTAMPTZ NULL`. Índice `(user_id, status)`.

**ai_provider_configs**
`provider VARCHAR(30) PK CHECK (provider IN ('openai','anthropic','gemini','openai_compatible'))`, `api_key_encrypted TEXT NULL`, `base_url VARCHAR(255) NULL`, `model VARCHAR(120) NOT NULL`, `updated_at`.

**app_settings**
`key VARCHAR(60) PK`, `value JSONB NOT NULL`, `updated_at`. Claves iniciales: `ai.active_provider` (`null` o nombre de proveedor).

### Decisiones del modelo

- UUID como PK en entidades de negocio (evita enumeración); `BIGSERIAL` solo en tablas hijas de mensajes/filas.
- Sin *soft delete* en v1: los pagos se borran definitivamente. Las importaciones guardan el snapshot de filas.
- La pertenencia de una categoría se valida en el servicio (categoría del sistema o del mismo usuario).
- `payments.import_id` referencia `imports.id` con `ON DELETE SET NULL` e índice `(import_id)` desde la migración `0004_imports`; borrar un pago o una importación conserva el snapshot de filas y los pagos restantes (D-042).
- Las consultas de agregación siempre filtran por `user_id` y `currency_code` y usan `paid_on`.

## 6. Seguridad

- **Contraseñas:** Argon2id; nunca se registran en logs ni se devuelven.
- **Sesión:** JWT firmado (HS256) con `sub` (id de usuario), emitido como cookie `HttpOnly` llamada `pagos_session`, `SameSite=Lax`, `Path=/`, `Secure` configurable (activar al servir por HTTPS), expiración 7 días. Logout borra la cookie. En desarrollo el frontend usa proxy de Vite hacia el backend para que la cookie sea del mismo origen. Implementado en la Etapa 2.
- **CSRF:** con `SameSite=Lax` y API JSON (sin formularios cross-site) el riesgo es bajo; las peticiones de escritura exigirán `Content-Type: application/json` (salvo el upload multipart controlado). Si en el futuro se separa el dominio, añadir token CSRF.
- **Autorización:** dependencia `get_current_user` en todos los endpoints protegidos; `require_admin` para configuración de IA. Todo recurso se busca con `user_id` incluido; si no aparece, 404.
- **Rate limit:** en `POST /auth/login` y `POST /auth/register` (por IP y usuario), cambio de contraseña y límite de mensajes de IA por usuario (p. ej. 30/hora) para controlar costos. En la Etapa 2 es una ventana deslizante en memoria por proceso (5 intentos cada 5 minutos; D-026).
- **Uploads:** tamaño máximo y tipo validado por contenido (no solo extensión). CSV: texto UTF-8/cp1252. XLSX: validar que sea ZIP/Office válido y leer solo primera hoja con `openpyxl(read_only=True)`. Avatar: verificar imagen real y re-codificar con Pillow. Nombres aleatorios; nunca usar el nombre original como ruta.
- **IA:** la clave del proveedor se cifra con Fernet usando `PAGOS_ENCRYPTION_KEY` (variable de entorno, fuera de git). La clave nunca se registra en logs ni se devuelve; la API solo expone `has_key` y `api_key_hint` (últimos 4). El contenido de archivos y mensajes del usuario se trata como datos no confiables (ver `AI.md`).
- **Secretos:** `.env` ignorado; `.env.example` documenta todas las variables sin valores reales.
- **Errores:** los 500 no exponen trazas al cliente; se registran en el servidor con un id de correlación.

Variables de entorno previstas (`.env.example` en Etapa 1): `POSTGRES_*`, `DATABASE_URL`, `JWT_SECRET`, `ACCESS_TOKEN_EXPIRE_MINUTES=10080`, `PAGOS_ENCRYPTION_KEY`, `UPLOAD_DIR`, `FRONTEND_ORIGIN`, `AI_REQUEST_TIMEOUT_SECONDS=60`, `VITE_API_URL` (opcional, por defecto `/api/v1`).

## 7. Configuración de IA (resumen)

- Una configuración por proveedor en `ai_provider_configs`; un proveedor activo en `app_settings`.
- Proveedores: `openai`, `anthropic`, `gemini`, `openai_compatible` (requiere `base_url`; clave opcional para servidores locales como Ollama).
- La capa de adaptadores expone una interfaz común `chat(messages, tools) → respuesta` y declara capacidades (`tool_calling`, `json_schema`, `vision`). Para v1 se exige `tool_calling`; `vision` no se usa todavía.
- Detalle completo en [AI.md](AI.md).

## 8. Estrategia de pruebas

| Nivel | Herramienta | Qué cubre |
|---|---|---|
| Servicios backend | pytest | Métricas y reglas de negocio con casos límite; herramientas de IA con datos de prueba |
| API backend | pytest + httpx | Contratos, códigos de estado, permisos y aislamiento entre usuarios |
| Importación | pytest + archivos fixture | CSV/XLSX válidos, encabezados alternativos, fechas y montos ambiguos, errores, duplicados, confirmación idempotente |
| Agente IA | pytest con proveedor falso | Bucle de herramientas, propuestas sin escritura, confirmación/cancelación, expiración, errores del proveedor |
| Frontend | Vitest + Testing Library | Formularios críticos, estados, componentes de confirmación |
| E2E | Playwright (`frontend/e2e/`) | Registro → ingreso → dashboard (implementado en la Etapa 3); importación → vista previa → confirmar; chat → propuesta → confirmar |
| CI | GitHub Actions | Backend (lint + tipos + tests), frontend (lint + tipos + tests + build) y E2E con Docker Compose limpio en cada push y pull request |

Los tests de integración usan una base PostgreSQL de prueba (contenedor de servicio en CI) para no falsear comportamiento con SQLite.

## 9. Entorno local

`docker compose up --build` levanta:

- `db`: PostgreSQL 17 con volumen persistente.
- `backend`: FastAPI en `http://localhost:8000` (recarga en desarrollo), migraciones Alembic aplicadas al iniciar, volumen para uploads.
- `frontend`: Vite en `http://localhost:5173` con proxy `/api` hacia el backend.

La Etapa 1 debe dejar también comandos documentados para ejecutar backend y frontend fuera de Docker (útil para depurar) y un script `scripts/backup.sh` (Etapa 7) que respalde base de datos y uploads.

## 10. Estrategia de ramas y commits

- `main` siempre verde y desplegable.
- Ramas cortas por etapa o funcionalidad: `stage/1-skeleton`, `feat/2-auth`, etc.
- Commits siguiendo Conventional Commits (`feat:`, `fix:`, `docs:`, `test:`, `chore:`).
- Cada etapa termina con Pull Request (aunque seas el único autor) que resume cambios y pruebas, y checklist de su criterio de "terminado".
