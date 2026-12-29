# Spec Delta

## MODIFIED Requirements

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

## ADDED Requirements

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
