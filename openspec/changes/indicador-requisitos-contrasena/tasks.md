# Tasks

## 1. Política de contraseñas y checklist en frontend

- [x] 1.1 Crear `frontend/src/features/auth/passwordPolicy.ts` con las constantes de longitud (8 y 128), los predicados de mayúscula/minúscula/número, `evaluatePasswordRequirements(password, confirmation)` y el validador de contraseña nueva con mensajes en español; añadir pruebas unitarias en `passwordPolicy.test.ts` que cubran estado vacío, cada requisito por separado, confirmación vacía/coincidente/distinta, límite 128 y contraseña válida; verificar con `npm test -- src/features/auth/passwordPolicy.test.ts`.
- [x] 1.2 Crear `frontend/src/shared/ui/PasswordRequirements.tsx` como componente presentacional con lista accesible, check visual para cumplidos, indicador pendiente y estado textual accesible, sin depender solo del color; añadir `PasswordRequirements.test.tsx` que compruebe orden, estados pendiente/cumplido y texto accesible; verificar con `npm test -- src/shared/ui/PasswordRequirements.test.tsx`.

## 2. Integración en Registro y Perfil

- [x] 2.1 Integrar la política y la checklist en `frontend/src/features/auth/RegisterPage.tsx`: validar complejidad en Zod con el validador compartido, mostrar la lista bajo «Contraseña» con el último requisito de confirmación y asociarla mediante `aria-describedby`; ampliar `frontend/src/features/auth/auth.test.tsx` para cubrir checklist inicial, actualización al escribir, confirmación y bloqueo de envíos inválidos sin petición; verificar con `npm run typecheck`, `npm run lint` y `npm test -- src/features/auth/auth.test.tsx`.
- [x] 2.2 Integrar la política y la checklist en `frontend/src/features/profile/ProfilePage.tsx` para el campo «Nueva contraseña», usando `useWatch` y conservando los mensajes actuales de confirmación; ampliar `frontend/src/features/profile/ProfilePage.test.tsx` para cubrir requisitos en tiempo real, confirmación y bloqueo de envíos inválidos, además del cambio válido; verificar con `npm run typecheck`, `npm run lint` y `npm test -- src/features/profile/ProfilePage.test.tsx`.

## 3. Validación equivalente en backend

- [x] 3.1 Actualizar `_validate_new_password` en `backend/app/modules/auth/schemas.py` para exigir 8–128 caracteres, mayúscula, minúscula y número con mensajes específicos, manteniendo `LoginRequest` sin reglas de complejidad; ampliar `backend/tests/test_auth.py` con casos de registro y cambio de contraseña para cada regla incumplida, contraseña válida y login de una cuenta existente con contraseña anterior sin complejidad; verificar con `uv run ruff check .`, `uv run ruff format --check .`, `uv run mypy app tests` y `uv run pytest tests/test_auth.py -q`.

## 4. Pruebas E2E

- [x] 4.1 Actualizar `frontend/e2e/etapa-3.spec.ts` para comprobar que la checklist de requisitos se marca como cumplida al completar el registro con una contraseña válida; revisar que los flujos E2E existentes sigan usando contraseñas que cumplan la política; verificar sintaxis con `npm run typecheck` y `npm run lint`.

## 5. Versión 0.4.2 y documentación

- [x] 5.1 Subir la versión a `0.4.2` en `backend/app/__init__.py`, `backend/pyproject.toml`, `backend/uv.lock` (con `uv lock`), `backend/tests/test_health.py`, `frontend/package.json`, `frontend/package-lock.json` y `frontend/src/shared/version.ts`; verificar con `uv run pytest tests/test_health.py -q`, `npm run typecheck` y una búsqueda de `0.4.1` que solo quede en registros históricos.
- [x] 5.2 Actualizar `docs/SPEC.md` con la política de contraseñas y la checklist de requisitos, `CHANGELOG.md` con `[0.4.2] - 2026-12-30`, `README.md` con la versión y el estado actualizados, `docs/ROADMAP.md` con la nota de la iteración y `docs/DECISIONS.md` con D-040 (complejidad sin símbolo, checklist en registro/perfil y login sin cambios); verificar que las referencias a versiones anteriores solo aparezcan como historial.

## 6. Verificación integral y publicación

- [x] 6.1 Ejecutar en `backend/` `uv run ruff check .`, `uv run ruff format --check .`, `uv run mypy app tests` y `uv run pytest -q`; verificar en `frontend/` `npm run lint`, `npm run typecheck`, `npm test` y `npm run build`.
- [x] 6.2 Verificar el flujo real en navegador con el stack levantado: en `/register` la checklist cambia a cumplida al escribir `ClaveSegura123` y confirmar, un envío con contraseña sin mayúscula/minúscula/número se bloquea con mensaje, y en `/profile` el cambio de contraseña exige y refleja los mismos requisitos; comprobar `/api/v1/health` con versión `0.4.2`.
- [x] 6.3 Ejecutar `npm run test:e2e` contra un stack Compose limpio (`-p pagos-e2e`) y comprobar el flujo de registro con checklist; apagar y limpiar el stack desechable al terminar.
- [x] 6.4 Revisar `git status` y `git diff` (sin secretos ni archivos temporales), hacer commit conventional en español, push a `main` y comprobar que los jobs Backend, Frontend y E2E terminan en verde.

## Workflow follow-up

- Archivar el cambio `indicador-requisitos-contrasena` con OpenSpec cuando la implementación esté verificada y la CI en verde, publicando la especificación delta en `openspec/specs/password-security/spec.md`.
- Confirmar que `main` queda con CI verde y la versión `0.4.2` publicada.
