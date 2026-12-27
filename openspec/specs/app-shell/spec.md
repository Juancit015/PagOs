# app-shell Specification

## Purpose

Define la identidad visible de PagOs y del usuario en la barra lateral autenticada: la marca con el favicon oficial al colapsar el panel y la foto de perfil con inicial de respaldo, actualizada sin recargar la página.

## Requirements

### Requirement: Marca PagOs en menú lateral colapsado

El menú lateral autenticado SHALL mostrar el logotipo completo cuando está expandido y, al colapsar el panel en escritorio, SHALL sustituirlo por el icono oficial de la plataforma usando el favicon `favicon-32x32.png` en lugar de una letra o inicial. El control para expandir el menú MUST seguir disponible y accesible.

#### Scenario: Colapsar el menú lateral

- **WHEN** el usuario pulsa «Cerrar menú lateral» en el menú lateral expandido
- **THEN** el panel muestra la imagen del favicon de PagOs y deja de mostrar la letra «P»
- **AND** el botón «Abrir menú lateral» queda disponible

#### Scenario: Expandir nuevamente el menú lateral

- **WHEN** el usuario pulsa «Abrir menú lateral» con el panel colapsado
- **THEN** se vuelve a mostrar el logotipo completo y el botón «Cerrar menú lateral»

### Requirement: Foto de perfil en la barra lateral

El bloque de usuario de la barra lateral SHALL mostrar la foto de perfil del usuario autenticado cuando `has_avatar` sea verdadero, usando el endpoint autenticado de avatar con la versión de `updated_at` para evitar una imagen obsoleta. Si no hay foto o su carga falla, SHALL mostrar la inicial del nombre visible como respaldo.

#### Scenario: Usuario con foto de perfil

- **WHEN** el perfil del usuario autenticado tiene `has_avatar` en `true`
- **THEN** la barra lateral muestra una imagen de avatar con el nombre visible como texto alternativo y la versión tomada de `updated_at`
- **AND** no muestra la inicial como avatar

#### Scenario: Usuario sin foto de perfil

- **WHEN** el perfil del usuario autenticado tiene `has_avatar` en `false`
- **THEN** la barra lateral muestra la inicial del nombre visible y no muestra una imagen de avatar

#### Scenario: La foto no se puede cargar

- **WHEN** la imagen de avatar de la barra lateral falla al cargar
- **THEN** la barra lateral muestra la inicial del nombre visible como respaldo

### Requirement: Actualización de la foto sin recargar

La barra lateral SHALL actualizar el avatar mostrado cuando el perfil cambia durante la sesión: al subir una foto MUST mostrar la nueva imagen con su nueva versión y al quitarla MUST volver a la inicial, sin recargar la página.

#### Scenario: Subir una foto desde Perfil

- **WHEN** el usuario sube una foto de perfil correctamente desde `/profile`
- **THEN** la barra lateral muestra la foto nueva sin recargar la página
- **AND** la inicial deja de mostrarse en el bloque de usuario

#### Scenario: Quitar la foto desde Perfil

- **WHEN** el usuario quita su foto de perfil correctamente desde `/profile`
- **THEN** la barra lateral vuelve a mostrar la inicial del nombre visible sin recargar la página
