# Proposal

## Why

Los controles `<select>` nativos de PagOs (por ejemplo, «Oficio», «Moneda», «Categoría» y «Orden») abren el menú del sistema operativo, cuya apariencia cambia según el navegador y el equipo y se percibe anticuada frente al resto de la interfaz. El usuario pidió menús desplegables personalizados y consistentes a nivel global.

## What Changes

- **Componente reutilizable de menú desplegable:** nuevo control de selección única con apariencia propia (tarjeta, borde, estados hover/focus/seleccionado, check en la opción activa) coherente con la paleta esmeralda/slate de PagOs, sin usar el popup nativo del sistema operativo.
- **Cobertura global de `<select>`:** sustituir todos los `<select>` actuales de la aplicación por el nuevo componente:
  - Perfil: «Oficio», «Moneda», «Zona horaria» e «Idioma».
  - Ingresos: «Categoría» del formulario de registro/edición y «Categoría» y «Orden» de la barra de filtros.
- **Accesibilidad equivalente o superior:** patrón ARIA de combobox de selección única (`combobox` + `listbox` + `option`), asociación con la etiqueta, navegación completa por teclado (flechas, Inicio/Fin, Enter/Espacio, Escape, Tab), cierre al pulsar fuera, estados deshabilitado e inválido y foco visible.
- **Sin cambios funcionales:** mismos valores, opciones, orden, etiquetas, placeholders, validaciones y envíos a la API; se conservan las opciones especiales (categoría inactiva actual en edición y categorías inactivas en filtros) y la carga diferida de catálogos.
- **Pruebas y cierre de iteración:** pruebas unitarias del componente, actualización de pruebas de Perfil e Ingresos y de los E2E que usan `selectOption`; actualización de versión a `0.4.1`, `CHANGELOG.md`, `README.md`, `docs/ROADMAP.md`, `docs/DECISIONS.md` y documentación de arquitectura si corresponde.

No hay cambios en la API, la base de datos, las reglas de negocio ni nuevas dependencias de ejecución.

## Capabilities

### New Capabilities

- `form-controls`: comportamiento accesible, visual y de interacción de los controles de formulario reutilizables, en particular el menú desplegable personalizado de selección única que sustituye a los `<select>` nativos y su uso en Perfil e Ingresos.

### Modified Capabilities

<!-- Ninguna: payments conserva el mismo comportamiento de filtros, opciones y envío; el cambio es de control de interfaz y queda cubierto por form-controls. -->

## Impact

- Frontend: nuevo `frontend/src/shared/ui/SelectMenu.tsx` (y pruebas), integración en `frontend/src/features/profile/ProfilePage.tsx`, `frontend/src/features/payments/PaymentForm.tsx` y `frontend/src/features/payments/PaymentsPage.tsx`; pruebas de Perfil e Ingresos y E2E `frontend/e2e/etapa-3.spec.ts` y `frontend/e2e/etapa-4.spec.ts`.
- Dependencias: ninguna nueva; se implementa con React, TypeScript y Tailwind CSS existentes.
- Documentación y versión: `CHANGELOG.md`, `README.md`, `docs/ROADMAP.md`, `docs/DECISIONS.md`, `docs/ARCHITECTURE.md` (si aplica), `backend/app/__init__.py`, `backend/pyproject.toml`, `backend/uv.lock`, `backend/tests/test_health.py`, `frontend/package.json`, `frontend/package-lock.json` y `frontend/src/shared/version.ts` para cerrar `0.4.1`.
- Backend: sin cambios funcionales; solo cadena de versión y prueba de salud.
