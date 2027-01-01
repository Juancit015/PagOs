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

## [0.5.0] - 2026-12-31 — Etapa 5: Importación CSV/XLSX

### Añadido

- **Backend — módulo `imports`:** carga de archivos `.csv` (UTF-8 con o sin BOM y respaldo `cp1252`) y `.xlsx` (solo primera hoja) con límites de 2 MB, 5 000 filas de datos y 50 columnas; parser con `openpyxl` y el módulo estándar `csv` (sin `pandas`, D-041), validación ZIP/tamaño descomprimido antes de abrir XLSX, detección automática de columnas por alias (fecha, monto, descripción y categoría) y errores de dominio `413 file_too_large`, `415 unsupported_file_type` y `422 invalid_import_file` (D-042).
- **Migración `0004_imports`:** tablas `imports` (incluida `columns JSONB`) e `import_rows` (`raw JSONB` indexado por columna, interpretación, estado, mensajes y referencias), FK `payments.import_id -> imports.id ON DELETE SET NULL` e índice por `import_id`; `downgrade` reversible.
- **Normalización y vista previa:** fechas aceptadas con ambigüedad `dd/mm/aaaa`, no futuras en la zona horaria del perfil; montos a céntimos con aritmética entera/`Decimal` (prefijos `S/`, `$`, `€`, separadores de miles y decimales, positivos y hasta 2 decimales); descripción recortada hasta 200 caracteres con error si excede; categorías por nombre normalizado y alias del primer segmento antes de `/` (por ejemplo `Jornal` → `Jornal / trabajo diario`), con aviso y «Sin categoría» si no coincide; duplicados por fecha + monto + descripción normalizada contra pagos existentes y filas previas del archivo.
- **Confirmación y ciclo de vida:** `POST /imports/{id}/confirm` con bloqueo `SELECT ... FOR UPDATE`, revalidación de perfil y categorías vigentes, creación de pagos `source=import` con `import_id` en una única transacción e idempotencia (`409` al segundo intento); borradores con expiración de 24 h, descarte perezoso, `DELETE /imports/{id}` (idempotente en descartadas, `409` en confirmadas), historial paginado y aislamiento por `user_id`. Endpoints `POST/GET /imports`, `GET /imports/{id}`, `GET /imports/{id}/rows`, `PUT /imports/{id}/mapping`, `POST /imports/{id}/confirm` y `DELETE /imports/{id}`. El archivo original nunca se almacena: solo metadatos, hash SHA-256, encabezados, mapeo y filas crudas `raw`.
- **Frontend — `/imports`:** ruta protegida y entrada «Importar» con icono en el menú lateral; subida accesible con validación previa de extensión y tamaño (2 MB); asistente con `MappingStep` (cuatro `SelectMenu`, opción «Sin columna» y validación de fecha/monto), `PreviewStep` (resumen de contadores, control accesible «Importar duplicadas», tabla responsive paginada con interpretación, estados y mensajes de error/aviso) y `ImportResult` con enlace a Ingresos; historial paginado con descarte de borradores; manejo de `409` recargando el detalle; invalidación de `['imports']`, `['payments']`, `['dashboard']`, `['stats']` y `['categories']` al confirmar; `apiPostForm` en el cliente HTTP.
- **Pruebas:** backend ampliado a 150 pruebas (`test_import_parser.py`, `test_imports.py` y fixtures CSV/XLSX); frontend ampliado a 98 pruebas (`ImportsPage.test.tsx`); nuevo E2E `frontend/e2e/etapa-5.spec.ts` con registro, subida CSV, mapeo manual, vista previa, confirmación y comprobación en Ingresos y Dashboard.

### Cambiado

- Dependencia `openpyxl>=3.1.5` añadida al backend; sin `pandas`.
- Versión `0.5.0` en backend, frontend, health y documentación.
- Decisiones D-041 (parser `openpyxl` + `csv` estándar, sin `pandas`) y D-042 (contrato de importaciones) registradas en `docs/DECISIONS.md`; `docs/ARCHITECTURE.md`, `docs/SPEC.md`, `docs/ROADMAP.md` y `README.md` actualizados.

## [0.4.2] - 2026-12-30 — Requisitos de contraseña y checklist en tiempo real

### Añadido

- **Política de contraseñas nuevas:** registro y cambio de contraseña exigen entre 8 y 128 caracteres, al menos una letra mayúscula, una letra minúscula y un número, sin símbolo obligatorio. La validación se aplica en frontend y backend con mensajes específicos; el login conserva su comportamiento para permitir el acceso de cuentas existentes.
- **Checklist de requisitos en tiempo real:** componente reutilizable `PasswordRequirements` y política compartida en `frontend/src/features/auth/passwordPolicy.ts`; se muestra bajo la contraseña nueva en `/register` y en Perfil → Cambiar contraseña, con seis requisitos en orden (mínimo 8, máximo 128, mayúscula, minúscula, número y confirmación como último punto), check visual y estado accesible que no depende solo del color.
- **Pruebas:** frontend ampliado a 91 pruebas (política, componente, checklist y bloqueo en Registro y Perfil); backend ampliado a 90 pruebas (cada requisito en registro y cambio de contraseña, y login de cuentas con contraseñas anteriores); comprobación E2E de la checklist en el registro.

### Cambiado

- Versión `0.4.2` en backend, frontend, health y documentación. Sin cambios de esquema, migraciones, dependencias ni endpoints nuevos; `docs/SPEC.md` actualizado con la política y la checklist.
- Decisión D-040 registrada en `docs/DECISIONS.md`; `README.md` y `docs/ROADMAP.md` actualizados.

## [0.4.1] - 2026-12-29 — Menús desplegables personalizados y accesibles

### Añadido

- **Componente `SelectMenu`:** control reutilizable de selección única en `frontend/src/shared/ui/SelectMenu.tsx` con panel propio (tarjeta esmeralda/slate, estados hover/focus/seleccionado y check en la opción activa), sin dependencias nuevas ni popup nativo del sistema operativo. Implementa el patrón ARIA `combobox`/`listbox`/`option`, etiqueta asociada por `id`, estados deshabilitado e inválido, navegación por teclado (flechas, Inicio/Fin, Enter/Espacio, Escape y Tab), cierre al pulsar fuera, desplazamiento de la opción activa y omisión de opciones deshabilitadas (D-039).
- **Cobertura global de `<select>`:** se sustituyen los siete selects nativos de la aplicación —«Oficio», «Moneda», «Zona horaria» e «Idioma» en Perfil; «Categoría» en el formulario de Ingresos; y «Categoría» y «Orden» en los filtros de Ingresos— conservando opciones, orden, validaciones, payloads y contrato de la API.
- **Pruebas:** 10 pruebas unitarias nuevas de `SelectMenu`; pruebas de Perfil e Ingresos actualizadas para interactuar con el combobox; E2E de las etapas 3 y 4 actualizados con una comprobación de selección por teclado (frontend 78 pruebas; backend 79 sin cambios).

### Cambiado

- Versión `0.4.1` en backend, frontend, health y documentación. Sin cambios de API, esquema, migraciones ni dependencias nuevas.
- Decisión D-039 registrada en `docs/DECISIONS.md`; `README.md`, `docs/ROADMAP.md` y `docs/ARCHITECTURE.md` actualizados.

## [0.4.0] - 2026-12-28 — Etapa 4: Historial con filtros y estadísticas

### Añadido

- **Filtros de ingresos (backend):** `GET /api/v1/payments` acepta `from`, `to`, `category_id` (incluye categorías propias inactivas), `q` (búsqueda parcial sin distinguir mayúsculas en la descripción, con `%`, `_` y `\` tratados como literales, máximo 200 caracteres) y `sort` (`date_desc` por defecto, `date_asc`, `amount_desc`, `amount_asc`), con errores `invalid_date_range`, `invalid_query`, `invalid_sort` y `validation_error` para un `category_id` mal formado. `total` cuenta solo los resultados filtrados y `other_currency_count` sigue siendo el total histórico sin filtrar (D-037).
- **Estadísticas (backend):** nuevo módulo de solo lectura `stats` con `GET /api/v1/stats/overview` (`from`/`to` opcionales con máximo 366 días; sin parámetros usa el mes actual en la zona horaria del perfil; `granularity` `day`, `week` o `month`). Devuelve totales, días transcurridos, promedio diario, mejores día/semana ISO/mes con empates al más reciente, serie contigua con ceros, desglose por categoría (incluida «Sin categoría») con porcentajes enteros en centésimas redondeados half-up y comparación con el periodo anterior de igual duración. Cálculo con aritmética entera y un máximo constante de consultas sin N+1; `round_half_up_div` se extrae a `app/core/money.py`. Sin migración (D-037).
- **Frontend — filtros en Ingresos (`/payments`):** barra con Desde, Hasta, Categoría (incluidas las inactivas propias), Buscar en descripción y Orden; estado borrador/aplicado, validación de rango en cliente, reinicio de paginación, resumen accesible «Filtros activos», «Limpiar filtros» y estado vacío diferenciado «No hay ingresos con estos filtros.» (D-038).
- **Frontend — Estadísticas (`/stats`):** ruta protegida y entrada «Estadísticas» en el menú lateral; presets «Este mes», «Mes pasado», «Últimos 30 días», «Este año» y «Personalizado» con validación de fechas vacías, invertidas o de más de 366 días en cliente; granularidad Día/Semana/Mes; tarjetas de totales y promedio, mejores día/semana/mes, comparación con el periodo anterior, gráfico Recharts de la serie temporal con `<details>` «Ver datos de la serie» y tabla accesible, desglose por categoría con porcentajes y aviso de ingresos en otra moneda. Estados de carga, error con «Reintentar» y vacío claros (D-038).
- **Actualización de datos:** crear, editar o eliminar ingresos y mutar categorías invalida también las consultas `['stats']`; la clave de consulta de estadísticas incluye moneda y zona horaria.
- **Pruebas:** backend ampliado a 79 pruebas (filtros, agregados, límites de periodo, semanas/meses recortados, empates, cambio de moneda y zona horaria, aislamiento, conteo constante de SQL); frontend ampliado a 68 pruebas (formatos de fechas/porcentajes, filtros de ingresos, página de estadísticas con Recharts sustituido en jsdom, ruta protegida, navegación e invalidación); nuevo E2E `frontend/e2e/etapa-4.spec.ts` ejecutado en CI junto con `etapa-3.spec.ts`.

### Cambiado

- `recharts` añadido como dependencia de ejecución del frontend para el gráfico de la serie temporal (con tabla accesible equivalente).
- Decisiones D-037 y D-038 registradas en `docs/DECISIONS.md`; `README.md`, `docs/ROADMAP.md` y `docs/ARCHITECTURE.md` actualizados.
- Versión `0.4.0` en backend, frontend, health y documentación. Sin cambios de esquema ni migraciones.

## [0.3.1] - 2026-12-27 — Ajustes de interfaz: marca, foto de perfil y acciones claras

### Cambiado

- **Menú lateral colapsado:** muestra el favicon oficial de PagOs (`/favicon-32x32.png`) en lugar de la letra «P»; el control «Abrir menú lateral» y el logotipo completo al expandir se conservan (D-036).
- **Foto de perfil en la barra lateral:** el bloque de usuario junto a «Salir» muestra la foto de perfil cuando `has_avatar` es verdadero, usando la URL autenticada versionada por `updated_at`; si no hay foto o falla la carga, muestra la inicial como respaldo. Se actualiza al subir o quitar la foto desde Perfil sin recargar la página (D-036).
- **Una acción principal por pantalla:** Inicio conserva un único enlace «Registrar ingreso» en el encabezado y su estado vacío de actividad reciente deja de repetirlo; Ingresos conserva un único botón «Registrar ingreso» en el encabezado y su estado vacío deja de repetirlo, manteniendo el botón «Categorías» y su panel desplegable (D-036).
- **Saludo del dashboard:** muestra `Hola, {nombre} 👋`.
- Versión `0.3.1` en backend, frontend, health y documentación; pruebas de UI, backend de salud y E2E actualizadas. Sin cambios de API, esquema ni migraciones.

## [0.3.0] - 2026-12-26 — Etapa 3: Ingresos, categorías y dashboard

### Añadido

- **Categorías:** módulo `categories` con seis categorías del sistema (seed con UUID fijos) y categorías propias por usuario. Listado con `include_inactive` y `payment_count`, creación, renombrado y eliminación; las categorías con ingresos se desactivan en lugar de borrarse y las del sistema no se pueden modificar (D-032).
- **Ingresos:** módulo `payments` con monto en céntimos enteros (`amount_cents` de 1 a 99 999 999 999), fecha local no futura según la zona horaria del perfil, descripción opcional de hasta 200 caracteres, categoría opcional, moneda tomada del perfil al crear y origen `manual`/`import`; listado paginado por la moneda actual con `total` y `other_currency_count`, edición parcial y borrado definitivo (D-033). `import_id` queda sin FK hasta la Etapa 5.
- **Migración `0003_categories_payments`:** crea `categories` y `payments`, sus índices y el seed de categorías del sistema; reversible con `downgrade`.
- **Dashboard:** `GET /api/v1/dashboard/summary?month=YYYY-MM` calcula en el servidor con aritmética entera y redondeo half-up los ingresos del mes, la cantidad de ingresos, el promedio diario, la proyección mensual (solo como estimación en el mes en curso; `null` fuera de él), la actividad reciente (hasta 5 ingresos) y el aviso de ingresos en otra moneda (D-034).
- **Frontend — dashboard (`/`):** saludo personalizado, mes, tarjetas de resumen, proyección con insignia «Estimación» y nota aclaratoria, actividad reciente, estado vacío con llamada a la acción, aviso de otra moneda, estados de carga y error con reintento y botón «Registrar ingreso».
- **Frontend — ingresos (`/payments`):** formulario rápido con React Hook Form + Zod (monto, fecha por defecto en la zona del perfil, descripción y categoría), lista responsiva paginada de 20 en 20, edición en línea, eliminación con confirmación, aviso de otra moneda y apertura automática del formulario con `?nuevo=1`. Las mutaciones invalidan `['payments']`, `['dashboard']` y `['categories']` para actualizar el dashboard sin recargar.
- **Frontend — categorías:** panel desplegable dentro de `/payments` para crear, renombrar, eliminar o desactivar categorías propias, con `payment_count` y las categorías del sistema en solo lectura (D-035).
- **Formato y pruebas:** utilidades `shared/format.ts` para dinero en céntimos y fechas locales, pruebas nuevas de dashboard, ingresos, categorías y formatos (frontend 43 pruebas; backend 61 pruebas).
- **E2E y CI:** `@playwright/test` como dependencia de desarrollo, `playwright.config.ts`, flujo `frontend/e2e/etapa-3.spec.ts` (registro → login → dashboard vacío → registrar ingreso → dashboard actualizado) y job `e2e` en GitHub Actions con Docker Compose limpio. El comando local queda documentado en el README.

### Cambiado

- **Navegación:** el menú lateral muestra Inicio, Ingresos, Perfil y Acerca de; «Inicio» apunta al dashboard real y se retiran la página de bienvenida y el hook de estado de salud del frontend.
- **UI:** la interfaz habla siempre de «Ingresos» y «Registrar ingreso» (D-001), aunque las rutas y la API conserven `payments`.
- Decisiones D-032 a D-035 registradas en `docs/DECISIONS.md`; `README.md`, `docs/ROADMAP.md` y `docs/ARCHITECTURE.md` actualizados.
- Versión `0.3.0` en backend, frontend, health y documentación.

## [0.2.1] - 2026-12-26 — Ajustes de la Etapa 2: usuario, USD y acceso

### Cambiado

- **Autenticación por nombre de usuario en lugar de email:** el registro pide nombre, usuario y contraseña (sin email). El usuario se normaliza a minúsculas, admite de 3 a 30 caracteres (`a-z`, `0-9`, punto, guion o guion bajo; empieza por letra o número) y es único sin distinguir mayúsculas (`CITEXT`). Actualiza el modelo `users`, esquemas, endpoints y pruebas; el primer admin y el rate limit usan el nombre de usuario (D-030).
- **Migración Alembic `0002_username_usd`:** añade `users.username` (deriva un usuario válido del email anterior para cuentas existentes), elimina `users.email`, cambia el valor por defecto de `profiles.currency_code` a `USD` y pasa a `USD` los perfiles existentes que tenían `PEN`.
- **Moneda por defecto USD** en backend, migraciones, frontend y mocks; el catálogo de monedas sigue ofreciendo `PEN`, `USD` y `EUR`, y el usuario puede elegir otra desde su perfil (D-031).
- **Login y registro más claros:** campo de usuario con placeholder y `autocomplete`, botón para mostrar u ocultar la contraseña (accesible por teclado, con `aria-label` y `aria-pressed`), contraseñas con `autocomplete` correcto y textos de ayuda. El cambio de contraseña del perfil también permite mostrarla.
- **Menú lateral:** se retira el enlace a GitHub; se conservan los créditos «PagOs v0.2.1 · Licencia MIT» y el enlace al repositorio sigue disponible en «Acerca de».
- Versión `0.2.1` en backend y frontend; documentación, decisiones y pruebas actualizadas (backend 30, frontend 18).

## [0.2.0] - 2026-12-26 — Etapa 2: Cuentas, sesión y perfil

### Añadido

- **Backend (FastAPI + PostgreSQL):**
  - Módulos de dominio siguiendo `router → service → repository`: `auth` (registro, login, logout, sesión y cambio de contraseña), `users` (perfil y avatar), `meta` (monedas y oficios) y `settings` (`app_settings`).
  - Seguridad base: contraseñas con Argon2id (`pwdlib`), sesión con JWT HS256 en cookie `HttpOnly`, `SameSite=Lax`, `Path=/` (nombre `pagos_session`, `Secure` configurable, 7 días por defecto).
  - Registro con email normalizado sin distinguir mayúsculas (`CITEXT`), sin inicio de sesión automático; el primer usuario registrado es administrador y los siguientes no (con bloqueo transaccional para evitar carreras). Login con mensaje genérico ante credenciales inválidas y rate limit en memoria para login, registro y cambio de contraseña.
  - Perfil editable: nombre visible (1–60), descripción (≤300), oficio de la lista de 16 con detalle obligatorio al elegir «Otro», moneda del catálogo, zona horaria IANA e idioma.
  - Foto de perfil: carga JPEG/PNG/WebP de hasta 2 MB, validación por contenido real con Pillow, recorte cuadrado a 512×512, re-codificación a WebP sin metadatos, lectura por endpoint autenticado y borrado.
  - Endpoints públicos `GET /api/v1/meta/currencies` y `GET /api/v1/meta/occupations`.
  - Formato de error uniforme `{ "code", "message" }`, incluido el handler de validación (`422`) y los errores HTTP comunes.
  - Migración Alembic `0001_accounts`: extensión `citext`, tablas `currencies` (seed PEN, USD, EUR), `users`, `profiles` y `app_settings` (con `ai.active_provider = null`).
  - Pruebas de backend (30): seguridad de contraseñas y JWT, registro/login/logout, cambio de contraseña, rate limit, metadatos, perfil, validaciones, avatar y aislamiento entre usuarios; cada prueba corre en una transacción revertida al final.
- **Frontend (React + TypeScript + Vite):**
  - Cliente HTTP con cookies (`credentials: include`), manejo de errores (`ApiError`) y subida de archivos multipart.
  - React Router con rutas públicas (`/login`, `/register`) y protegidas (`/`, `/profile`, `/about`); `AuthProvider` con TanStack Query, guards de sesión y layout autenticado con navegación, email y cierre de sesión.
  - Pantallas de login y registro con React Hook Form + Zod, validación en cliente, confirmación de contraseña, errores del servidor y aviso de cuenta creada.
  - Página de perfil: datos personales, selector de oficio con detalle para «Otro», moneda, zona horaria, idioma, contador de descripción, vista previa y carga/borrado de foto, y cambio de contraseña.
  - Inicio con saludo personalizado, estado de la API, resumen del perfil y próximas etapas; página «Acerca de» con versión, licencia MIT, repositorio, stack y aviso sobre las respuestas de IA.
  - Pruebas de UI (17) con Vitest + Testing Library y `fetch` simulado para login, registro, perfil, avatar, contraseña y rutas protegidas.
  - Navegación lateral izquierda colapsable (con la preferencia guardada en el navegador) y créditos de autoría visibles: versión, licencia MIT y repositorio de GitHub.
- **Entorno y documentación:**
  - Versión `0.2.0` en backend y frontend; `docker-compose.yml` sincroniza dependencias del frontend al iniciar; README, hoja de ruta, arquitectura y decisiones actualizados.

### Decisiones

- D-026 a D-029: rate limit en memoria por proceso; alta del primer admin con advisory lock y registro sin login automático; avatar re-codificado a WebP 512×512 servido por endpoint autenticado; frontend con React Router, TanStack Query y React Hook Form + Zod.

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
