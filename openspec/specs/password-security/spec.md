# password-security Specification

## Purpose

Define las reglas de complejidad de las contraseñas nuevas y la retroalimentación en tiempo real que guía al usuario al crear una cuenta o cambiar su contraseña.

## Requirements

### Requirement: Política de complejidad para contraseñas nuevas

Toda contraseña nueva fijada al registrarse o al cambiar la contraseña SHALL tener entre 8 y 128 caracteres, al menos una letra mayúscula (`A-Z`), al menos una letra minúscula (`a-z`) y al menos un número (`0-9`). No se exige ningún símbolo. El backend MUST aplicar la misma política y rechazar una contraseña inválida con `422 validation_error`. El login MUST seguir autenticando contraseñas existentes sin aplicar reglas de complejidad.

#### Scenario: Contraseña nueva válida

- **WHEN** el usuario se registra o cambia su contraseña con `ClaveSegura123`
- **THEN** el backend acepta la operación y no devuelve errores de validación

#### Scenario: Falta una letra mayúscula

- **WHEN** el usuario intenta registrarse o cambiar su contraseña con `clavesegura123`
- **THEN** el frontend y el backend rechazan la contraseña e indican que debe incluir al menos una letra mayúscula

#### Scenario: Falta una letra minúscula

- **WHEN** el usuario intenta registrarse o cambiar su contraseña con `CLAVESEGURA123`
- **THEN** el frontend y el backend rechazan la contraseña e indican que debe incluir al menos una letra minúscula

#### Scenario: Falta un número

- **WHEN** el usuario intenta registrarse o cambiar su contraseña con `ClaveSegura`
- **THEN** el frontend y el backend rechazan la contraseña e indican que debe incluir al menos un número

#### Scenario: Longitud fuera de rango

- **WHEN** el usuario intenta registrarse o cambiar su contraseña con menos de 8 o más de 128 caracteres
- **THEN** el frontend y el backend rechazan la contraseña e indican el rango permitido de 8 a 128 caracteres

#### Scenario: Login de una cuenta existente con contraseña anterior

- **WHEN** un usuario existente cuya contraseña no cumple la nueva complejidad inicia sesión con sus credenciales correctas
- **THEN** el backend permite el inicio de sesión sin aplicar la política de contraseñas nuevas

### Requirement: Lista de requisitos de contraseña en tiempo real

En `/register` y en Perfil → Cambiar contraseña SHALL mostrarse bajo el campo de contraseña nueva una lista con estos requisitos, en orden: «Al menos 8 caracteres», «Máximo 128 caracteres», «Al menos una letra mayúscula», «Al menos una letra minúscula», «Al menos un número» y «Confirmar tu contraseña». Cada requisito SHALL empezar pendiente y actualizarse en cada cambio sin enviar el formulario.

#### Scenario: Estado inicial vacío

- **WHEN** el usuario abre el registro o la sección de cambio de contraseña sin escribir nada
- **THEN** todos los requisitos se muestran como pendientes

#### Scenario: Actualización mientras se escribe

- **WHEN** el usuario escribe `Clave` en el campo de contraseña nueva
- **THEN** se marcan como cumplidos «Al menos una letra mayúscula» y «Al menos una letra minúscula», mientras que los de longitud mínima, número y confirmación siguen pendientes

### Requirement: Confirmación en la checklist de contraseña

El requisito «Confirmar tu contraseña» SHALL aparecer como último elemento de la lista y marcarse cumplido solo cuando los campos de contraseña nueva y confirmación tengan contenido y coincidan. SHALL volver a pendiente si dejan de coincidir o alguno queda vacío.

#### Scenario: Confirmación de contraseña

- **WHEN** el usuario escribe la misma contraseña en el campo de confirmación
- **THEN** «Confirmar tu contraseña» pasa a cumplido cuando ambas coinciden y vuelve a pendiente si deja de coincidir o alguno queda vacío

#### Scenario: El último requisito es la confirmación

- **WHEN** el usuario visualiza la lista de requisitos
- **THEN** «Confirmar tu contraseña» aparece como último elemento, después de los requisitos de longitud y complejidad

### Requirement: Validación accesible al crear o cambiar contraseña

La lista de requisitos SHALL estar asociada al campo de contraseña nueva mediante atributos accesibles. El estado de cada requisito MUST NOT depender solo del color: SHALL incluir un indicador visual de check cuando está cumplido y un estado accesible que distinga pendiente de cumplido. Al enviar un formulario con requisitos incumplidos, SHALL bloquearse la petición y mostrarse un mensaje de error específico junto al campo correspondiente.

#### Scenario: Requisito cumplido accesible

- **WHEN** un requisito pasa de pendiente a cumplido mientras el usuario escribe
- **THEN** su elemento muestra un check visible y expone el estado cumplido a tecnologías de asistencia

#### Scenario: Envío bloqueado por requisitos incumplidos

- **WHEN** el usuario intenta registrarse o cambiar la contraseña sin cumplir la complejidad o sin confirmar correctamente
- **THEN** no se envía la petición al backend y se muestra el mensaje de error del requisito incumplido o de confirmación
