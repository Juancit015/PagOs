# Tasks

## 1. Barra lateral: marca con favicon y foto de perfil

- [x] 1.1 En `frontend/src/app/AppLayout.tsx`, sustituir la letra «P» del estado colapsado por una imagen del favicon público `/favicon-32x32.png` con `alt="PagOs"`, conservando el logotipo completo al expandir y el botón «Abrir menú lateral»; ampliar `frontend/src/App.test.tsx` para comprobar al colapsar que el `aside` contiene la imagen con `src="/favicon-32x32.png"` y que al expandir desaparece; verificar con `npm run typecheck`, `npm run lint` y `npm test -- src/App.test.tsx`.
- [x] 1.2 Mostrar en el bloque de usuario de `AppLayout.tsx` la foto de perfil cuando `profile.has_avatar` sea verdadero reutilizando `avatarUrl` de `features/profile/api.ts`, con la inicial como respaldo y `onError` que vuelva a la inicial (reiniciando el fallo cuando cambie la URL); añadir pruebas en `frontend/src/App.test.tsx` para usuario con foto (imagen con `src` versionado por `updated_at` y sin inicial), sin foto (inicial visible) y error de carga (vuelve la inicial); verificar con `npm run typecheck` y `npm test -- src/App.test.tsx`.
- [x] 1.3 Ampliar la prueba de avatar de `frontend/src/features/profile/ProfilePage.test.tsx` para comprobar que tras subir la foto la barra lateral muestra la nueva imagen con la versión actualizada y tras quitarla vuelve a la inicial sin recargar; verificar con `npm test -- src/features/profile/ProfilePage.test.tsx`.

## 2. Dashboard: saludo con emoji y una sola acción

- [x] 2.1 En `frontend/src/features/dashboard/DashboardPage.tsx`, cambiar el saludo a `Hola, {display_name} 👋` y retirar el enlace «Registrar ingreso» del estado vacío de actividad reciente, conservando el único enlace del encabezado hacia `/payments?nuevo=1` y el texto informativo del estado vacío; actualizar `DashboardPage.test.tsx` y `App.test.tsx` para el nombre accesible con emoji y comprobar que en el estado vacío existe exactamente un enlace «Registrar ingreso» (el del encabezado) y ninguno dentro de actividad reciente; verificar con `npm run typecheck`, `npm run lint` y `npm test -- src/features/dashboard/DashboardPage.test.tsx src/App.test.tsx`.

## 3. Ingresos: botón único y acceso a Categorías

- [x] 3.1 En `frontend/src/features/payments/PaymentsPage.tsx`, retirar el botón «Registrar ingreso» del estado vacío del listado, conservando el botón único del encabezado y el botón «Categorías» con su panel; ampliar `PaymentsPage.test.tsx` para comprobar que con la lista vacía hay un único botón «Registrar ingreso» que abre el formulario y que «Categorías» cambia `aria-expanded` y abre/cierra el panel; verificar con `npm run typecheck`, `npm run lint` y `npm test -- src/features/payments/PaymentsPage.test.tsx`.

## 4. Prueba E2E ajustada

- [x] 4.1 Actualizar `frontend/e2e/etapa-3.spec.ts` para el encabezado `Hola, {nombre} 👋` y comprobar que el flujo sigue encontrando un único enlace «Registrar ingreso» en Inicio y en Ingresos; verificar la sintaxis con `npm run typecheck` y `npm run lint` (la ejecución completa se hace en la verificación integral).

## 5. Versión 0.3.1, documentación y decisiones

- [x] 5.1 Subir la versión a `0.3.1` en `backend/app/__init__.py`, `backend/pyproject.toml`, `backend/uv.lock` (con `uv lock`), `backend/tests/test_health.py`, `frontend/package.json`, `frontend/package-lock.json` y `frontend/src/shared/version.ts`; verificar con `uv run pytest tests/test_health.py -q`, `npm run typecheck` y una búsqueda de `0.3.0` que solo quede en registros históricos.
- [x] 5.2 Actualizar `CHANGELOG.md` con la sección `[0.3.1] - 2026-12-27`, `README.md` (estado y versión `0.3.1`, `5` funcionalidades y health esperado), `docs/ROADMAP.md` (nota de ajustes publicados con `0.3.1` en la Etapa 3) y `docs/DECISIONS.md` con D-036 (favicon en menú colapsado, avatar en barra lateral, una acción principal por pantalla y saludo con emoji); verificar que las referencias a `0.3.0` solo aparezcan como historial de la etapa.

## 6. Verificación integral y publicación

- [x] 6.1 Ejecutar en `backend/` `uv run ruff check .`, `uv run ruff format --check .`, `uv run mypy app tests` y `uv run pytest -q`; verificar en `frontend/` `npm run lint`, `npm run typecheck`, `npm test` y `npm run build`.
- [x] 6.2 Verificar el flujo real en navegador con el stack levantado (`docker compose up -d`): colapsar el menú muestra el favicon, subir una foto se refleja junto a «Salir», el saludo muestra `👋`, hay un solo «Registrar ingreso» en Inicio e Ingresos, Categorías sigue funcionando y `/api/v1/health` responde `version: "0.3.1"`.
- [x] 6.3 Ejecutar `npm run test:e2e` contra un stack Compose limpio (`-p pagos-e2e`) y comprobar que el flujo registro → login → ingreso → dashboard pasa con los ajustes; apagar y limpiar el stack desechable al terminar.
- [ ] 6.4 Revisar `git status` y `git diff` (sin secretos ni archivos temporales), hacer commit conventional en español, push a `main` y comprobar en GitHub Actions que los jobs Backend, Frontend y E2E terminan en verde.

## Workflow follow-up

- Archivar el cambio `ajustes-ui-usabilidad` con OpenSpec cuando la implementación esté verificada y la CI en verde, publicando las especificaciones delta en `openspec/specs/`.
- Confirmar que `main` queda con CI verde y la versión `0.3.1` publicada.
