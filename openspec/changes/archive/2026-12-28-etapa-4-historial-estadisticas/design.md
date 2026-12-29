# Design

## Context

Ver `proposal.md` para la motivación y `specs/payments/spec.md` y `specs/stats/spec.md` para el comportamiento exigido.

El estado de partida relevante:

- `payments` ya lista solo la moneda actual del perfil con paginación, pero `list_payments` y `count_payments` no aceptan filtros ni orden configurable.
- `dashboard` calcula métricas en el servidor con aritmética entera, redondeo half-up (`round_half_up_div`), zona horaria del perfil y reloj `_utcnow()` parcheable; sus pruebas usan inserción directa de datos y reloj fijo.
- La base ya tiene índices para `(user_id, currency_code, paid_on)` y `(user_id, category_id)` en `payments`; no hace falta cambiar el modelo.
- El frontend usa React Router, TanStack Query, React Hook Form + Zod, Tailwind y pruebas con Vitest/Testing Library; `/stats` y Recharts aún no existen en el proyecto.
- Hay cambios visuales sin commitear en login y perfil que quedan fuera de este diseño y no deben tocarse durante la implementación.

## Goals / Non-Goals

**Goals:**

- Añadir filtros combinables y orden determinista al listado de ingresos sin romper el contrato actual sin parámetros.
- Crear `stats` como módulo de solo lectura que reutiliza datos y reglas de `payments`, calcula todo el resumen con consultas constantes y no añade tablas.
- Construir la barra de filtros de `/payments` y la página `/stats` con Recharts, estados claros y accesibilidad mínima.
- Cubrir agregaciones, empates, bordes temporales, validaciones, aislamiento y número de consultas con pruebas automatizadas.

**Non-Goals:**

- No se implementan importaciones, IA, exportaciones ni gráficos adicionales.
- No se guardan filtros en URL ni entre sesiones.
- No se convierten monedas ni se agregan ingresos de distintas monedas.
- No se modifica el esquema de base de datos ni se añaden migraciones.
- No se refactorizan auth, perfil ni los ajustes visuales pendientes.

## Decisions

### D1 — Contrato y validación de filtros de `GET /api/v1/payments`

Parámetros nuevos, todos opcionales:

| Parámetro | Tipo | Regla |
|---|---|---|
| `from` | `YYYY-MM-DD` | Límite inferior inclusivo de `paid_on`; fecha calendario válida |
| `to` | `YYYY-MM-DD` | Límite superior inclusivo; fecha calendario válida y `from <= to` si ambos existen |
| `category_id` | UUID | Igualdad exacta con `payments.category_id`; UUID mal formado lo rechaza FastAPI con 422 `validation_error` |
| `q` | texto | Se recorta; vacío se ignora; máximo 200 caracteres; búsqueda parcial case-insensitive solo en `description` |
| `sort` | enum | `date_desc` (defecto), `date_asc`, `amount_desc`, `amount_asc` |

Decisiones concretas:

- La validación de fechas se hace en `payments.service` con regex estricta `^\d{4}-\d{2}-\d{2}$` + `date.fromisoformat` para devolver siempre 422 `invalid_date_range`, no el `validation_error` genérico de FastAPI. `from > to` produce el mismo error.
- `q` se escapa para `LIKE`/`ILIKE`: `\` → `\\`, `%` → `\%`, `_` → `\_`, y se usa `ilike(pattern, escape="\\")`; una descripción `NULL` nunca coincide. Más de 200 caracteres tras recortar → 422 `invalid_query`.
- `sort` inválido → 422 `invalid_sort`. Orden determinista:
  - `date_desc`: `paid_on DESC, created_at DESC, id DESC`
  - `date_asc`: `paid_on ASC, created_at DESC, id DESC`
  - `amount_desc`: `amount_cents DESC, paid_on DESC, created_at DESC, id DESC`
  - `amount_asc`: `amount_cents ASC, paid_on DESC, created_at DESC, id DESC`
- `payments/repository.py` centraliza la construcción de condiciones (`user_id`, moneda, rango, categoría, texto) para que listado y conteo usen exactamente el mismo `WHERE`; `total` cuenta solo coincidencias filtradas y `other_currency_count` sigue usando la consulta histórica sin filtros.
- Una categoría ajena o inexistente no necesita comprobación de existencia: el filtro por `category_id` con `user_id` propio devuelve lista vacía y `total` 0 sin filtrar información. Las categorías propias inactivas sí coinciden porque el filtro no consulta `is_active`.
- Alternativa descartada: filtrado en memoria en el frontend. No escala con la paginación ni puede calcular `total` correctamente.

### D2 — Contrato de `GET /api/v1/stats/overview`

El router acepta `from`, `to` y `granularity` opcionales. La validación se hace en `stats.service` para controlar los códigos:

- Ambos `from`/`to` omitidos → mes calendario actual en la zona horaria del perfil (`hoy` con `_utcnow().astimezone(ZoneInfo(profile.timezone))`).
- Solo uno presente, formato inválido, fecha inexistente, `from > to` o más de 366 días inclusive → 422 `invalid_date_range`.
- `granularity` fuera de `{"day", "week", "month"}` → 422 `invalid_granularity`; por defecto `day`.
- El reloj de `stats.service` es un `_utcnow()` propio y parcheable en pruebas, igual que en `dashboard.service`.

Respuesta JSON (todos los montos son enteros de céntimos y los porcentajes enteros en centésimas de punto porcentual, `10000 = 100 %`):

```json
{
  "from": "2026-12-01",
  "to": "2026-12-31",
  "granularity": "day",
  "currency_code": "USD",
  "income_cents": 200000,
  "payment_count": 10,
  "elapsed_days": 28,
  "average_daily_cents": 7143,
  "best_day": {
    "date": "2026-12-15",
    "income_cents": 50000,
    "payment_count": 2
  },
  "best_week": {
    "iso_year": 2026,
    "iso_week": 51,
    "start": "2026-12-14",
    "end": "2026-12-20",
    "income_cents": 70000,
    "payment_count": 3
  },
  "best_month": {
    "month": "2026-12",
    "income_cents": 200000,
    "payment_count": 10
  },
  "series": [
    {
      "start": "2026-12-01",
      "end": "2026-12-01",
      "income_cents": 0,
      "payment_count": 0
    }
  ],
  "categories": [
    {
      "category_id": "a0000000-0000-5000-8000-000000000001",
      "category_name": "Jornal / trabajo diario",
      "income_cents": 150000,
      "payment_count": 7,
      "percentage_hundredths": 7500
    },
    {
      "category_id": null,
      "category_name": "Sin categoría",
      "income_cents": 50000,
      "payment_count": 3,
      "percentage_hundredths": 2500
    }
  ],
  "comparison": {
    "from": "2026-11-03",
    "to": "2026-12-03",
    "income_cents": 160000,
    "payment_count": 8,
    "difference_cents": 40000,
    "percentage_hundredths": 2500
  },
  "other_currency_count": 3
}
```

Se descarta devolver porcentajes como `float`: los enteros en centésimas evitan variaciones de coma flotante y se formatean en la UI.

### D3 — Algoritmos de métricas y límites

- **Utilidades de dinero:** mover `round_half_up_div` a `app/core/money.py` y reexportarla desde `dashboard.service` para no romper imports ni pruebas existentes. Para porcentajes con signo se redondea half-up el valor absoluto y se aplica el signo; si la base es 0 el porcentaje es `null`.
- **Totales del periodo:** dos consultas agregadas por rango delegan en el servicio de `payments`: una agrupada por día (`paid_on`, `SUM(amount_cents)`, `COUNT(*)`) para el periodo actual y `month_totals` (ya acepta `start`/`end`) para el periodo anterior. De la serie diaria se derivan `income_cents`, `payment_count`, `best_day` y las agregaciones semanales/mensuales; el cálculo no necesita una consulta por día ni por categoría.
- **Días transcurridos:** `to < hoy` → `(to - from).days + 1`; `from > hoy` → 0; en curso → `(hoy - from).days + 1`. El promedio diario usa `round_half_up_div(income_cents, elapsed_days)` si `elapsed_days > 0`, si no 0.
- **Buckets contiguos:** función pura `build_buckets(start, end, granularity)`:
  - `day`: un bucket `[d, d]` por cada día.
  - `week`: desde la fecha actual hasta el domingo de su semana ISO (`d + (6 - weekday())`), recortado a `end`; el siguiente empieza el lunes.
  - `month`: desde la fecha actual hasta el último día de su mes (`calendar.monthrange`), recortado a `end`; el siguiente empieza el día 1 del mes siguiente.
  - Los buckets se inicializan a cero y se rellenan desde la serie diaria; se devuelven todos, incluidos los vacíos.
- **Mejores periodos:** se construyen buckets semanales (ISO lunes-domingo) y mensuales recortados al periodo y se suman los días con ingresos. Solo se consideran periodos con al menos un pago; el máximo se elige por `(income_cents, fecha_inicio)` para que un empate gane el más reciente. `iso_year`/`iso_week` salen de `date.isocalendar()` del inicio del bucket. Si no hay pagos, los tres campos son `null`.
- **Categorías:** una consulta `LEFT JOIN categories` sobre `payments` del usuario/moneda/rango agrupa por `(category_id, category.name)`. `category_id` nulo se presenta como `category_name: "Sin categoría"`. Se ordena por ingreso descendente y desempate por `category_name.casefold()` y `category_id` (nulos al final). El porcentaje de cada fila es `round_half_up_div(income * 10000, total_income)`; cada fila se redondea por separado, por lo que la suma puede ser 9999 o 10001 y no se fuerza a 10000.
- **Comparación:** `length = (to - from).days + 1`; `prev_to = from - 1 día`; `prev_from = prev_to - (length - 1) días`. Los totales del rango anterior se consultan con la misma moneda y usuario. `difference_cents = actual - anterior`; `percentage_hundredths = null` si `anterior == 0`. Si `prev_from` quedara antes del año 1 (caso teórico en fechas mínimas), se devuelve comparación con ceros y porcentaje `null` sin lanzar excepción.

### D4 — Módulo `stats`, propiedad de datos y ausencia de N+1

- Nuevo paquete `backend/app/modules/stats/` con `schemas.py`, `service.py`, `router.py` (sin modelo ni repositorio propio que consulte tablas ajenas). Se registra en `app/api/router.py` con prefijo `/stats`.
- Respetando la dirección `router → service → repository` y la prohibición de importar repositorios ajenos, las consultas nuevas sobre `payments`/`categories` viven en `payments/repository.py` y se exponen mediante funciones de `payments/service.py`:
  - `daily_totals(db, user_id, currency_code, start, end)` (una consulta agrupada por `paid_on`).
  - `categories_breakdown(db, user_id, currency_code, start, end)` (una consulta agrupada con `LEFT JOIN categories`).
  - Se reutilizan `month_totals` para el periodo anterior y `count_other_currency_payments` para el aviso.
- `stats.service.get_overview` obtiene el perfil con `users_service.get_profile`, elige el periodo y orquesta esas funciones. El total de consultas es constante (perfil, serie diaria actual, total anterior, desglose de categorías y conteo de otra moneda; como máximo 5) y no depende del número de ingresos, categorías ni buckets. La prueba automatizada contará sentencias con un listener de SQLAlchemy y comparará un escenario mínimo con uno con muchos datos, sin fijar un número absoluto frágil.
- No se añaden índices ni migraciones: los índices existentes cubren usuario/moneda/fecha y usuario/categoría; el volumen personal y el rango máximo de 366 días hacen innecesario un índice trigram para `ILIKE`.

### D5 — Filtros en `/payments` (frontend)

- `features/payments/api.ts` amplía `PaymentsQuery` con `from`, `to`, `categoryId`, `q`, `sort`. `fetchPayments` construye `URLSearchParams` con `limit`/`offset` siempre y solo con los filtros activos; `sort` se envía cuando es distinto de `date_desc` y el backend aplica el valor por defecto.
- `PaymentsPage` separa estado **borrador** (valores de los controles) y estado **aplicado** (el que alimenta la query). «Aplicar filtros» valida `desde <= hasta` en cliente; si falla muestra el mensaje exacto de la spec y no cambia la query. Al aplicar o limpiar se reinicia `offset` a 0. «Limpiar filtros» restablece borrador y aplicado, incluido `sort` a `date_desc`.
- La query incluye todos los filtros aplicados, `offset` y la moneda del perfil, de modo que la caché no mezcla resultados. La lista de categorías para el filtro usa `['categories', { includeInactive: true }]` (misma clave que `CategoriesPanel`) para incluir las categorías propias inactivas; el formulario de alta conserva su consulta de solo activas.
- Resumen de filtros activos en una región `aria-label="Filtros activos"` con etiquetas legibles (fechas `DD/MM/YYYY`, nombre de categoría, texto y orden); desaparece al no haber filtros. El estado vacío distingue filtros activos («No hay ingresos con estos filtros.» + botón «Limpiar filtros») de lista sin ingresos («Aún no tienes ingresos.») y del caso de página fuera de rango. Se conservan los botones únicos «Registrar ingreso» y «Categorías».
- Alternativa descartada: guardar filtros en la URL. Se pospone para otra etapa y complica las pruebas de esta.

### D6 — Página `/stats`, periodo, gráfico y presentación

- **Dependencia y ruta:** añadir `recharts` a `frontend/package.json` (dependencia de ejecución, justificada por `docs/ROADMAP.md` y `docs/ARCHITECTURE.md`) y actualizar `package-lock.json`. Nueva ruta protegida `/stats` en `router.tsx`, entrada «Estadísticas» en `NAV_ITEMS` entre Ingresos y Perfil, e icono `StatsIcon` en `icons.tsx`; el comportamiento colapsado/móvil del menú se conserva.
- **Estructura:** `features/stats/api.ts` (`fetchStatsOverview`), `StatsPage.tsx` y componentes internos pequeños para controles, tarjetas/resumen, gráfico y desglose si el archivo crece. Tipos nuevos en `shared/types.ts`.
- **Cálculo de periodos:** usar la zona horaria del perfil y aritmética de fechas calendario sin conversiones UTC implícitas (helpers puros sobre ISO `YYYY-MM-DD`, p. ej. `addDaysIso`, `monthBoundsIso`, `previousMonthBoundsIso`, basados en `Date.UTC`/getters UTC). Opciones:
  - «Este mes»: primer y último día del mes actual.
  - «Mes pasado»: primer y último día del mes anterior.
  - «Últimos 30 días»: hoy y hoy − 29 días.
  - «Este año»: 1 de enero al 31 de diciembre del año actual.
  - «Personalizado»: inputs «Desde»/«Hasta» y botón «Aplicar periodo»; valida `desde <= hasta` y rango máximo de 366 días en cliente con los mensajes de la spec y no llama a la API si falla.
- **Query y estados:** clave `['stats', 'overview', { from, to, granularity, currency, timezone }]`, `enabled: Boolean(user)`. Mientras carga se muestra «Cargando estadísticas…»; en error un `Alert` y botón «Reintentar»; con `payment_count === 0` se muestran totales en 0, «Sin ingresos» en mejores periodos, aviso «No hay ingresos en este periodo.» y estados vacíos en serie/desglose sin dibujar un gráfico vacío. Si `other_currency_count > 0`, aviso análogo al del dashboard/ingresos.
- **Presentación:** tarjetas de Ingresos, Pagos registrados, Promedio diario; tarjetas de Mejor día (fecha), Mejor semana (rango recortado + semana ISO), Mejor mes (`monthLabel`); comparación con rango anterior, ingreso anterior, diferencia firmada y porcentaje o «Sin base de comparación» si es `null`; tabla de desglose con Categoría, Ingresos y Porcentaje. Se añaden helpers en `shared/format.ts` para porcentajes en centésimas y rangos de fecha, con pruebas unitarias.
- **Gráfico y accesibilidad:** `ResponsiveContainer` + `BarChart` de Recharts con `Bar` de ingresos, `XAxis` etiquetado según granularidad, `YAxis` y `Tooltip` con dinero y cantidad de pagos. El contenedor visual tiene etiqueta accesible y debajo hay un `<details>` con `<summary>Ver datos de la serie</summary>` y una tabla con una fila por bucket (Periodo, Ingresos, Pagos), que es la fuente accesible y comprobable en pruebas. En pruebas unitarias jsdom se sustituye Recharts por un componente mínimo o se simula su tamaño para evitar `ResizeObserver`/ancho 0; el render real se verifica en E2E.
- **Formatos:** `formatPercentHundredths` recibe entero (p. ej. `7500` → `"75.00 %"`, `-5000` → `"-50.00 %"`, con `+` opcional para variaciones) sin pasar por coma flotante para el redondeo. `formatSignedMoney` reutiliza `formatMoney` con signo explícito.

### D7 — Invalidación y actualización de datos

- `PaymentsPage.invalidatePaymentViews` y `CategoriesPanel.invalidateCategoryViews` añaden `queryClient.invalidateQueries({ queryKey: ['stats'] })`, y actualizan la decisión D-035 en la documentación.
- La clave de la query de estadísticas incluye moneda y zona horaria del perfil; al guardar el perfil con otra moneda o zona, el cambio de clave fuerza una consulta nueva sin depender de invalidaciones manuales.

### D8 — Pruebas y CI

- **Backend:** ampliar `tests/test_payments.py` con filtros por fecha/categoría/texto/combinados, `%`/`_`/`\`, `NULL`, orden, desempates, validaciones y `other_currency_count` sin filtrar. Crear `tests/test_stats.py` con reloj parcheado, inserción directa de pagos/categorías, pruebas de totales, límites, empates, semanas ISO recortadas, serie en las tres granularidades, categorías (inactiva y sin categoría), redondeo, comparación positiva/negativa/sin base, cambio de día UTC, cambio de moneda/aislamiento y conteo constante de consultas con evento `before_cursor_execute` de SQLAlchemy. Reutilizar fixtures de `conftest.py` y `support.py`.
- **Frontend:** ampliar `PaymentsPage.test.tsx` (aplicar/limpiar, validación cliente, query enviada, offset, estado vacío filtrado, categoría inactiva); crear `StatsPage.test.tsx` (carga inicial, presets, personalizado válido/inválido, granularidad, tarjetas, tabla de serie, vacío, otra moneda, error/reintento); ampliar `App.test.tsx` (ruta protegida y enlace de menú) y `format.test.ts` (porcentajes y helpers de fechas); actualizar `test/apiMock.tsx` con fixture y rutas de stats.
- **E2E:** nuevo `frontend/e2e/etapa-4.spec.ts` con registro/login, alta de ingresos en fechas/categorías distintas, filtros en `/payments` con resumen y limpieza, y `/stats` con totales, mejores periodos, gráfico, tabla, cambio de granularidad y estado vacío de un rango sin datos. El job `e2e` existente ejecuta todos los archivos de `e2e/` sobre un stack limpio; no requiere cambios de workflow.
- **Calidad:** ejecutar ruff/mypy/pytest, oxlint/typecheck/vitest/build y Playwright; revisar logs SQL en desarrollo para confirmar el número constante de consultas.

### D9 — Documentación y versión

- Registrar en `docs/DECISIONS.md` D-037 (filtros de ingresos y contrato de estadísticas, porcentajes enteros, máximo 366 días y sin migración) y D-038 (UI de filtros/estadísticas, Recharts, tabla accesible e invalidación de `['stats']`).
- Actualizar `docs/ARCHITECTURE.md` (parámetro `sort` y responsabilidad del módulo `stats`), `docs/ROADMAP.md` (Etapa 4 cerrada), `README.md` (funcionalidades y estado; siguiente etapa 5) y `CHANGELOG.md` con la sección `0.4.0`.
- Subir la versión a `0.4.0` en `backend/pyproject.toml`, `backend/uv.lock`, `backend/app/__init__.py`, `frontend/package.json`, `frontend/package-lock.json` y `frontend/src/shared/version.ts`.

## Risks / Trade-offs

- **Recharts aumenta el bundle y puede requerir ajustes con React 19** → instalar la versión estable compatible, importar solo los componentes usados y verificar build/E2E; si una versión concreta falla, fijar la última compatible en `package.json` y documentar el motivo.
- **Recharts en jsdom no tiene tamaño/ResizeObserver** → en pruebas unitarias mockear el componente o contenedor y dejar la verificación visual/real en Playwright; la tabla accesible sigue cubriendo los datos en Vitest.
- **Redondeo de porcentajes por fila no suma exactamente 100 %** → es el comportamiento definido y probado; se informa cada porcentaje con half-up entero, sin ajustar la última fila.
- **Fechas y zona horaria en el navegador** → prohibir `new Date('YYYY-MM-DD')` para cálculos de calendario y centralizar helpers puros con pruebas en cambios de mes, año bisiesto y UTC vs `America/Lima`.
- **`ILIKE` sin índice trigram y orden por monto** → aceptable para datos personales y paginación de 20; se mantiene el rango máximo de 366 días solo en estadísticas. Si el volumen creciera se evaluaría un índice o búsqueda full-text en otra migración.
- **Prueba de consultas N+1 frágil ante queries auxiliares** → comparar el conteo entre escenarios con pocos y muchos datos (mismo número) en lugar de fijar un valor absoluto, y contar solo sentencias `SELECT` durante la petición.
- **Cambios sin commitear en login/perfil** → no incluirlos en los commits de la Etapa 4 ni revertirlos; verificar el diff antes de cada commit.

## Migration Plan

No hay migración de base de datos: los parámetros nuevos de `GET /payments` son opcionales y `stats` es de solo lectura. Despliegue:

1. Backend con validaciones, agregados y endpoint `/stats/overview` (compatible hacia atrás).
2. Frontend con filtros, ruta `/stats`, Recharts y versiones `0.4.0`.
3. Documentación, decisiones y changelog.

Rollback: revertir los cambios de código y la versión; no hay datos ni esquema que revertir. Las respuestas actuales de `/payments` sin parámetros se conservan.
