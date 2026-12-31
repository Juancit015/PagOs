# Design

## Context

Ver `proposal.md` para la motivación y `specs/password-security/spec.md` para el contrato observable. El estado actual relevante:

- `backend/app/modules/auth/schemas.py` centraliza `_validate_new_password` y la usa `RegisterRequest` y `ChangePasswordRequest`; `LoginRequest` solo comprueba longitud y credenciales. Por tanto, la política nueva se aplica en un único punto del backend sin tocar el login.
- `frontend/src/features/auth/RegisterPage.tsx` y `frontend/src/features/profile/ProfilePage.tsx` definen por separado sus esquemas Zod y solo validan longitud/confirmación. Ambos usan `PasswordInput` y React Hook Form; Perfil ya usa `useWatch` para otros campos.
- `ProfilePage` ya importa utilidades de `features/auth` (`changePassword`), así que compartir la lógica de contraseña en esa feature no crea dependencias cruzadas nuevas.
- El proyecto no tiene librería de iconos ni componentes de checklist; se usan SVG inline y utilidades Tailwind esmeralda/slate. No se requieren dependencias nuevas.
- La versión publicada es `0.4.1`; esta iteración se publicará como parche `0.4.2` manteniendo el patrón de documentación y decisiones del proyecto.

## Goals / Non-Goals

**Goals:**

- Una sola definición de las reglas de contraseña en frontend, reutilizada por registro y perfil, y una implementación equivalente en backend.
- Checklist reutilizable, accesible y actualizada en tiempo real sin peticiones ni estado global.
- Mantener los mensajes y payloads existentes, añadiendo mensajes claros para las nuevas reglas.
- Cubrir la política y la checklist con pruebas unitarias, de página, backend y E2E.

**Non-Goals:**

- No se modifica el login, la sesión, el rate limit, la base de datos ni los endpoints.
- No se invalidan contraseñas existentes ni se fuerza su cambio.
- No se exige símbolo ni se añade medidor de fortaleza, diccionario de contraseñas ni dependencia externa.
- No se añade un checklist al login porque allí se escribe una contraseña existente, no se crea una nueva.

## Decisions

### 1. Política compartida en frontend y espejo en backend

Se crea `frontend/src/features/auth/passwordPolicy.ts` con:

- `PASSWORD_MIN_LENGTH = 8` y `PASSWORD_MAX_LENGTH = 128`.
- Predicados de complejidad con `/[A-Z]/`, `/[a-z]/` y `/[0-9]/` (sin exigir símbolos).
- `evaluatePasswordRequirements(password, confirmation)`, que devuelve la lista ordenada de requisitos con `id`, etiqueta y estado `met`. Todos empiezan pendientes con los campos vacíos; «Máximo 128 caracteres» solo se cumple con contenido y longitud ≤ 128; «Confirmar tu contraseña» solo se cumple cuando ambos campos tienen contenido y son iguales.
- Un validador de contraseña nueva que devuelve el primer mensaje de error según el orden de las reglas, parametrizable con el prefijo actual de cada formulario («La contraseña…» en registro y «La nueva contraseña…» en perfil).

`RegisterPage` y `ProfilePage` usan ese validador dentro de sus esquemas Zod existentes, conservando sus mensajes de confirmación actuales. En backend, `_validate_new_password` aplica las mismas comprobaciones y mensajes en español; al ser el punto común de registro y cambio, ambos endpoints devuelven `422 validation_error` con el mensaje correspondiente. `LoginRequest` no cambia.

- **Por qué:** evita divergencias entre frontend y backend y entre las dos pantallas, y mantiene la autoridad final del servidor.
- **Alternativa descartada:** duplicar reglas y textos en cada formulario; se desincronizarían y dificultarían las pruebas.
- **Alternativa descartada:** añadir una librería de validación de contraseñas o `zxcvbn`; introduce dependencia y no aporta valor frente a reglas explícitas acordadas.

### 2. Componente reutilizable de checklist accesible

Se crea `frontend/src/shared/ui/PasswordRequirements.tsx`, presentacional y sin lógica de dominio: recibe `id` y la lista de requisitos evaluados. Renderiza una lista (`<ul id={id}>`) con un icono SVG de check para los cumplidos y un círculo vacío para los pendientes, usando esmeralda para cumplido y slate para pendiente. Cada elemento incluye texto de estado para tecnologías de asistencia («Cumplido»/«Pendiente»), de modo que el estado no dependa solo del color.

En `RegisterPage`, la checklist sustituye al texto estático «Entre 8 y 128 caracteres.» y se asocia al campo `Contraseña` con `aria-describedby`. En `ProfilePage`, se muestra bajo «Nueva contraseña» y se asocia a ese campo. Ambos formularios obtienen los valores actuales con `useWatch` de React Hook Form y llaman a `evaluatePasswordRequirements` en cada render; no se envía ninguna petición hasta que la validación de Zod pasa.

- **Por qué:** el componente queda reutilizable y testeable por separado, mientras la feature de autenticación conserva la propiedad de las reglas.
- **Alternativa descartada:** mostrar solo un mensaje resumen de fortaleza; no indica al usuario qué falta ni cumple el requisito de una lista con check por criterio.
- **Accesibilidad:** los iconos son `aria-hidden`; el estado textual oculto visualmente completa el nombre accesible de cada requisito. Se revisa que la lista no provoque anuncios excesivos al escribir.

### 3. Pruebas de la política y de las pantallas

- Backend: ampliar `backend/tests/test_auth.py` para cubrir registro y cambio de contraseña con mayúscula faltante, minúscula faltante, número faltante, longitud inválida y caso válido, comprobando `422 validation_error` y el mensaje; añadir un caso de login de usuario existente con contraseña anterior sin complejidad (creado con hash o contraseña previa) para garantizar que no se bloquea.
- Frontend: pruebas unitarias de `passwordPolicy` y `PasswordRequirements`; ampliar `auth.test.tsx` (checklist inicial, actualización al escribir, confirmación y envío bloqueado) y `ProfilePage.test.tsx` (mismos criterios en cambio de contraseña y payload válido). Mantener las pruebas existentes con contraseñas que ya cumplen la política.
- E2E: ampliar el flujo de registro existente para comprobar que los requisitos cambian a cumplidos con una contraseña válida, sin duplicar un recorrido completo de cambio de contraseña salvo que el flujo actual lo requiera.

### 4. Versión `0.4.2` y documentación

Se actualiza la versión a `0.4.2` en los mismos archivos que en iteraciones anteriores (`backend/app/__init__.py`, `backend/pyproject.toml`, `backend/uv.lock`, `backend/tests/test_health.py`, `frontend/package.json`, `frontend/package-lock.json`, `frontend/src/shared/version.ts`), `CHANGELOG.md`, `README.md`, `docs/ROADMAP.md`, `docs/SPEC.md` y la decisión D-040 en `docs/DECISIONS.md`. No hay migración de datos.

## Risks / Trade-offs

- **Bloqueo de usuarios existentes** → la política solo se aplica al registro y al cambio de contraseña; el login no cambia y se añade una prueba explícita con contraseña anterior.
- **Divergencia de reglas entre frontend y backend** → la política frontend está centralizada en un módulo y las pruebas de backend verifican cada regla y mensaje.
- **Lista ruidosa para lectores de pantalla** → el estado se expone por elemento sin `aria-live` agresivo; se valida con atributos accesibles y pruebas de texto de estado.
- **Pruebas existentes con contraseñas de ejemplo** → las contraseñas actuales (`ClaveSegura123`) ya cumplen mayúscula, minúscula, número y longitud; se revisan los casos que usen contraseñas deliberadamente simples para actualizar expectativas.
- **Checklist en formularios controlados por RHF** → se usa `useWatch` y se verifica que el envío siga dependiendo solo de Zod y del backend, no del estado visual.
- **Longitud máxima en la checklist** → el campo permite superar 128 caracteres para que el requisito pase a pendiente de forma visible; Zod y el backend rechazan el envío.

## Migration Plan

1. Implementar la política y la checklist en frontend, con sus pruebas unitarias y de páginas; ejecutar lint, tipos, pruebas y build.
2. Aplicar la política en backend y ampliar pruebas; ejecutar ruff, mypy y pytest.
3. Verificar el flujo real en navegador en `/register` y `/profile`, actualizar versión/documentación a `0.4.2` y ejecutar E2E en un stack limpio.
4. Rollback: revertir el commit de la iteración; no hay cambios de datos ni migraciones que deshacer.
