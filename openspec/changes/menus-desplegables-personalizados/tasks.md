# Tasks

## 1. Componente reutilizable de menú desplegable

- [x] 1.1 Crear `frontend/src/shared/ui/SelectMenu.tsx` como componente controlado de selección única con panel propio, patrón ARIA `combobox`/`listbox`/`option`, etiqueta asociada por `id`, estados deshabilitado/inválido, navegación completa por teclado, cierre por Escape/Tab/clic fuera, scroll de la opción activa y estilos esmeralda/slate con check en la opción seleccionada; verificar que `npm run typecheck` y `npm run lint` no reportan errores nuevos.
- [x] 1.2 Crear `frontend/src/shared/ui/SelectMenu.test.tsx` con pruebas de apertura y selección con clic, teclado (flechas, Inicio/Fin, Enter/Espacio, Escape y Tab), cierre al pulsar fuera, control deshabilitado, estado inválido, atributos ARIA, marca de opción seleccionada y desplazamiento de la opción activa; ejecutar `npx vitest run src/shared/ui/SelectMenu.test.tsx` y confirmar que todas pasan.

## 2. Integración en Perfil

- [x] 2.1 Sustituir los cuatro `<select>` de `frontend/src/features/profile/ProfilePage.tsx` («Oficio», «Moneda», «Zona horaria» e «Idioma») por `SelectMenu` integrado con `Controller` de React Hook Form, conservando opciones, orden, opciones de respaldo, estados de carga deshabilitados, errores de validación y la aparición de «Detalle del oficio» al elegir «Otro»; verificar con `npm run typecheck` y con las pruebas de Perfil.
- [x] 2.2 Actualizar `frontend/src/features/profile/ProfilePage.test.tsx` para interactuar con los nuevos menús (abrir el combobox y elegir la opción) manteniendo las aserciones del payload de `PATCH /api/v1/profile` y de validación de «Otro»; ejecutar `npx vitest run src/features/profile/ProfilePage.test.tsx` y confirmar que todas pasan.

## 3. Integración en Ingresos y E2E

- [x] 3.1 Sustituir el `<select>` de «Categoría» en `frontend/src/features/payments/PaymentForm.tsx` por `SelectMenu` con `Controller`, conservando «Sin categoría», las categorías activas y la categoría inactiva actual con sufijo «(desactivada)»; actualizar `frontend/src/features/payments/PaymentsPage.test.tsx` para elegir categorías en el formulario y confirmar que las pruebas del formulario pasan.
- [x] 3.2 Sustituir los `<select>` de «Categoría» y «Orden» en `frontend/src/features/payments/PaymentsPage.tsx` por `SelectMenu` controlado por `draft`, conservando «Todas las categorías», las categorías inactivas con sufijo, las cuatro opciones de orden, el restablecimiento al limpiar filtros y la aplicación de filtros; actualizar las pruebas de filtros de `PaymentsPage.test.tsx` y ejecutar `npx vitest run src/features/payments/PaymentsPage.test.tsx` con resultado exitoso.
- [x] 3.3 Actualizar `frontend/e2e/etapa-3.spec.ts` y `frontend/e2e/etapa-4.spec.ts` para reemplazar `selectOption` por la interacción con el menú personalizado (abrir el combobox y pulsar la opción), e incluir al menos una comprobación de selección por teclado; verificar que Playwright lista y compila las pruebas con `npx playwright test --list`.

## 4. Cobertura global y verificación de calidad

- [x] 4.1 Confirmar con una búsqueda en `frontend/src` que no queda ningún `<select>` nativo en la aplicación y que todos los controles de selección usan `SelectMenu`; verificar también que no se añadieron dependencias en `frontend/package.json`.
- [x] 4.2 Ejecutar las verificaciones de frontend (`npm run lint`, `npm run typecheck`, `npm test`, `npm run build`) y confirmar que pasan sin errores nuevos (se admiten los warnings preexistentes de `apiMock.tsx` y del tamaño de chunk de Recharts).

## 5. Versión `0.4.1`, documentación y verificación final

- [x] 5.1 Actualizar la versión a `0.4.1` en `backend/app/__init__.py`, `backend/pyproject.toml`, `backend/uv.lock`, `backend/tests/test_health.py`, `frontend/package.json`, `frontend/package-lock.json` y `frontend/src/shared/version.ts`; verificar `uv lock --check` y que las pruebas de salud del backend pasan.
- [x] 5.2 Actualizar `CHANGELOG.md`, `README.md`, `docs/ROADMAP.md`, `docs/ARCHITECTURE.md` y `docs/DECISIONS.md` (nueva D-039 sobre `SelectMenu` y la sustitución de selects nativos) para reflejar `0.4.1` y el nuevo componente; revisar que no quede la versión `0.4.0` como actual fuera de registros históricos con una búsqueda en los archivos de versión y documentación.
- [x] 5.3 Ejecutar las verificaciones de backend (`ruff check`, `ruff format --check`, `mypy app tests`, `pytest -q`) con el entorno del proyecto y confirmar que todas pasan.
- [x] 5.4 Ejecutar la suite E2E completa contra un stack limpio de Docker Compose (`npm run test:e2e` en `frontend/`) y confirmar que `etapa-3.spec.ts` y `etapa-4.spec.ts` pasan con los menús personalizados; limpiar el stack de prueba y restaurar el stack local al terminar.

## Workflow follow-up

- Revisar el plan con el usuario y, solo tras su autorización, iniciar la implementación con el flujo de apply.
- Tras completar la implementación y la verificación, archivar el cambio OpenSpec y sincronizar la nueva spec `form-controls` con las specs principales.
- Hacer commit conventional en español y push a `main` solo cuando el usuario lo autorice.
