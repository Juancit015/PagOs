# Tasks

## 1. Backend: base de dinero y filtros de ingresos

- [x] 1.1 Extraer `round_half_up_div` a `backend/app/core/money.py`, reexportarla desde `dashboard/service.py` y añadir el helper de redondeo con signo si lo usa `stats`; verificar con `uv run pytest tests/test_dashboard.py` y `uv run mypy app`.
- [x] 1.2 Ampliar `payments/repository.py`, `service.py`, `schemas.py` y `router.py` con `from`, `to`, `category_id`, `q`, `sort`, validaciones `invalid_date_range`/`invalid_query`/`invalid_sort`, filtro `ILIKE` escapado, condiciones compartidas para listado y conteo y orden determinista; verificar con `uv run ruff check .` y los nuevos casos de `tests/test_payments.py`.
- [x] 1.3 Añadir en `backend/tests/test_payments.py` pruebas de rango inclusivo, límites abiertos, fechas inválidas, categoría inactiva/ajena/inexistente/mal formada, `q` con mayúsculas/espacios/`%`/`_`/`\`/`NULL`/201 caracteres, combinación de filtros, paginación filtrada, `sort` y desempates, y `other_currency_count` sin filtrar; verificar con `uv run pytest tests/test_payments.py`.
- [x] 1.4 Actualizar en `docs/ARCHITECTURE.md` la fila de Pagos con el parámetro `sort` y el comportamiento de filtros; verificar que coincide con el router y revisar `git diff -- docs/ARCHITECTURE.md`.

## 2. Backend: módulo de estadísticas

- [x] 2.1 Añadir en `payments/repository.py` y `payments/service.py` las consultas agregadas `daily_totals` (agrupada por día) y `categories_breakdown` (con `LEFT JOIN categories`), sin consultar el repositorio desde otro módulo; verificar con `uv run mypy app` y cobertura en las tareas 2.2–2.4.
- [x] 2.2 Crear `backend/app/modules/stats/` (`schemas.py`, `service.py`, `router.py`), registrarlo en `app/api/router.py` con `GET /api/v1/stats/overview`, implementar validación de `from`/`to`/`granularity`, periodo por defecto en la zona horaria del perfil, totales, días transcurridos, promedio diario y reloj `_utcnow()` parcheable; verificar con `uv run pytest tests/test_stats.py -k "periodo or totales or promedio or validacion"` y `uv run mypy app`.
- [x] 2.3 Implementar en `stats/service.py` los buckets contiguos por día/semana ISO/mes, la serie con ceros, los mejores día/semana/mes con empates al más reciente y recorte al periodo, el desglose por categoría con «Sin categoría» y porcentajes half-up enteros, y la comparación con el periodo anterior de igual duración; verificar con las pruebas correspondientes de `backend/tests/test_stats.py`.
- [x] 2.4 Añadir en `backend/tests/test_stats.py` pruebas de límite UTC/zona horaria, cambio de moneda, aislamiento entre usuarios, inactivas, diferentes granularidades, bordes de semana/mes/año bisiesto y conteo constante de sentencias SQL con un listener de SQLAlchemy comparando pocos y muchos datos; verificar con `uv run pytest tests/test_stats.py`.
- [x] 2.5 Documentar en `docs/DECISIONS.md` la decisión D-037 (filtros de ingresos, contrato `/stats/overview`, porcentajes enteros, máximo 366 días y ausencia de migración) y actualizar en `docs/ARCHITECTURE.md` la responsabilidad y propiedad de datos del módulo `stats`; verificar con `openspec validate "etapa-4-historial-estadisticas"`.

## 3. Frontend: filtros en Ingresos

- [x] 3.1 Ampliar `frontend/src/shared/types.ts` y `features/payments/api.ts` con el tipo de orden y los parámetros `from`, `to`, `categoryId`, `q`, `sort`, construyendo la query solo con filtros activos y omitiendo `sort` cuando sea `date_desc`; verificar con `npm run typecheck`.
- [x] 3.2 Implementar en `PaymentsPage.tsx` la barra de filtros (Desde, Hasta, Categoría con `include_inactive=true`, Buscar en descripción, Orden), estado borrador/aplicado, «Aplicar filtros», «Limpiar filtros», validación cliente de fechas, reinicio de paginación a 0, clave de query con filtros/moneda/offset, resumen de filtros activos y estados vacíos diferenciados; verificar con pruebas de UI en `PaymentsPage.test.tsx`.
- [x] 3.3 Añadir en `frontend/src/features/payments/PaymentsPage.test.tsx` casos de aplicar filtros y comprobar parámetros/offset, limpiar filtros, rango inválido sin llamada a la API, resumen, categoría propia inactiva en el selector y estado vacío con filtros y botón «Limpiar filtros»; verificar con `npm test -- PaymentsPage.test.tsx` y `npm run typecheck`.

## 4. Frontend: página de Estadísticas

- [x] 4.1 Instalar `recharts` en `frontend` como dependencia de ejecución y actualizar `package-lock.json`; verificar con `npm ls recharts` y `npm run build`.
- [x] 4.2 Ampliar `frontend/src/shared/types.ts` con el contrato de estadísticas y `shared/format.ts` con helpers puros de fechas ISO (sumar días, límites de mes/mes anterior/año, últimos 30 días), formato de porcentajes en centésimas y dinero firmado; añadir pruebas en `format.test.ts` incluyendo cambios de mes/año bisiesto y verificar con `npm test -- format.test.ts`.
- [x] 4.3 Crear `features/stats/api.ts` y `StatsPage.tsx` con selector de periodo (Este mes, Mes pasado, Últimos 30 días, Este año, Personalizado), selector de granularidad, cálculo de rangos con la zona horaria del perfil, validación de rango personalizado, estados de carga/error/vacío, aviso de otra moneda y tarjetas de totales, mejores periodos, comparación y desglose por categoría; añadir `StatsPage.test.tsx` con Recharts sustituido por un stub en jsdom y verificar con `npm test -- StatsPage.test.tsx`.
- [x] 4.4 Integrar en `StatsPage.tsx` el gráfico Recharts de la serie temporal y el `<details>` «Ver datos de la serie» con tabla accesible (Periodo, Ingresos, Pagos), ocultando el gráfico y mostrando estado vacío si no hay ingresos en el periodo; verificar con pruebas de tabla/estado vacío en `StatsPage.test.tsx` y `npm run build`.
- [x] 4.5 Añadir la ruta protegida `/stats`, la entrada «Estadísticas» con icono en `AppLayout.tsx`/`icons.tsx`, y ampliar `App.test.tsx` para redirección sin sesión, acceso autenticado y enlace activo de menú; verificar con `npm test -- App.test.tsx`.
- [x] 4.6 Añadir la invalidación de `['stats']` en `PaymentsPage.tsx` y `CategoriesPanel.tsx`, actualizar `test/apiMock.tsx` con fixtures/rutas de estadísticas y añadir una prueba de integración de que crear/editar/eliminar ingresos o mutar categorías vuelve a consultar estadísticas; verificar con `npm test -- PaymentsPage.test.tsx StatsPage.test.tsx` y `npm run lint`.
- [x] 4.7 Registrar en `docs/DECISIONS.md` la decisión D-038 (UI de filtros y estadísticas, Recharts con tabla accesible e invalidación de `['stats']`); verificar con `openspec validate "etapa-4-historial-estadisticas"`.

## 5. E2E de la Etapa 4

- [x] 5.1 Crear `frontend/e2e/etapa-4.spec.ts` con registro/login, alta de ingresos en fechas y categorías distintas, filtrado en `/payments` con resumen y limpieza, navegación a `/stats`, comprobación de totales, mejores periodos, gráfico, tabla de serie, cambio de granularidad y estado vacío de un rango personalizado sin datos; verificar con `npm run lint` y `npm run typecheck`.
- [x] 5.2 Ejecutar el E2E contra un stack limpio (`docker compose stop`, `docker compose -p pagos-e2e up -d --build --force-recreate`, `npm run test:e2e`, bajar el stack de prueba y reactivar el local con `docker compose start` sin borrar `pgdata`) y verificar que `etapa-3.spec.ts` y `etapa-4.spec.ts` pasan.

## 6. Documentación, versión y verificación final

- [x] 6.1 Actualizar `README.md` (estado y funcionalidades de la versión `0.4.0`, siguiente etapa 5), `docs/ROADMAP.md` (Etapa 4 cerrada con versión `0.4.0`) y `CHANGELOG.md` (sección `0.4.0` con filtros, estadísticas, pruebas y decisiones); verificar que las tres referencias coinciden y que no se atribuyen cambios de login/perfil fuera de alcance.
- [x] 6.2 Subir la versión a `0.4.0` en `backend/pyproject.toml`, `backend/uv.lock`, `backend/app/__init__.py`, `frontend/package.json`, `frontend/package-lock.json` y `frontend/src/shared/version.ts`; verificar con búsqueda de `0.3.1` en esos archivos, `uv lock --check`, `pytest tests/test_health.py` y `npm run typecheck`.
- [x] 6.3 Ejecutar la verificación completa: en `backend` `uv run ruff check .`, `uv run ruff format --check .`, `uv run mypy app tests` y `uv run pytest`; en `frontend` `npm run lint`, `npm run typecheck`, `npm test` y `npm run build`; verificar que todo pasa y que `git status` no mezcla los cambios pendientes de login/perfil con el diff de la etapa.

## Workflow follow-up

- Revisar con el usuario el resultado del apply antes de archivar el cambio.
- Archivar `etapa-4-historial-estadisticas` con OpenSpec y sincronizar las specs `payments` y `stats` cuando la implementación esté completa y verificada.
- Commit y publicación de la versión `0.4.0` sin incluir los ajustes visuales pendientes de login/perfil si siguen sin cerrar.
