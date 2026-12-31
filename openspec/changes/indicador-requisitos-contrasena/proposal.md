# Proposal

## Why

Hoy la contraseña solo se valida al enviar el formulario y únicamente exige entre 8 y 128 caracteres. El usuario no ve qué requisitos cumple mientras escribe ni recibe una guía clara para crear una contraseña más robusta, lo que provoca intentos fallidos y contraseñas débiles.

## What Changes

- **Política de contraseñas nuevas:** exigir entre 8 y 128 caracteres, al menos una letra mayúscula, al menos una letra minúscula y al menos un número. No se exige símbolo. La regla se aplica al registro y al cambio de contraseña, tanto en frontend como en backend.
- **Indicador de requisitos en tiempo real:** mostrar una lista de comprobación bajo el campo de contraseña en `/register` y en Perfil → Cambiar contraseña. Cada requisito (mínimo 8 caracteres, máximo 128, mayúscula, minúscula, número y, como último punto, confirmar que las contraseñas coinciden) pasa de pendiente a cumplido con un check visible y accesible a medida que el usuario escribe.
- **Mensajes y accesibilidad:** conservar los mensajes de error actuales y añadir mensajes específicos para los requisitos de complejidad; asociar la lista al campo mediante atributos accesibles y no depender solo del color.
- **Documentación y pruebas:** actualizar `docs/SPEC.md`, `docs/DECISIONS.md`, `CHANGELOG.md`, `README.md` y la versión de parche a `0.4.2`; ampliar las pruebas de frontend, backend y E2E del flujo de registro y cambio de contraseña.

**Fuera de alcance:** no se cambia el login ni se bloquea el acceso a usuarios existentes con contraseñas que no cumplan la nueva política; no se migran ni invalidan contraseñas actuales; no se exige símbolo; no se añaden dependencias ni migraciones de base de datos.

## Capabilities

### New Capabilities

- `password-security`: reglas de complejidad para contraseñas nuevas y lista de requisitos en tiempo real que guía al usuario al registrarse o cambiar su contraseña.

### Modified Capabilities

_(ninguna)_

## Impact

- **Backend:** validación de contraseña en `POST /api/v1/auth/register` y `POST /api/v1/auth/change-password`; el contrato de error `422 validation_error` se mantiene.
- **Frontend:** esquemas Zod de `RegisterPage` y `ProfilePage`, nuevo componente reutilizable de requisitos y utilidades de evaluación de contraseña.
- **Pruebas:** casos unitarios y de integración para cada requisito, checklist dinámica, confirmación y rechazo del backend; E2E de registro y cambio de contraseña.
- **Datos/API:** sin cambios de esquema, payloads ni endpoints nuevos; el login conserva su validación actual.
