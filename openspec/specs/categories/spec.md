# categories Specification

## Purpose

Permite que cada usuario clasifique sus ingresos con un catálogo base del sistema y sus propias categorías, conservando el historial y aislando los datos entre usuarios.

## Requirements

### Requirement: Listado de categorías visibles

El sistema SHALL exponer en `GET /api/v1/categories` las categorías activas del sistema y las propias activas del usuario autenticado, con `id`, `name`, `is_system`, `is_active`, `payment_count` y marcas de tiempo. Con `include_inactive=true` incluirá también sus propias categorías inactivas. Las del sistema irán primero y luego las propias por nombre. Sin sesión responderá 401.

#### Scenario: Listado por defecto

- **WHEN** un usuario autenticado consulta `GET /api/v1/categories`
- **THEN** recibe las seis categorías activas del sistema y sus propias categorías activas
- **AND** no recibe categorías inactivas ni categorías de otro usuario

#### Scenario: Listado para gestión con inactivas

- **WHEN** el usuario consulta `GET /api/v1/categories?include_inactive=true`
- **THEN** recibe además sus categorías propias inactivas con `is_active` en `false`
- **AND** cada categoría incluye `payment_count` calculado solo con los ingresos del usuario autenticado

#### Scenario: Acceso sin sesión

- **WHEN** un cliente sin cookie de sesión consulta `GET /api/v1/categories`
- **THEN** el sistema responde 401

### Requirement: Creación de categoría propia

El sistema SHALL permitir crear una categoría propia con `POST /api/v1/categories` recibiendo solo `name`. El nombre se normaliza recortando y colapsando espacios, MUST tener entre 1 y 40 caracteres y SHALL ser único sin distinguir mayúsculas entre las categorías visibles del usuario (sistema y propias). Un duplicado responderá 409 `category_exists`; un nombre inválido, 422. La categoría se crea activa, con dueño tomado de la sesión, y responde 201.

#### Scenario: Crear categoría válida

- **WHEN** un usuario autenticado envía `POST /api/v1/categories` con `{"name": "  Delivery  "}`
- **THEN** el sistema responde 201 con la categoría `"Delivery"`, `is_system` en `false`, `is_active` en `true` y `payment_count` en 0
- **AND** la categoría aparece en su listado por defecto
- **AND** otro usuario puede crear una categoría con el mismo nombre sin conflicto

#### Scenario: Nombre duplicado o de sistema

- **WHEN** el usuario intenta crear una categoría con el mismo nombre que una propia existente cambiando mayúsculas, o con el nombre de una categoría del sistema
- **THEN** el sistema responde 409 con código `category_exists` y no crea nada

#### Scenario: Nombre inválido o dueño forzado

- **WHEN** el usuario envía un nombre vacío, solo espacios o de más de 40 caracteres, o incluye un campo `user_id` en el cuerpo
- **THEN** el sistema responde 422 y no crea ninguna categoría

### Requirement: Renombrado de categoría propia

El sistema SHALL permitir renombrar una categoría propia con `PATCH /api/v1/categories/{id}` y `name`, aplicando las mismas reglas de normalización, longitud y unicidad que la creación, excluyendo la propia categoría del chequeo de duplicados. Una categoría del sistema responderá 403 `system_category`; una inexistente o de otro usuario, 404 `category_not_found`; un nombre duplicado, 409 `category_exists`; un nombre inválido, 422.

#### Scenario: Renombrar categoría propia

- **WHEN** el usuario autenticado envía `PATCH /api/v1/categories/{id}` con un nombre nuevo válido sobre una categoría propia, activa o inactiva
- **THEN** el sistema responde 200 con el nombre actualizado y la misma categoría conserva sus ingresos asociados

#### Scenario: Renombrar a un nombre ya usado

- **WHEN** el usuario intenta renombrar una categoría propia al nombre de una categoría del sistema o de otra categoría propia suya, ignorando mayúsculas
- **THEN** el sistema responde 409 con código `category_exists` y conserva el nombre anterior

#### Scenario: Categoría del sistema o ajena

- **WHEN** el usuario intenta renombrar una categoría del sistema
- **THEN** el sistema responde 403 `system_category`
- **WHEN** el usuario intenta renombrar una categoría de otro usuario o inexistente
- **THEN** el sistema responde 404 `category_not_found` y la categoría ajena no cambia

### Requirement: Eliminación o desactivación de categoría propia

Al eliminar una categoría propia con `DELETE /api/v1/categories/{id}`, el sistema SHALL eliminarla definitivamente si no tiene ingresos asociados y SHALL desactivarla sin borrarla si tiene al menos un ingreso asociado en cualquier moneda o fecha, conservando la categoría en esos ingresos. En ambos casos responderá 204. Una categoría del sistema responderá 403 `system_category`; una inexistente o de otro usuario, 404 `category_not_found`.

#### Scenario: Categoría propia con ingresos se desactiva

- **WHEN** el usuario elimina una categoría propia que tiene al menos un ingreso asociado
- **THEN** el sistema responde 204
- **AND** la categoría deja de aparecer en el listado por defecto pero aparece inactiva con `include_inactive=true`
- **AND** los ingresos asociados conservan su `category_id` y el nombre de la categoría
- **AND** repetir la eliminación responde 204 y la categoría sigue inactiva

#### Scenario: Categoría propia sin ingresos se elimina

- **WHEN** el usuario elimina una categoría propia que no tiene ingresos asociados
- **THEN** el sistema responde 204 y la categoría deja de existir en la base de datos

#### Scenario: Categoría del sistema o ajena no se elimina

- **WHEN** el usuario intenta eliminar una categoría del sistema
- **THEN** el sistema responde 403 `system_category` y la categoría permanece activa
- **WHEN** el usuario intenta eliminar una categoría de otro usuario o inexistente
- **THEN** el sistema responde 404 `category_not_found` y la categoría ajena permanece sin cambios
