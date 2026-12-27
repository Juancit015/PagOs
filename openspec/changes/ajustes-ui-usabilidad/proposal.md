# Proposal

## Why

La interfaz publicada en `0.3.0` tiene tres fricciones de usabilidad detectadas al usarla: el menú lateral colapsado muestra una «P» dibujada en lugar de la marca real de la plataforma, la foto de perfil no se refleja en la barra lateral de sesión (solo en la página de Perfil) y algunas pantallas repiten botones que hacen lo mismo, lo que confunde sobre cuál pulsar. Además, el saludo del dashboard puede resultar más cercano con un emoji.

Esta iteración corrige esos puntos sin tocar la API ni la base de datos, como ajuste de calidad posterior a la Etapa 3.

## What Changes

- **Marca en el menú colapsado:** al cerrar el panel lateral izquierdo se muestra el favicon real de PagOs (`favicon-32x32.png`) en lugar de la letra «P» estilizada.
- **Foto de perfil en la barra lateral:** el bloque de usuario junto al botón «Salir» muestra la foto de perfil cuando existe (`has_avatar`), con la inicial como respaldo; se actualiza al subir o quitar la foto sin recargar la página.
- **Una sola acción clara por pantalla:**
  - En Inicio (`/`) se conserva un único enlace «Registrar ingreso» en el encabezado; el estado vacío de actividad reciente deja de repetir ese botón.
  - En Ingresos (`/payments`) se conserva un único botón «Registrar ingreso» en el encabezado; el estado vacío deja de repetirlo. El botón «Categorías» del encabezado se mantiene para abrir el panel de categorías.
- **Saludo cercano:** el encabezado del dashboard pasa a mostrar `Hola, {nombre} 👋`.
- **Cierre de versión `0.3.1`:** actualización de versión, `CHANGELOG.md`, `README.md`, `docs/ROADMAP.md` y registro de la decisión de diseño en `docs/DECISIONS.md`.

No hay cambios de contrato de API, esquema de base de datos ni dependencias nuevas.

## Capabilities

### New Capabilities

- `app-shell`: comportamiento de la marca PagOs y de la identidad del usuario en la barra lateral autenticada (icono con favicon al colapsar y foto de perfil con inicial de respaldo).

### Modified Capabilities

- `dashboard`: el saludo incluye el emoji de saludo y la pantalla conserva una única llamada a la acción «Registrar ingreso» en el encabezado, sin duplicarla en el estado vacío.
- `payments`: la pantalla de ingresos conserva una única llamada a la acción «Registrar ingreso» en el encabezado, sin duplicarla en el estado vacío, y mantiene el acceso al panel de categorías.

## Impact

- Frontend: `frontend/src/app/AppLayout.tsx`, `frontend/src/features/dashboard/DashboardPage.tsx`, `frontend/src/features/payments/PaymentsPage.tsx`, pruebas de layout, dashboard, ingresos y perfil, y fixtures de prueba si corresponde.
- Recursos estáticos: se reutiliza `frontend/public/favicon-32x32.png` ya existente; no se añaden imágenes.
- Documentación y versión: `CHANGELOG.md`, `README.md`, `docs/ROADMAP.md`, `docs/DECISIONS.md`, `backend/app/__init__.py`, `backend/pyproject.toml`, `backend/uv.lock`, `backend/tests/test_health.py`, `frontend/package.json`, `frontend/package-lock.json` y `frontend/src/shared/version.ts`.
- Backend: sin cambios funcionales; solo actualización de la cadena de versión y de la prueba de salud.
- E2E: el flujo existente de Playwright debe seguir pasando; se valorará comprobar el icono de marca y el saludo en la prueba.
