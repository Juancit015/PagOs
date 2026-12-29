# payments Specification

## Purpose

Permite registrar, consultar, editar y eliminar los ingresos personales de cada usuario en la moneda actual de su perfil, con montos exactos, fechas locales válidas y aislamiento estricto entre cuentas.

## Requirements

### Requirement: Registro de ingreso

El sistema SHALL permitir crear un ingreso con `POST /api/v1/payments` recibiendo `amount_cents` entero entre 1 y 99 999 999 999, `paid_on` opcional, `description` opcional y `category_id` opcional; rechazará campos extra con 422. Asignará la moneda del perfil y `source` `manual`, y responderá 201 con `id`, `amount_cents`, `currency_code`, `paid_on`, `description`, `category`, `source`, `created_at` y `updated_at`. La descripción se recorta; vacía será `null` y más de 200 caracteres será 422.

#### Scenario: Crear ingreso válido sin categoría

- **WHEN** un usuario autenticado envía `POST /api/v1/payments` con `{"amount_cents": 2550, "description": "  Jornal del día  "}` sin `paid_on` ni `category_id`
- **THEN** el sistema responde 201 con `amount_cents` 2550, `currency_code` igual a la moneda de su perfil, `source` `"manual"`, `description` `"Jornal del día"`, `category` `null` y `paid_on` igual a la fecha local de hoy en su zona horaria

#### Scenario: Monto fuera de rango

- **WHEN** el usuario envía `amount_cents` con valor 0, negativo, mayor que 99 999 999 999 o no numérico
- **THEN** el sistema responde 422 y no guarda ningún ingreso

#### Scenario: Moneda fijada por el servidor

- **WHEN** el usuario envía un campo `currency_code`, `source` o `user_id` en el cuerpo de creación
- **THEN** el sistema responde 422 y no guarda ningún ingreso
- **AND** la moneda del ingreso guardado es siempre la del perfil en el momento de crearlo

#### Scenario: Descripción excesiva

- **WHEN** el usuario envía una descripción que tras recortar supera 200 caracteres
- **THEN** el sistema responde 422 y no guarda el ingreso

### Requirement: Categoría del ingreso

El sistema SHALL aceptar en un ingreso una categoría del sistema o una categoría propia activa del usuario autenticado. Si `category_id` se omite o es `null`, el ingreso queda sin categoría. Una categoría inexistente, inactiva o de otro usuario SHALL rechazarse con 422 `invalid_category` sin guardar el ingreso.

#### Scenario: Ingreso con categoría propia activa

- **WHEN** el usuario crea un ingreso con el `id` de una de sus categorías propias activas o de una categoría del sistema
- **THEN** el sistema responde 201 y el ingreso devuelve esa categoría con `id`, `name` e `is_active`

#### Scenario: Categoría inactiva o ajena

- **WHEN** el usuario intenta crear un ingreso con una categoría propia inactiva, inexistente o de otro usuario
- **THEN** el sistema responde 422 con código `invalid_category` y no guarda el ingreso

### Requirement: Validación de fecha local

La fecha `paid_on` SHALL interpretarse como fecha calendario local y MUST ser formato `YYYY-MM-DD`; si se omite se usará la fecha de hoy en la zona horaria del perfil. Una fecha posterior a hoy en esa zona horaria SHALL rechazarse con 422 `invalid_paid_on`.

#### Scenario: Fecha de hoy local aceptada

- **WHEN** en UTC ya es el día siguiente pero en la zona horaria del perfil todavía es el día anterior y el usuario registra un ingreso con la fecha local de hoy
- **THEN** el sistema responde 201 y guarda esa fecha tal cual

#### Scenario: Fecha futura rechazada

- **WHEN** el usuario envía como `paid_on` el día siguiente a hoy en su zona horaria
- **THEN** el sistema responde 422 con código `invalid_paid_on` y no guarda el ingreso

#### Scenario: Formato de fecha inválido

- **WHEN** el usuario envía `paid_on` con un formato distinto de `YYYY-MM-DD` o una fecha inexistente
- **THEN** el sistema responde 422 y no guarda el ingreso

### Requirement: Edición de ingreso

El sistema SHALL permitir modificar parcialmente un ingreso propio con `PATCH /api/v1/payments/{id}` enviando cualquier subconjunto de `amount_cents`, `paid_on`, `description` y `category_id`, aplicando las mismas validaciones que en la creación y rechazando `currency_code`, `source`, `user_id` o campos extra con 422. La moneda y el origen no cambian. Un ingreso inexistente o de otro usuario responderá 404 `payment_not_found`.

#### Scenario: Editar monto y descripción

- **WHEN** el usuario autenticado envía `PATCH /api/v1/payments/{id}` con un `amount_cents` válido y una descripción nueva para un ingreso propio
- **THEN** el sistema responde 200 con los campos actualizados y conserva `currency_code`, `source`, `paid_on` y la categoría no enviada

#### Scenario: Conservar categoría desactivada

- **WHEN** el usuario edita un ingreso cuya categoría fue desactivada y envía el mismo `category_id` que ya tenía
- **THEN** el sistema acepta el cambio y el ingreso conserva esa categoría inactiva
- **WHEN** el usuario intenta cambiar el ingreso a otra categoría inactiva, ajena o inexistente
- **THEN** el sistema responde 422 `invalid_category`

#### Scenario: Validaciones y campos inmutables en edición

- **WHEN** el usuario envía en `PATCH` una fecha futura, un monto fuera de rango o un campo `currency_code`, `source` o `user_id`
- **THEN** el sistema responde 422 y el ingreso queda sin cambios

#### Scenario: Editar ingreso ajeno

- **WHEN** un usuario intenta editar un ingreso de otro usuario o inexistente
- **THEN** el sistema responde 404 `payment_not_found` y el ingreso ajeno no cambia

### Requirement: Eliminación definitiva de ingreso

El sistema SHALL permitir eliminar un ingreso propio con `DELETE /api/v1/payments/{id}` respondiendo 204 y borrándolo definitivamente. Un ingreso inexistente o de otro usuario responderá 404 `payment_not_found` sin modificar nada.

#### Scenario: Eliminar ingreso propio

- **WHEN** el usuario autenticado elimina un ingreso propio
- **THEN** el sistema responde 204 y el ingreso deja de existir en consultas posteriores y en el dashboard

#### Scenario: Eliminar ingreso ajeno o inexistente

- **WHEN** un usuario intenta eliminar un ingreso de otro usuario o que no existe
- **THEN** el sistema responde 404 `payment_not_found` y el ingreso ajeno permanece intacto

### Requirement: Listado paginado en la moneda actual

El sistema SHALL devolver en `GET /api/v1/payments` solo los ingresos del usuario autenticado cuya moneda sea la actual de su perfil, con paginación `limit` (defecto 20, máximo 100) y `offset` (defecto 0, mínimo 0). Responderá con `items`, `total`, `limit`, `offset`, `currency_code` y `other_currency_count`. Sin filtros ni `sort`, el orden será `paid_on`, `created_at` e `id` descendentes. Valores de paginación fuera de rango responderán 422.

#### Scenario: Paginación y orden estables

- **WHEN** el usuario tiene 25 ingresos en su moneda actual creados con distintas fechas y consulta el listado sin parámetros
- **THEN** recibe 20 `items`, `total` 25, `limit` 20 y `offset` 0, con los ingresos ordenados por fecha descendente y desempate por creación e `id` descendentes
- **WHEN** consulta con `offset=20&limit=20`
- **THEN** recibe los 5 ingresos restantes y `total` sigue siendo 25

#### Scenario: Petición sin sesión

- **WHEN** un cliente sin sesión consulta `GET /api/v1/payments`
- **THEN** el sistema responde 401

### Requirement: Aviso de ingresos en otra moneda en el listado

El sistema SHALL devolver `other_currency_count` como la cantidad total de ingresos del usuario en monedas distintas a la moneda actual de su perfil, sin incluirlos en `items` ni en `total`. Cambiar la moneda del perfil SHALL cambiar la moneda mostrada en el listado sin modificar los ingresos guardados.

#### Scenario: Otra moneda excluida del listado

- **WHEN** el perfil está en `USD`, el usuario tiene 2 ingresos en `USD` y 3 en `PEN`
- **THEN** el listado devuelve 2 `items`, `total` 2, `currency_code` `"USD"` y `other_currency_count` 3
- **WHEN** el usuario cambia su perfil a `PEN` y vuelve a consultar
- **THEN** el listado devuelve los 3 ingresos en `PEN`, `total` 3 y `other_currency_count` 2, sin modificar ningún ingreso

### Requirement: Consulta individual y aislamiento de ingresos

El sistema SHALL devolver un ingreso propio con `GET /api/v1/payments/{id}` aunque su moneda no coincida con la moneda actual del perfil; un ingreso inexistente o de otro usuario responderá 404 `payment_not_found`. Toda lectura y escritura de ingresos SHALL usar el usuario de la sesión y nunca un identificador de usuario enviado por el cliente.

#### Scenario: Consultar ingreso propio de otra moneda

- **WHEN** el usuario autenticado consulta por `id` un ingreso propio guardado en una moneda distinta a la actual de su perfil
- **THEN** el sistema responde 200 con el ingreso y su moneda original

#### Scenario: Aislamiento entre usuarios

- **WHEN** un usuario consulta, edita o elimina por `id` un ingreso de otro usuario
- **THEN** el sistema responde 404 `payment_not_found` en todas las operaciones
- **AND** el listado del usuario solo contiene sus propios ingresos

### Requirement: Acción única de registro en Ingresos

La página `/payments` SHALL ofrecer un único botón «Registrar ingreso» en el encabezado para abrir el formulario. El estado vacío de la lista MUST informar de que no hay ingresos o de que la página no tiene más sin repetir el botón «Registrar ingreso».

#### Scenario: Ingresos vacío

- **WHEN** el usuario no tiene ingresos y se muestra el estado vacío del listado
- **THEN** la página muestra el mensaje «Aún no tienes ingresos.» y el texto de ayuda correspondiente
- **AND** existe un único botón «Registrar ingreso» en la página y al pulsarlo se abre el formulario

#### Scenario: Ingresos con actividad

- **WHEN** el usuario tiene ingresos en la página actual del listado
- **THEN** existe un único botón «Registrar ingreso» en la página
- **AND** no se muestra ningún estado vacío con otro botón de registro

### Requirement: Acceso a Categorías desde Ingresos

La página `/payments` SHALL conservar un botón «Categorías» en el encabezado que abre o cierra el panel de categorías, con `aria-expanded` y `aria-controls` actualizados. Al eliminar los botones de registro duplicados, este acceso MUST permanecer visible y funcional.

#### Scenario: Abrir y cerrar el panel de categorías

- **WHEN** el usuario pulsa el botón «Categorías» en la página de ingresos
- **THEN** el botón pasa a tener `aria-expanded="true"` y se muestra el panel de categorías
- **WHEN** el usuario lo pulsa de nuevo
- **THEN** el botón pasa a tener `aria-expanded="false"` y el panel se oculta

### Requirement: Filtro por rango de fechas

El sistema SHALL aceptar en `GET /api/v1/payments` los parámetros opcionales `from` y `to` (`YYYY-MM-DD`) para filtrar por `paid_on` entre ambos límites inclusive. Cualquiera de los dos puede omitirse. Un formato inválido, una fecha inexistente o `from` posterior a `to` responderán 422 con código `invalid_date_range`.

#### Scenario: Rango inclusivo y límites abiertos

- **WHEN** el usuario tiene ingresos el 2026-03-01, 2026-03-15 y 2026-03-31 y consulta con `from=2026-03-01&to=2026-03-15`
- **THEN** recibe los ingresos del 2026-03-01 y del 2026-03-15, con `total` 2
- **WHEN** consulta solo con `from=2026-03-20`
- **THEN** recibe solo el ingreso del 2026-03-31

#### Scenario: Rango de fechas inválido

- **WHEN** el usuario envía `from=2026-03-20&to=2026-03-01`, `from=2026-3-1` o `from=2026-02-30`
- **THEN** el sistema responde 422 con código `invalid_date_range`

### Requirement: Filtro por categoría

El sistema SHALL aceptar `category_id` (UUID) para devolver solo los ingresos cuya categoría coincida, incluidas las categorías propias inactivas. Un UUID inexistente o de otro usuario no producirá coincidencias ni revelará información (lista vacía y `total` 0). Un `category_id` con formato inválido responderá 422 `validation_error`.

#### Scenario: Filtrar por categoría propia inactiva

- **WHEN** el usuario tiene dos ingresos de una categoría propia inactiva, uno de otra categoría y uno sin categoría, y consulta con el `id` de la categoría inactiva
- **THEN** recibe solo los dos ingresos de esa categoría y `total` 2

#### Scenario: Categoría ajena, inexistente o mal formada

- **WHEN** el usuario consulta con el `id` de una categoría de otro usuario o un UUID inexistente
- **THEN** el sistema responde 200 con `items` vacío y `total` 0, sin revelar datos ajenos
- **WHEN** envía `category_id=no-es-uuid`
- **THEN** el sistema responde 422 con código `validation_error`

### Requirement: Búsqueda por texto en la descripción

El sistema SHALL aceptar `q` para buscar coincidencias parciales sin distinguir mayúsculas/minúsculas solo en `description`. `q` se recorta; vacío se ignora y más de 200 caracteres responderá 422 `invalid_query`. Los caracteres `%`, `_` y `\` se tratarán como literales. Los ingresos con descripción `null` nunca coincidirán.

#### Scenario: Coincidencia parcial sin distinguir mayúsculas

- **WHEN** el usuario tiene ingresos con descripciones «Jornal de obra», «Cobro jornalero» y `null`, y consulta con `q=  JORNAL  `
- **THEN** recibe los dos primeros ingresos y no el de descripción `null`

#### Scenario: Solo busca en la descripción

- **WHEN** el usuario tiene un ingreso con descripción «Cobro» en la categoría «Jornal / trabajo diario» y consulta con `q=Jornal`
- **THEN** no obtiene coincidencias

#### Scenario: Comodines literales y búsqueda demasiado larga

- **WHEN** el usuario tiene descripciones «100% cobrado» y «1000 cobrado» y consulta con `q=%`
- **THEN** recibe solo «100% cobrado»
- **WHEN** envía un `q` de 201 caracteres
- **THEN** el sistema responde 422 con código `invalid_query`

### Requirement: Combinación de filtros y total filtrado

El sistema SHALL combinar `from`, `to`, `category_id` y `q` con Y lógico antes de paginar y contar. `items` y `total` reflejarán únicamente los ingresos propios en la moneda actual que cumplan todos los filtros; `other_currency_count` se mantendrá como el total histórico del usuario en otras monedas, sin filtrar.

#### Scenario: Filtros combinados y paginación filtrada

- **WHEN** el usuario tiene ingresos que cumplen solo algunos filtros y consulta con `from`, `to`, `category_id` y `q` a la vez
- **THEN** `items` y `total` incluyen solo los que cumplen todos los filtros
- **WHEN** hay 25 coincidencias y consulta con `limit=20&offset=20`
- **THEN** recibe las 5 restantes y `total` sigue siendo 25

#### Scenario: Otra moneda no se filtra ni se mezcla

- **WHEN** el usuario tiene ingresos en otra moneda que coinciden con el texto y el rango de fechas consultados
- **THEN** no aparecen en `items` ni en `total`, y `other_currency_count` conserva el total histórico en otras monedas sin aplicar filtros

### Requirement: Orden configurable del listado

El sistema SHALL aceptar `sort` con los valores `date_desc` (por defecto), `date_asc`, `amount_desc` y `amount_asc`; cualquier otro valor responderá 422 `invalid_sort`. El orden será determinista: `date_desc` usa `paid_on DESC, created_at DESC, id DESC`; `date_asc` usa `paid_on ASC, created_at DESC, id DESC`; `amount_desc` y `amount_asc` ordenan por `amount_cents` en su dirección y desempatan con `paid_on DESC, created_at DESC, id DESC`.

#### Scenario: Ordenar por monto

- **WHEN** el usuario tiene ingresos de 500, 1000 y 1000 céntimos y consulta con `sort=amount_desc`
- **THEN** los dos de 1000 aparecen primero, desempatados por fecha y creación más recientes, y luego el de 500
- **WHEN** consulta con `sort=amount_asc`
- **THEN** el de 500 aparece primero

#### Scenario: Ordenar por fecha ascendente y valor inválido

- **WHEN** el usuario consulta con `sort=date_asc` y tiene ingresos en dos fechas distintas
- **THEN** los más antiguos aparecen primero y, dentro del mismo día, primero los creados más recientemente
- **WHEN** consulta con `sort=recent`
- **THEN** el sistema responde 422 con código `invalid_sort`

### Requirement: Barra de filtros en Ingresos

La página `/payments` SHALL mostrar una barra de filtros con «Desde», «Hasta», «Categoría» (Todas las categorías y las visibles, incluidas las inactivas propias), «Buscar en descripción» y «Orden» (por defecto «Más recientes primero»), con botones «Aplicar filtros» y «Limpiar filtros». Aplicar validará que «Desde» no sea posterior a «Hasta», reiniciará la paginación a la primera página y mostrará un resumen de filtros activos; limpiar restablecerá filtros y orden predeterminado.

#### Scenario: Aplicar filtros con resumen

- **WHEN** el usuario completa Desde, Hasta, Categoría, texto y un orden distinto del predeterminado, y pulsa «Aplicar filtros»
- **THEN** la petición a `GET /api/v1/payments` incluye solo los parámetros activos y `offset=0`
- **AND** la página muestra el resumen de filtros activos y el listado y la paginación reflejan el resultado

#### Scenario: Limpiar filtros

- **WHEN** hay filtros activos y el usuario pulsa «Limpiar filtros»
- **THEN** la petición vuelve a hacerse sin filtros y con el orden predeterminado, con `offset=0`, y el resumen de filtros activos desaparece

#### Scenario: Rango inválido en el cliente

- **WHEN** el usuario indica una fecha «Desde» posterior a «Hasta» y pulsa «Aplicar filtros»
- **THEN** se muestra el mensaje «La fecha «Desde» no puede ser posterior a «Hasta».» y no se llama a la API

#### Scenario: Estado vacío con filtros y acción única

- **WHEN** hay filtros aplicados y el listado devuelve `total` 0
- **THEN** se muestra «No hay ingresos con estos filtros.» con un botón «Limpiar filtros», sin mostrar «Aún no tienes ingresos.»
- **AND** la página conserva un único botón «Registrar ingreso» y el botón «Categorías»
