# Proposal

## Why

Quien ya lleva sus ingresos en una hoja de cálculo o en un CSV debe poder incorporarlos a PagOs sin digitarlos uno por uno, con control previo de errores y duplicados y sin riesgo de crear pagos a medias o dos veces. Es la siguiente etapa planificada del producto (`docs/ROADMAP.md`, Etapa 5) y debe funcionar de forma determinista, sin depender de la IA.

## What Changes

- **Módulo backend de importaciones:** nuevo módulo `backend/app/modules/imports/` con router, schemas, servicio, repositorio, parseo CSV/XLSX y validación por fila.
- **Persistencia:** migración Alembic con las tablas `imports` e `import_rows`, y adición de la FK `payments.import_id -> imports.id ON DELETE SET NULL` (hoy la columna existe sin FK). Sin almacenar el archivo original: solo nombre, hash SHA-256, metadatos, mapeo y filas normalizadas.
- **Carga y análisis:** `POST /api/v1/imports` multipart con límites (2 MB, 5 000 filas de datos, 50 columnas), `.csv` (UTF-8 con o sin BOM, respaldo `cp1252`) y `.xlsx` (solo primera hoja); rechazo de `.xls` y de contenido inválido. Detección automática de columnas por alias y mapeo manual mediante `PUT /api/v1/imports/{id}/mapping`.
- **Vista previa y reglas de negocio:** normalización y validación de fechas, montos en céntimos, descripción y categoría; detección de duplicados contra pagos existentes y dentro del archivo (omitidos por defecto, con opción explícita de importarlos); resumen y filas paginadas con número de fila y motivo de error o aviso.
- **Confirmación e historial:** `POST /api/v1/imports/{id}/confirm` transaccional e idempotente (segundo intento `409`), alta de pagos con `source=import` e `import_id`, expiración de borradores a las 24 h, descarte con `DELETE /api/v1/imports/{id}` e historial `GET /api/v1/imports` aislado por usuario autenticado.
- **Frontend `/imports`:** nueva ruta protegida y entrada en la navegación lateral; asistente paso a paso (subir archivo → mapear columnas → previsualizar → confirmar), resumen de resultados, historial, estados de carga/vacío/error y refresco de las vistas de ingresos, dashboard y estadísticas tras confirmar.
- **Dependencias acotadas:** añadir `openpyxl` al backend para leer `.xlsx`; el CSV se parsea con la biblioteca estándar. No se añade `pandas` en esta etapa.
- **Pruebas y documentación:** fixtures CSV UTF-8, CSV `cp1252` y XLSX; pruebas de API de parseo, mapeo, validaciones, duplicados, aislamiento, expiración y doble confirmación; pruebas de frontend y E2E del flujo de importación; actualización de versión y documentación del proyecto.

## Capabilities

### New Capabilities

- `imports`: importación determinista de ingresos desde CSV/XLSX con carga, mapeo de columnas, normalización, validación, vista previa, duplicados, confirmación transaccional idempotente, expiración, historial y experiencia de asistente en `/imports`.

### Modified Capabilities

- Ninguna. El alta de pagos importados reutiliza el contrato existente de ingresos (`source=import`, `import_id` y moneda del perfil) sin cambiar sus reglas manuales.

## Impact

- **Backend:** `backend/app/modules/imports/` (nuevo), `backend/app/models_registry.py`, `backend/app/api/router.py`, `backend/app/core/config.py` (límites de importación), `backend/app/modules/payments/models.py`, migración `backend/alembic/versions/0004_imports.py`, `backend/pyproject.toml` y `backend/uv.lock`.
- **Frontend:** `frontend/src/features/imports/` (nuevo), `frontend/src/app/router.tsx`, `frontend/src/app/AppLayout.tsx` e `icons.tsx`, `frontend/src/shared/api/client.ts`, `frontend/src/shared/types.ts`, utilidades de formato si hacen falta.
- **Pruebas:** `backend/tests/test_imports.py` y fixtures en `backend/tests/fixtures/imports/`, pruebas Vitest en `frontend/src/features/imports/`, E2E `frontend/e2e/etapa-5.spec.ts`.
- **Documentación y versión:** `docs/ARCHITECTURE.md`, `docs/DECISIONS.md`, `docs/ROADMAP.md`, `docs/SPEC.md`, `README.md`, `CHANGELOG.md` y cadenas de versión del proyecto.
