# Proposal

## Why

PagOs ya permite registrar ingresos y ver el mes en curso, pero el usuario no puede acotar su historial ni entender su evolución: no hay filtros por fecha, categoría o texto, ni una vista de estadísticas con mejores periodos, serie temporal, desglose por categoría y comparación con el periodo anterior. La Etapa 4 cierra esa brecha y deja el cálculo de estadísticas en el backend, reutilizable por la UI y, más adelante, por las herramientas de PAGOs AI.

## What Changes

- **Backend — filtros y orden de ingresos:** `GET /api/v1/payments` acepta parámetros opcionales `from`, `to`, `category_id`, `q` y `sort` (`date_desc` por defecto, `date_asc`, `amount_desc`, `amount_asc`). Los filtros se combinan con Y, afectan a `items` y `total` y se validan con 422; `other_currency_count` sigue siendo el total histórico en otras monedas. Sin parámetros, el comportamiento actual se conserva.
- **Backend — estadísticas:** nuevo módulo `stats` con `GET /api/v1/stats/overview?from&to&granularity=day|week|month`. Por defecto usa el mes calendario actual en la zona horaria del perfil; calcula con aritmética entera y redondeo half-up los totales, días transcurridos, promedio diario, mejor día, mejor semana ISO y mejor mes (empates: el más reciente; semanas y meses recortados al periodo), serie temporal con buckets contiguos (incluidos ceros), desglose por categoría con porcentajes e «Sin categoría», comparación con el periodo inmediatamente anterior de igual duración (porcentaje `null` si el anterior es 0) y `other_currency_count`. Solo usa la moneda actual del perfil, aísla por usuario y no añade tablas ni migraciones.
- **Frontend — Ingresos con filtros:** la página `/payments` añade una barra de filtros (Desde, Hasta, Categoría —incluidas las inactivas propias—, Buscar en descripción y Orden) con «Aplicar filtros» y «Limpiar filtros», resumen de filtros activos, estado vacío específico y reinicio a la primera página al filtrar u ordenar. «Historial» sigue siendo la misma página sin filtros activos. Se conserva una única acción principal «Registrar ingreso» y el panel «Categorías».
- **Frontend — Estadísticas:** nueva ruta protegida `/stats` y entrada «Estadísticas» en el menú lateral. Incluye selector de periodo (Este mes por defecto, Mes pasado, Últimos 30 días, Este año y Personalizado), selector de granularidad (Día, Semana, Mes), tarjetas de totales, mejores periodos, comparación con el periodo anterior, gráfico de la serie temporal con Recharts y tabla accesible equivalente, desglose por categoría, aviso de otra moneda y estados de carga, vacío y error. Las mutaciones de ingresos y categorías invalidan también las estadísticas.
- **Calidad, E2E y cierre:** pruebas backend de filtros, agregaciones, empates, semanas ISO parciales, comparaciones, redondeo, moneda, zona horaria, aislamiento y consultas constantes (sin N+1); pruebas de UI y de utilidades; nuevo E2E Playwright de filtros y estadísticas; documentación (`CHANGELOG.md`, `README.md`, `docs/ROADMAP.md`, `docs/DECISIONS.md`, `docs/ARCHITECTURE.md`) y versión `0.4.0`.

**Fuera de alcance:** importación CSV/XLSX, IA, exportación, filtros guardados o en URL, conversión de monedas, gráficos adicionales por categoría distintos del desglose, paginación de series y cambios en los contratos existentes del dashboard, auth o perfil.

## Capabilities

### New Capabilities

- `stats`: cálculo en el backend de totales, mejores periodos, serie temporal, desglose por categoría y comparación con el periodo anterior, y su presentación en la página `/stats` con selector de periodo y granularidad.

### Modified Capabilities

- `payments`: el listado paginado añade filtros combinables (fechas, categoría y texto), orden configurable y la barra de filtros correspondiente en `/payments`, conservando la paginación y el aviso de otra moneda.

## Impact

- **Backend:** cambios en `app/modules/payments/` (`repository.py`, `service.py`, `router.py`), nuevo módulo `app/modules/stats/` (`schemas.py`, `service.py`, `router.py`) registrado en `app/api/router.py`, y extracción de `round_half_up_div` a `app/core/money.py` manteniendo el reexport en `dashboard.service`. Sin cambios de modelo de datos ni migración Alembic.
- **Frontend:** cambios en `features/payments/` (`api.ts`, `PaymentsPage.tsx` y pruebas), `features/categories/CategoriesPanel.tsx` (invalidación de estadísticas), nuevo `features/stats/` (`api.ts`, `StatsPage.tsx`, componentes y pruebas), `app/router.tsx`, `app/AppLayout.tsx`, `app/icons.tsx`, `shared/types.ts`, `shared/format.ts` y `test/apiMock.tsx`. Nueva dependencia de ejecución `recharts` (única, justificada por la arquitectura y el roadmap) y su entrada en `package-lock.json`.
- **Pruebas y CI:** nuevos `backend/tests/test_stats.py`, ampliación de `test_payments.py`, `StatsPage.test.tsx`, ampliación de `PaymentsPage.test.tsx`, `App.test.tsx` y `format.test.ts`, y `frontend/e2e/etapa-4.spec.ts`. El job E2E existente ejecuta todas las pruebas de `e2e/`; no requiere cambios de flujo de trabajo.
- **Documentación y versión:** `CHANGELOG.md`, `README.md`, `docs/ROADMAP.md`, `docs/DECISIONS.md` (nuevas decisiones), `docs/ARCHITECTURE.md` y versión `0.4.0` en backend, frontend y health.
