# Design

## Context

La Etapa 2 dejó cuentas con usuario y contraseña, perfiles con moneda (`USD` por defecto) y zona horaria (`America/Lima`), y un frontend con React Router, TanStack Query y React Hook Form + Zod. El backend sigue el monolito modular `router → service → repository` y Alembic está en `0002_username_usd`. La página `/` es todavía una bienvenida con etapas futuras y no existen tablas ni pantallas de ingresos.

Esta etapa implementa el comportamiento descrito en `proposal.md`, `specs/categories/spec.md`, `specs/payments/spec.md` y `specs/dashboard/spec.md`, respetando `docs/SPEC.md` §6.2–6.4 y §7, `docs/ARCHITECTURE.md` y las decisiones D-001 a D-031.

## Goals / Non-Goals

**Goals:**

- Tres módulos backend nuevos (`categories`, `payments`, `dashboard`) con la misma separación de capas y sin importar `repository` de otro módulo.
- Una migración `0003_categories_payments` con tablas, restricciones, índices y seed del sistema.
- Métricas del dashboard calculadas en el servidor con aritmética entera y redondeo half-up, reutilizables por pantallas e IA en etapas posteriores.
- Página `/payments` completa (registro rápido, lista paginada, edición, eliminación confirmada y gestión de categorías propias) y `/` convertida en dashboard con actualización sin recargar.
- Pruebas de API, UI y un E2E Playwright del flujo registro → ingreso → dashboard.

**Non-Goals:**

- Filtros por fecha/categoría/texto, orden configurable y página `/stats` (Etapa 4).
- Importación CSV/XLSX, `import_id` en la API y su clave foránea (Etapa 5).
- IA, gastos, conversión de monedas, editar/eliminar categorías del sistema y reactivar categorías desactivadas.
- Cambios en endpoints existentes de auth, perfil o metadatos.

## Decisions

### 1. Módulos backend y dirección de dependencias

- `app/modules/categories/`: `constants.py` (nombres e IDs fijos del sistema), `models.py`, `schemas.py`, `repository.py`, `service.py`, `router.py`.
- `app/modules/payments/`: `models.py`, `schemas.py`, `repository.py`, `service.py`, `router.py`.
- `app/modules/dashboard/`: `schemas.py`, `service.py`, `router.py` (sin tabla propia ni repositorio).
- `payments.service` obtiene el perfil con `users.service.get_profile` y valida categorías con `categories.service.validate_category_for_payment` (servicio público, no repositorio). `dashboard.service` obtiene el perfil con `users.service.get_profile` y los agregados con funciones de `payments.service` (`month_totals`, `recent_payments_for_period`, `count_other_currency_payments`), que a su vez usan `payments.repository`.
- **Alternativa descartada:** que `dashboard.repository` consultara `payments` directamente. Duplicaría SQL de agregación y rompería la regla de no importar modelos/repositorios ajenos; el costo es un servicio de dashboard más delgado, que es preferible.
- Las funciones puras de métricas (`round_half_up_div`, cálculo de días transcurridos, promedio y proyección) viven en `dashboard.service` para ser reutilizadas por `stats` y las herramientas de IA en el futuro.

### 2. Modelo de datos y migración `0003_categories_payments`

Revisión Alembic con `down_revision = "0002_username_usd"`.

**`categories`:**

- `id UUID PK`, `user_id UUID NULL FK→users ON DELETE CASCADE`, `name VARCHAR(40) NOT NULL`, `is_active BOOLEAN NOT NULL DEFAULT true`, `created_at` y `updated_at TIMESTAMPTZ NOT NULL`.
- Índice único funcional `uq_categories_owner_name` sobre `(COALESCE(user_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(name))`; protección extra para concurrencia.
- Seed de las seis categorías del sistema con UUID fijos derivados de `uuid.uuid5` (reproducibles entre entornos y pruebas): «Jornal / trabajo diario», «Servicios», «Ventas», «Propinas», «Comisiones» y «Otros».
- **Alternativa descartada:** tabla puente usuario-categoría; no aporta valor en v1 con categorías del sistema y propias.

**`payments`:**

- `id UUID PK`, `user_id UUID NOT NULL FK→users ON DELETE CASCADE`, `amount_cents BIGINT NOT NULL CHECK (amount_cents > 0 AND amount_cents <= 99999999999)`, `currency_code CHAR(3) NOT NULL FK→currencies`, `paid_on DATE NOT NULL`, `description VARCHAR(200) NULL`, `category_id UUID NULL FK→categories ON DELETE SET NULL`, `source VARCHAR(10) NOT NULL DEFAULT 'manual' CHECK (source IN ('manual','import'))`, `import_id UUID NULL`, `created_at` y `updated_at TIMESTAMPTZ NOT NULL`.
- Índices: `(user_id, paid_on DESC)`, `(user_id, currency_code, paid_on)` y `(user_id, category_id)`.
- `import_id` se crea nullable **sin FK** porque `imports` aún no existe; la Etapa 5 creará esa tabla y añadirá la restricción en su propia migración. El campo no se expone todavía en la API.
- Modelos `Category` y `Payment` se registran en `app/models_registry.py`; relaciones `Payment.category` con `selectinload` para evitar N+1.

### 3. Reglas de categorías

- Nombres propios: se recortan y colapsan espacios internos; longitud 1–40 tras normalizar. La unicidad sin distinguir mayúsculas se valida contra categorías del sistema y propias del usuario (activas e inactivas); duplicado → 409 `category_exists`. El índice único atrapa la carrera concurrente (se traduce `IntegrityError` a 409).
- `GET /categories` ordena sistema primero y luego por `lower(name)`. `payment_count` se obtiene con un único `GROUP BY category_id` filtrado por usuario (sin N+1). `include_inactive=true` añade solo las propias inactivas.
- `PATCH` y `DELETE`: se busca la categoría por `id` y dueño en la misma consulta (`user_id = :user OR user_id IS NULL`); si no aparece → 404 `category_not_found` (cubre la categoría de otro usuario). Si aparece con `user_id IS NULL` → 403 `system_category`. Así nunca se revela la existencia de categorías ajenas.
- `DELETE`: si existe al menos un pago del usuario con ese `category_id` (cualquier moneda/fecha) se marca `is_active=false`; si no hay pagos se elimina la fila. Ambos casos → 204; repetir sobre una inactiva con pagos vuelve a dejar 204. La FK `ON DELETE SET NULL` es solo red de seguridad.
- **Alternativa descartada:** borrar siempre y poner `category_id NULL` en pagos; perdería la clasificación histórica que exige la especificación y D-010.
- No se implementa reactivación: no está en la especificación de la v1; si se necesita, se añadirá como requisito posterior.

### 4. Contrato y reglas de ingresos

- Esquemas Pydantic con `ConfigDict(extra="forbid")` para impedir `currency_code`, `source`, `user_id` u otros campos no previstos. `amount_cents: int = Field(gt=0, le=99_999_999_999)`; `description` se recorta y valida ≤200 (vacía → `None`); `paid_on: date | None`.
- `PaymentRead`: `id`, `amount_cents`, `currency_code`, `paid_on`, `description`, `category` (`{id, name, is_active}` o `null`), `source`, `created_at`, `updated_at`. No expone `user_id`.
- Creación: `currency_code = profile.currency_code`, `source = "manual"`, `user_id = user.id`. Si `paid_on` falta se usa `today` en `ZoneInfo(profile.timezone)` a partir de `_utcnow()` (función de módulo parcheable en pruebas, igual que en `users.service`). Fecha futura → 422 `invalid_paid_on`.
- Categoría: sistema o propia activa; si no → 422 `invalid_category` (mismo error para inexistente, ajena o inactiva, sin filtrar información). En `PATCH`, si `category_id` coincide con la categoría actual del ingreso se acepta aunque esté inactiva; si cambia, debe ser activa y visible.
- `PATCH` parcial con `exclude_unset=True`; solo modifica `amount_cents`, `paid_on`, `description`, `category_id` y `updated_at`; moneda y origen inmutables. Cualquier error se valida antes de mutar y se confirma una sola vez.
- Listado: filtra `user_id = session user`, `currency_code = profile.currency_code`; orden `paid_on DESC, created_at DESC, id DESC`; `limit` 20 por defecto y máximo 100; `offset ≥ 0`; `total` con `COUNT(*)`; `other_currency_count` con `COUNT(*)` del usuario donde `currency_code <> profile.currency_code`. Carga de categoría con `selectinload` (consulta constante, sin N+1).
- `GET`, `PATCH` y `DELETE` por `id` buscan por `(id, user_id de sesión)`; si no existe → 404 `payment_not_found`. `GET /payments/{id}` devuelve el ingreso propio aunque sea de otra moneda (útil para editar/borrar al cambiar de moneda); la UI solo lista los de la moneda actual.
- **Alternativa descartada:** aceptar el monto como decimal string en la API. Se prefiere `amount_cents` entero para que el contrato sea inequívoco; el frontend convierte una sola vez con un parser de strings (sin `float`) y pruebas de borde.
- **Alternativa descartada:** devolver también ingresos de otras monedas en el listado. La especificación §6.2 pide excluirlos y avisar; se devuelve `other_currency_count` y el usuario puede cambiar la moneda de su perfil para verlos.

### 5. Métricas del dashboard

`GET /api/v1/dashboard/summary?month=YYYY-MM` (con sesión). Respuesta:

```json
{
  "month": "2026-12",
  "currency_code": "USD",
  "income_cents": 200000,
  "payment_count": 14,
  "elapsed_days": 25,
  "days_in_month": 31,
  "average_daily_cents": 8000,
  "projection_cents": 248000,
  "is_current_month": true,
  "recent_payments": [],
  "other_currency_count": 0
}
```

- Validación de `month`: regex `^\d{4}-(0[1-9]|1[0-2])$` y año construible con `date`; si falla → 422 `invalid_month`. Si falta, se deriva del día actual en `ZoneInfo(profile.timezone)`.
- `today = _utcnow().astimezone(ZoneInfo(profile.timezone)).date()`; `month_start` y `month_end` con `calendar.monthrange`; `days_in_month = month_end.day`.
- `elapsed_days`: `days_in_month` si `today > month_end`; `today.day` si `month_start <= today <= month_end`; `0` si `today < month_start`. `is_current_month = month_start <= today <= month_end`.
- Agregados: `payments.service.month_totals` suma `amount_cents` y cuenta pagos con `paid_on BETWEEN month_start AND month_end`, filtrando `user_id` y `currency_code` del perfil. `recent_payments` usa la misma consulta de listado con límite 5 y `selectinload`.
- `other_currency_count`: total histórico del usuario en monedas distintas a la actual. Se elige total (no solo del mes) porque el aviso habla de ingresos excluidos de los totales y evita que el aviso cambie de mes sin motivo.
- Redondeo: `round_half_up_div(n, d) = (2 * n + d) // (2 * d)` para enteros no negativos. `average_daily_cents = round_half_up_div(income_cents, elapsed_days)` si `elapsed_days > 0`, si no 0. `projection_cents = round_half_up_div(income_cents * days_in_month, elapsed_days)` solo si `is_current_month`; si no, `None`.
- **Decisión de redondeo:** la proyección usa la razón exacta `income_cents / elapsed_days`, no el promedio ya redondeado; encadenar redondeos amplifica el error (100 céntimos en 3 días y mes de 31 días: promedio mostrado 33, proyección 1033 y no 1023). Se registrará como D-034 y se probará.
- El reloj se inyecta vía `_utcnow()` parcheable en `dashboard.service` y `payments.service`; las pruebas fijan instantes UTC y zonas horarias para cubrir límites de día/mes sin depender del reloj real.

### 6. Frontend: rutas, pantallas y estado

- **Rutas:** `/` → `features/dashboard/DashboardPage`; `/payments` → `features/payments/PaymentsPage` (protegida). Se elimina el contenido provisional de `app/HomePage.tsx` y el hook `features/health/useHealth.ts` si queda sin uso (el endpoint `/health` se mantiene para Docker/CI). `AppLayout` añade el enlace «Ingresos» con icono propio entre «Inicio» y «Perfil».
- **Terminología:** la UI usa «Ingresos», «Registrar ingreso», «Ingreso eliminado», etc., según D-001; las rutas y la API conservan `payments`. Se registrará como D-035 para aclarar la redacción de `SPEC.md` §6.3.
- **Tipos y API:** `shared/types.ts` añade `Category`, `CategoryListResponse`, `PaymentCategory`, `Payment`, `PaymentListResponse`, `DashboardSummary`; `features/categories/api.ts` y `features/payments/api.ts` y `features/dashboard/api.ts` usan `apiGet/apiPost/apiPatch/apiDelete` existentes.
- **Utilidades (`shared/format.ts`):**
  - `parseAmountToCents(text)`: acepta dígitos con separador decimal `.` o `,` y hasta 2 decimales, sin separadores de miles; convierte con operaciones de string a entero y valida `1..99_999_999_999`; rechaza vacío, negativos, más de 2 decimales y valores fuera de rango. `centsToInputValue(cents)` formatea para editar sin `float`.
  - `formatMoney(cents, currencyCode)`: `Intl.NumberFormat('es-PE', { style: 'currency', currency })`; solo presentación.
  - `todayInTimeZone(timeZone)`: `Intl.DateTimeFormat` con `formatToParts` para construir `YYYY-MM-DD` en la zona del perfil; se usa como valor inicial y `max` del campo fecha. El backend sigue siendo la autoridad.
  - `formatLocalDate('YYYY-MM-DD')` y `monthLabel('YYYY-MM')`: parseo manual de strings, sin `new Date('YYYY-MM-DD')` para evitar el desplazamiento UTC.
- **`/payments`:**
  - Cabecera «Ingresos», botón primario «Registrar ingreso» y botón secundario «Categorías».
  - Formulario rápido en tarjeta expandible (no modal, para evitar trampas de foco y simplificar móvil): Monto, Fecha (por defecto hoy en zona del perfil, `max=hoy`), Descripción opcional con contador 0/200, Categoría (activas + «Sin categoría»). Validación con React Hook Form + Zod reutilizando el parser. Crear → POST; editar → PATCH con el mismo formulario precargado. Si el ingreso editado tiene una categoría inactiva, se muestra como opción «(desactivada)» para poder conservarla. El parámetro `?nuevo=1` abre el formulario automáticamente y luego limpia la URL.
  - Lista paginada de 20 por página con `limit=20&offset=...`: tabla en escritorio y tarjetas apiladas en móvil; columnas fecha, descripción/categoría, monto y acciones. Paginación «Anterior/Siguiente» con página y total. Estado vacío con llamada a la acción. Aviso si `other_currency_count > 0`. Al crear vuelve a la primera página; si se elimina el último elemento de una página posterior, retrocede una página.
  - Editar carga el formulario y desplaza/enfoca el campo de monto. Eliminar muestra confirmación en línea («¿Eliminar este ingreso? Esta acción no se puede deshacer.» con «Sí, eliminar»/«Cancelar») y solo entonces llama a DELETE.
  - Invalidación tras mutaciones: `['payments']` y `['dashboard']`; tras mutar categorías también `['categories']`, `['payments']` y `['dashboard']` (los nombres de categoría aparecen en listados y actividad reciente). El dashboard se actualiza sin recargar.
- **Gestión de categorías (`features/categories/CategoriesPanel.tsx`):** panel desplegable dentro de `/payments` con `GET /categories?include_inactive=true`. Formulario «Nueva categoría» (1–40), listado: sistema con etiqueta «Del sistema» sin acciones; propias con estado, `payment_count`, «Renombrar» en línea y «Eliminar/Desactivar» con confirmación en línea; el texto explica si se desactivará porque tiene ingresos o si se eliminará definitivamente. Cancelar cierra la confirmación sin llamar a la API.
- **Dashboard (`features/dashboard/DashboardPage.tsx`):** saludo «Hola, {nombre}» y mes legible. Cuatro tarjetas: «Ingresos del mes», «Ingresos registrados» (cantidad), «Promedio diario» (con días transcurridos) y «Proyección mensual» con insignia «Estimación» y nota «Estimación lineal según tu ritmo actual; no es un dato real.» (o «—» si `projection_cents` es `null`). «Actividad reciente» lista hasta 5 ingresos con fecha, descripción o categoría, monto y estado vacío con botón «Registrar ingreso» hacia `/payments?nuevo=1`. Aviso de otra moneda si corresponde. Estados de carga, error con reintento y botón siempre visible «Registrar ingreso».
- **Pruebas de UI:** Vitest + Testing Library con `routesMock` y fixtures nuevos para categorías, ingresos y dashboard; se actualizan `App.test.tsx` (dashboard en `/`, enlace «Ingresos», sin expectativas del antiguo estado de salud) y `apiMock.tsx`. Tests de `format.ts` cubren parseo de monto (punto/coma, 2 decimales, límites, inválidos), formateo, fechas locales sin UTC y `todayInTimeZone` con `vi.setSystemTime`.

### 7. Estrategia de pruebas y E2E

- **Backend:** `tests/test_categories.py`, `tests/test_payments.py` y `tests/test_dashboard.py` usando la transacción revertida de `conftest.py`. Casos de aislamiento con dos usuarios, límites de monto, fechas futuras con reloj parcheado, categoría inactiva/ajena, paginación/orden, cambio de moneda, mes vacío, mes en curso, día 1, fin de mes, bisiesto, meses futuros, empates de orden, redondeo half-up, proyección exacta, otra moneda, cambio de zona horaria y `401`/`404`/`409`/`422`.
- **Frontend:** Vitest cubre formulario, validación, paginación, edición, confirmación de borrado, panel de categorías, dashboard y utilidades.
- **E2E:** se añade `@playwright/test` como `devDependency` (única dependencia nueva, solo desarrollo), `frontend/playwright.config.ts` y `frontend/e2e/etapa-3.spec.ts`. El test registra un usuario único, inicia sesión, comprueba el estado vacío del dashboard, registra un ingreso en `/payments`, vuelve a `/` y verifica que las tarjetas y la actividad reciente reflejan el monto. CI añade un job `e2e` que levanta `docker compose up -d --build` con volúmenes nuevos, espera `/api/v1/health` y el frontend, instala Chromium y ejecuta `npm run test:e2e`. En local se recomienda un proyecto Compose desechable para no dejar usuarios de prueba en la base de desarrollo.

### 8. Documentación y versión

- Nueva versión `0.3.0` en `backend/app/__init__.py`, `backend/pyproject.toml`, `frontend/package.json`, `frontend/package-lock.json`, `frontend/src/shared/version.ts` y versión esperada del health en `README.md`.
- `docs/DECISIONS.md`: D-032 (categorías), D-033 (contrato de ingresos y `import_id` diferido), D-034 (métricas/redondeo/reloj), D-035 (terminología «Ingresos» y panel de categorías en `/payments`).
- `CHANGELOG.md` (sección `0.3.0`), `README.md` (funcionalidades y versión), `docs/ROADMAP.md` (Etapa 3 cerrada), `docs/ARCHITECTURE.md` (nota de `import_id` y Playwright en pruebas/CI).

## Risks / Trade-offs

- **[Redondeo de proyección]** → Se calcula con la razón exacta y se prueba el caso donde difiere del promedio redondeado; el texto de UI la etiqueta como estimación.
- **[Ingresos en otra moneda ocultos]** → Es el comportamiento pedido; se avisa con el contador y cambiar la moneda del perfil permite verlos, sin convertir ni modificar pagos.
- **[Edición con categoría desactivada]** → El backend acepta el mismo `category_id` actual y la UI ofrece la opción «(desactivada)»; probado en API y UI.
- **[Fechas límite y zonas horarias]** → Reloj parcheable en pruebas, `ZoneInfo` en backend, `formatToParts` en frontend y validación autoritativa en servidor.
- **[Unicidad de categorías entre sistema y propias]** → El índice funcional cubre mismo dueño; la comprobación de servicio cubre sistema+propias y se prueba; el índice atrapa carreras y se traduce a 409.
- **[Playwright añade tiempo y posible flakiness en CI]** → Un solo flujo crítico, arranque limpio con Docker Compose, espera explícita de health/frontend; la lógica fina se cubre con Vitest/pytest.
- **[`import_id` sin FK]** → Columna nullable sin uso en esta etapa; la Etapa 5 añade la FK al crear `imports`; documentado en `ARCHITECTURE.md` y D-033.
- **[Cambio de proveedor/estructura de archivos]** → Se respeta la arquitectura de módulos y features existente; sin dependencias de ejecución nuevas.

## Migration Plan

1. Añadir la migración `0003_categories_payments` y los modelos; en CI y Docker el arranque ejecuta `alembic upgrade head`.
2. En la base local existente, reiniciar `backend` aplica la migración sin tocar usuarios, perfiles ni avatares; los datos previos quedan intactos y las categorías del sistema se siembran una vez.
3. Rollback: `alembic downgrade 0002_username_usd` elimina `payments` y `categories` (y el seed). Es destructivo para los ingresos/categorías creados en la Etapa 3, por lo que requiere respaldo y autorización explícita antes de ejecutarse.
4. Después de implementar y verificar, actualizar versión/documentación, commit conventional en español, push a `main` y comprobar CI (backend, frontend y E2E) en verde.
