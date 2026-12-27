# Proposal

## Why

PagOs ya permite crear una cuenta, iniciar sesión y personalizar el perfil, pero todavía no resuelve el corazón del producto: registrar ingresos y ver el mes reflejado. Esta etapa entrega el primer valor completo de punta a punta —registrar un ingreso en segundos y verlo en el dashboard— y deja la base de datos y las métricas listas para historial, estadísticas, importación e IA.

## What Changes

- **Backend — categorías:** nuevo módulo `categories` con tablas `categories` (categorías del sistema con `user_id NULL` y categorías propias), seed de las seis categorías del sistema, unicidad por nombre sin distinguir mayúsculas, y API para listar, crear, renombrar y eliminar categorías propias. Las categorías del sistema no se editan ni eliminan; las propias con ingresos asociados se desactivan y sin ingresos se eliminan.
- **Backend — ingresos:** nuevo módulo `payments` con tabla `payments`, validaciones de monto entero en céntimos, fecha no futura según la zona horaria del perfil, descripción opcional y categoría visible; la moneda se toma del perfil al crear y no cambia después. CRUD completo y listado paginado que solo muestra la moneda actual del perfil y avisa cuántos ingresos hay en otra moneda.
- **Backend — dashboard:** nuevo módulo `dashboard` con `GET /dashboard/summary` (mes actual opcional por parámetro) que calcula en servidor ingresos acumulados, cantidad, días transcurridos, promedio diario, proyección mensual solo para el mes en curso, últimos 5 ingresos y aviso de otra moneda, con las definiciones exactas de `docs/SPEC.md` §7.
- **Migración:** nueva revisión Alembic `0003_categories_payments` sobre `0002_username_usd` con tablas, restricciones, índices y seed de categorías del sistema.
- **Frontend — ingresos:** página `/payments` rotulada «Ingresos» (D-001) con acción «Registrar ingreso», formulario rápido (monto, fecha por defecto hoy en la zona del perfil, descripción y categoría), lista paginada de 20, edición, eliminación con confirmación y panel de gestión de categorías propias.
- **Frontend — dashboard:** la página inicial `/` deja de ser una bienvenida con etapas futuras y muestra el resumen del mes en tarjetas, la proyección etiquetada como estimación, la actividad reciente, el estado vacío con llamada a la acción y el aviso de ingresos en otra moneda. Al registrar, editar o eliminar un ingreso, las consultas se invalidan y el dashboard se actualiza sin recargar.
- **Navegación y utilidades:** enlace «Ingresos» en el menú lateral, tipos compartidos, formateo y parseo de dinero sin `float`, fechas locales sin desfase UTC y fecha de «hoy» en la zona horaria del perfil.
- **Calidad y cierre:** pruebas de servicios y API con casos límite de métricas, aislamiento y permisos; pruebas de UI; flujo E2E automatizado con Playwright contra Docker Compose en CI; documentación (`CHANGELOG.md`, `README.md`, `docs/ROADMAP.md`, `docs/DECISIONS.md`, `docs/ARCHITECTURE.md`) y versión `0.3.0`.

**Fuera de alcance de esta etapa:** filtros y orden del listado, estadísticas (`/stats`), importación CSV/XLSX, IA, conversión de monedas, gastos, editar/eliminar categorías del sistema, reactivar categorías desactivadas y exponer `import_id` en la API (la columna se crea preparada para la Etapa 5).

## Capabilities

### New Capabilities

- `categories`: catálogo de categorías de ingresos del sistema y propias por usuario, con visibilidad, unicidad, protección de las del sistema y regla de desactivar vs eliminar según tenga ingresos.
- `payments`: registro, edición, eliminación y listado paginado de ingresos del usuario en la moneda actual de su perfil, con validaciones de monto, fecha local, descripción y categoría, y aislamiento entre usuarios.
- `dashboard`: resumen mensual calculado en el backend con los ingresos del mes, promedio diario, proyección estimada, actividad reciente y aviso de ingresos en otra moneda, usando la zona horaria y moneda del perfil.

### Modified Capabilities

Ninguna: todas las capacidades de esta etapa son nuevas y no cambian requisitos existentes de cuentas, sesión ni perfil.

## Impact

- **Backend:** nuevos módulos `app/modules/categories`, `app/modules/payments` y `app/modules/dashboard` (`models`, `repository`, `service`, `schemas`, `router`), registro en `app/api/router.py` y `app/models_registry.py`, y migración `backend/alembic/versions/0003_categories_payments.py`. No se modifican endpoints existentes; los nuevos endpoints requieren sesión (401 sin cookie).
- **Datos:** se crean `categories` y `payments` con claves foráneas a `users`, `currencies` y `categories`; no se migran datos existentes de usuarios/perfiles. El seed de categorías del sistema se aplica en la migración. `payments.import_id` se crea nullable sin FK hasta que exista `imports` en la Etapa 5.
- **Frontend:** nuevos `features/payments` y `features/dashboard`, componentes compartidos de confirmación y formateo, cambios en `app/router.tsx`, `app/AppLayout.tsx`, `shared/types.ts` y tests. La ruta `/` conserva su URL y pasa a ser el dashboard; `/payments` es nueva y protegida.
- **Dependencias:** ninguna dependencia nueva de ejecución (se usa `zoneinfo`/`tzdata` ya presentes). Se añade `@playwright/test` como dependencia de desarrollo para el E2E y un job de CI que levanta Docker Compose.
- **Operación y documentación:** la migración se aplica al reiniciar el contenedor `backend`; se actualizan versión `0.3.0` (backend, frontend, health y README), `CHANGELOG.md`, `docs/ROADMAP.md`, `docs/DECISIONS.md` y `docs/ARCHITECTURE.md`.
