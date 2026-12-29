# stats Specification

## Purpose

Calcula y presenta resúmenes estadísticos de los ingresos personales por periodo y granularidad, con agregados consistentes, aritmética entera y aislamiento estricto por usuario, para alimentar la pantalla de Estadísticas y futuras herramientas de consulta.

## Requirements

### Requirement: Endpoint de resumen estadístico

El sistema SHALL exponer `GET /api/v1/stats/overview` con sesión obligatoria y parámetros opcionales `from`, `to` (`YYYY-MM-DD`) y `granularity` (`day`, `week` o `month`). Sin `from` ni `to`, el periodo será el mes calendario actual en la zona horaria del perfil. Responderá 200 con los campos del resumen y sin sesión responderá 401.

#### Scenario: Periodo por defecto y rango explícito

- **WHEN** un usuario autenticado consulta `GET /api/v1/stats/overview` sin parámetros
- **THEN** el sistema responde 200 con `from` y `to` iguales al primer y último día del mes calendario actual en la zona horaria de su perfil, `granularity` `"day"` y `currency_code` igual a la moneda actual del perfil
- **WHEN** consulta con `from=2026-03-01&to=2026-03-31&granularity=week`
- **THEN** el sistema responde 200 con esos límites y `granularity` `"week"`

#### Scenario: Petición sin sesión

- **WHEN** un cliente sin sesión consulta el endpoint
- **THEN** el sistema responde 401

### Requirement: Campos de respuesta del resumen

La respuesta 200 de `GET /api/v1/stats/overview` SHALL incluir `from`, `to`, `granularity`, `currency_code`, `income_cents`, `payment_count`, `elapsed_days`, `average_daily_cents`, `best_day`, `best_week`, `best_month`, `series`, `categories`, `comparison` y `other_currency_count`.

#### Scenario: Respuesta completa

- **WHEN** el usuario consulta un periodo válido
- **THEN** el cuerpo JSON contiene los quince campos del resumen con los tipos y estructuras descritos en los requisitos siguientes

### Requirement: Validación de parámetros de estadísticas

El sistema SHALL rechazar con 422 `invalid_date_range` si solo se envía uno de `from`/`to`, si una fecha tiene formato distinto de `YYYY-MM-DD` o es inexistente, si `from` es posterior a `to` o si el rango supera 366 días inclusive. Una `granularity` fuera de `day`, `week` o `month` responderá 422 `invalid_granularity`.

#### Scenario: Rango y granularidad inválidos

- **WHEN** el usuario envía solo `from=2026-03-01`, un rango con `to` anterior a `from`, `from=2026-02-30`, `from=2026-3-1` o un rango de 367 días
- **THEN** el sistema responde 422 con código `invalid_date_range`
- **WHEN** envía `granularity=year`
- **THEN** el sistema responde 422 con código `invalid_granularity`

### Requirement: Ingresos y cantidad del periodo

El sistema SHALL calcular `income_cents` y `payment_count` sumando y contando solo los ingresos del usuario autenticado en la moneda actual de su perfil con `paid_on` entre `from` y `to` inclusive. Un periodo sin ingresos SHALL devolver ambos valores en 0.

#### Scenario: Totales del periodo

- **WHEN** el usuario tiene ingresos en su moneda actual dentro del periodo, ingresos fuera del periodo y ingresos en otra moneda
- **THEN** `income_cents` y `payment_count` incluyen solo los ingresos propios en la moneda actual dentro del rango
- **WHEN** el periodo no tiene ingresos
- **THEN** `income_cents` es 0 y `payment_count` es 0

### Requirement: Días transcurridos del periodo

El sistema SHALL calcular `elapsed_days` como los días calendario totales si el periodo ya terminó, los días desde `from` hasta hoy inclusive si está en curso y 0 si aún no empieza, usando la fecha de hoy en la zona horaria del perfil.

#### Scenario: Periodo en curso, terminado o futuro

- **WHEN** hoy es 10 de marzo de 2026 en la zona horaria del perfil y se consulta marzo de 2026
- **THEN** `elapsed_days` es 10
- **WHEN** se consulta febrero de 2026
- **THEN** `elapsed_days` es 28
- **WHEN** se consulta un periodo cuyo `from` es posterior a hoy
- **THEN** `elapsed_days` es 0

### Requirement: Promedio diario del periodo

El sistema SHALL calcular `average_daily_cents` como `income_cents` dividido entre `elapsed_days`, redondeado half-up al céntimo entero con aritmética entera; si `elapsed_days` es 0, SHALL ser 0.

#### Scenario: Redondeo half-up exacto

- **WHEN** el periodo tiene 2 días transcurridos y 101 céntimos de ingresos
- **THEN** `average_daily_cents` es 51
- **WHEN** el periodo tiene 3 días transcurridos y 100 céntimos de ingresos
- **THEN** `average_daily_cents` es 33
- **WHEN** el periodo no tiene días transcurridos o no tiene ingresos
- **THEN** `average_daily_cents` es 0

### Requirement: Mejor día del periodo

El sistema SHALL devolver `best_day` con `date`, `income_cents` y `payment_count` del día del rango con mayor suma diaria, resolviendo empates a favor del día más reciente. Si no hay ingresos en el periodo, `best_day` SHALL ser `null`.

#### Scenario: Empate en el día más reciente

- **WHEN** el periodo tiene 500 céntimos el 2026-03-05 y 500 céntimos el 2026-03-20, sin otros ingresos
- **THEN** `best_day` es `date` `"2026-03-20"`, `income_cents` 500 y `payment_count` 1
- **WHEN** el periodo no tiene ingresos
- **THEN** `best_day` es `null`

### Requirement: Mejor semana ISO del periodo

El sistema SHALL devolver `best_week` con `iso_year`, `iso_week`, `start`, `end`, `income_cents` y `payment_count` de la semana ISO de lunes a domingo con mayor suma, resolviendo empates a favor de la semana más reciente. Si el rango corta una semana, SHALL considerar solo los días dentro del rango y `start`/`end` serán los límites recortados. Sin ingresos, `best_week` SHALL ser `null`.

#### Scenario: Semana ISO recortada por el periodo

- **WHEN** el rango es `2026-03-04` (miércoles) a `2026-03-10` (martes) y la mayor suma está entre el lunes 2026-03-09 y el martes 2026-03-10
- **THEN** `best_week` tiene `iso_year` 2026, `iso_week` 11, `start` `"2026-03-09"`, `end` `"2026-03-10"` y la suma solo de esos dos días
- **WHEN** dos semanas empatan en la suma máxima
- **THEN** `best_week` es la más reciente
- **WHEN** el periodo no tiene ingresos
- **THEN** `best_week` es `null`

### Requirement: Mejor mes del periodo

El sistema SHALL devolver `best_month` con `month` (`YYYY-MM`), `income_cents` y `payment_count` del mes calendario con mayor suma, resolviendo empates a favor del mes más reciente. Si el rango corta un mes, SHALL considerar solo los días del rango. Sin ingresos, `best_month` SHALL ser `null`.

#### Scenario: Empate entre meses y periodo vacío

- **WHEN** el rango abarca varios meses y dos meses tienen la misma suma máxima
- **THEN** `best_month` es el mes más reciente
- **WHEN** el periodo no tiene ingresos
- **THEN** `best_month` es `null`

### Requirement: Serie temporal por granularidad

El sistema SHALL devolver `series` como buckets ordenados y contiguos que cubren todos los días de `from` a `to` sin huecos: uno por día con `day`, uno por semana ISO recortada con `week` y uno por mes calendario recortado con `month`. Cada bucket SHALL contener `start`, `end`, `income_cents` y `payment_count`, incluidos los buckets vacíos con valores 0. La cantidad de buckets nunca será mayor que 366.

#### Scenario: Serie diaria con ceros

- **WHEN** el rango es `2026-03-01` a `2026-03-04`, solo hay un ingreso el 2026-03-02 y `granularity=day`
- **THEN** `series` tiene 4 buckets con `start` igual a `end` en cada día; el del día 2 tiene 1 pago y su monto, y los demás tienen `income_cents` 0 y `payment_count` 0

#### Scenario: Buckets semanales y mensuales recortados

- **WHEN** el rango es `2026-03-04` a `2026-03-10` y `granularity=week`
- **THEN** `series` tiene 2 buckets: `"2026-03-04"` a `"2026-03-08"` y `"2026-03-09"` a `"2026-03-10"`
- **WHEN** el rango es `2026-01-15` a `2026-03-10` y `granularity=month`
- **THEN** `series` tiene 3 buckets: `"2026-01-15"` a `"2026-01-31"`, `"2026-02-01"` a `"2026-02-28"` y `"2026-03-01"` a `"2026-03-10"`

### Requirement: Desglose por categoría

El sistema SHALL devolver `categories` con una entrada por categoría con ingresos en el periodo y otra para «Sin categoría» (`category_id` `null`, `category_name` `"Sin categoría"`) si hay ingresos sin categoría. Cada entrada tendrá `category_id`, `category_name`, `income_cents`, `payment_count` y `percentage_hundredths`. Se ordenará por `income_cents` descendente con desempate determinista; sin ingresos será `[]`.

#### Scenario: Categorías propias, inactivas y sin categoría

- **WHEN** el periodo tiene 300 céntimos en una categoría inactiva propia y 100 céntimos en una categoría del sistema
- **THEN** `categories` tiene 2 entradas ordenadas por monto, con 7500 y 2500 en `percentage_hundredths`
- **WHEN** el periodo incluye ingresos sin categoría
- **THEN** aparece una entrada con `category_id` `null` y `category_name` `"Sin categoría"`
- **WHEN** el periodo no tiene ingresos
- **THEN** `categories` es `[]`

### Requirement: Porcentaje del desglose por categoría

El sistema SHALL calcular `percentage_hundredths` como el porcentaje en centésimas de punto porcentual (`10000 = 100 %`) del ingreso de la categoría sobre el total del periodo, redondeado half-up con aritmética entera. Cada fila se redondeará por separado, por lo que la suma puede ser 9999 o 10001.

#### Scenario: Porcentajes redondeados half-up

- **WHEN** hay 3 categorías con 2, 1 y 1 céntimos respectivamente, con un total de 4 céntimos
- **THEN** el porcentaje de la categoría de 2 céntimos es 5000 y los otros dos se redondean half-up a 2500 cada uno

### Requirement: Comparación con el periodo anterior

El sistema SHALL devolver `comparison` con el periodo inmediatamente anterior de igual cantidad de días calendario, conteniendo `from`, `to`, `income_cents`, `payment_count`, `difference_cents` y `percentage_hundredths`. `difference_cents` será el ingreso actual menos el anterior. Con ingreso anterior mayor que 0, `percentage_hundredths` será la variación porcentual en centésimas con signo y redondeo half-up sobre el valor absoluto; si el anterior es 0 será `null`.

#### Scenario: Periodo anterior de igual duración

- **WHEN** se consulta `from=2026-03-11&to=2026-03-20` (10 días)
- **THEN** `comparison.from` es `"2026-03-01"` y `comparison.to` es `"2026-03-10"`
- **WHEN** el actual suma 1500 céntimos y el anterior 1000
- **THEN** `difference_cents` es 500 y `percentage_hundredths` es 5000
- **WHEN** el actual suma 500 y el anterior 1000
- **THEN** `difference_cents` es -500 y `percentage_hundredths` es -5000

#### Scenario: Periodo anterior sin ingresos

- **WHEN** el periodo anterior no tiene ingresos en la moneda actual
- **THEN** `comparison.income_cents` es 0, `comparison.payment_count` es 0, `difference_cents` es el ingreso actual y `percentage_hundredths` es `null`

### Requirement: Moneda actual y aviso de otra moneda

El sistema SHALL calcular todas las métricas solo con ingresos del usuario autenticado cuya moneda sea la actual de su perfil. `other_currency_count` SHALL ser la cantidad histórica total de ingresos del usuario en otras monedas, sin limitarla al periodo ni incluirla en ninguna métrica.

#### Scenario: Aislamiento de moneda

- **WHEN** el perfil está en `USD` y el usuario tiene ingresos en `USD` y en `PEN` dentro del periodo y fuera de él
- **THEN** las métricas, serie, categorías y comparación solo incluyen los ingresos propios en `USD`
- **AND** `other_currency_count` cuenta todos los ingresos propios en monedas distintas de `USD`
- **WHEN** el usuario cambia su perfil a `PEN` y repite la consulta
- **THEN** las métricas solo incluyen sus ingresos en `PEN` y `other_currency_count` cuenta los de `USD`

### Requirement: Zona horaria del perfil y aislamiento entre usuarios

El sistema SHALL determinar la fecha de hoy y el periodo por defecto con la zona horaria del perfil, reflejando los cambios en la siguiente consulta. Ningún ingreso de otro usuario SHALL influir en las métricas.

#### Scenario: Cambio de día en el límite UTC

- **WHEN** en UTC es 1 de enero de 2026 a las 02:00 y el perfil tiene zona horaria `America/Lima`, donde aún es 31 de diciembre de 2025
- **THEN** la consulta sin parámetros usa diciembre de 2025 como periodo por defecto y calcula los días transcurridos con esa fecha local

#### Scenario: Aislamiento entre usuarios

- **WHEN** otro usuario tiene ingresos en la misma moneda y periodo
- **THEN** sus ingresos no aparecen en ninguna métrica ni en `other_currency_count`

### Requirement: Cálculo sin consultas N+1

El cálculo de `GET /api/v1/stats/overview` SHALL resolverse con una cantidad constante de consultas a la base de datos, independiente de la cantidad de ingresos, categorías o buckets de la serie.

#### Scenario: Muchos datos y buckets

- **WHEN** el usuario tiene ingresos en muchas categorías y consulta un rango de 366 días con granularidad diaria
- **THEN** la cantidad de consultas a la base de datos es la misma que con pocos ingresos y un rango de un día, sin una consulta por categoría ni por bucket

### Requirement: Ruta y navegación de Estadísticas

El sistema SHALL ofrecer la ruta protegida `/stats` y una entrada «Estadísticas» en el menú lateral autenticado. Sin sesión, `/stats` SHALL redirigir a iniciar sesión.

#### Scenario: Acceder a Estadísticas desde el menú

- **WHEN** el usuario autenticado pulsa «Estadísticas» en el menú lateral
- **THEN** navega a `/stats`, la ruta figura activa y se muestra la página de estadísticas
- **WHEN** un cliente sin sesión abre `/stats`
- **THEN** se redirige a `/login`

### Requirement: Selector de periodo y granularidad

La página `/stats` SHALL incluir un selector de periodo con «Este mes» (por defecto), «Mes pasado», «Últimos 30 días», «Este año» y «Personalizado», y un selector de granularidad con «Día» (por defecto), «Semana» y «Mes». En «Personalizado» SHALL mostrar «Desde» y «Hasta» y aplicar el rango al confirmar, con validación de rango en cliente.

#### Scenario: Cambiar periodo y granularidad

- **WHEN** la página carga por defecto
- **THEN** se consulta el resumen con el mes actual y granularidad «Día»
- **WHEN** el usuario elige «Mes pasado», «Últimos 30 días» o «Este año»
- **THEN** la consulta usa el rango correspondiente calculado con la zona horaria de su perfil
- **WHEN** cambia la granularidad a «Semana» o «Mes»
- **THEN** la consulta incluye esa granularidad y la serie y la tabla se actualizan
- **WHEN** elige «Personalizado», completa un rango válido y confirma
- **THEN** la consulta usa ese rango y la página muestra el periodo aplicado

#### Scenario: Rango personalizado inválido

- **WHEN** el usuario indica «Desde» posterior a «Hasta» o un rango de más de 366 días y pulsa aplicar
- **THEN** se muestra «La fecha «Desde» no puede ser posterior a «Hasta».» o «El rango máximo es de 366 días.», respectivamente, y no se llama a la API

### Requirement: Contenido de la página Estadísticas

La página `/stats` SHALL mostrar el resumen de totales (ingresos, pagos registrados y promedio diario), mejores periodos, comparación con el periodo anterior, gráfico de la serie temporal y desglose por categoría, usando la moneda del perfil. El gráfico MUST ir acompañado de una tabla de datos equivalente accesible con los buckets de la serie.

#### Scenario: Datos del resumen visibles

- **WHEN** el resumen devuelve datos
- **THEN** se muestran los totales, los mejores día, semana y mes, la comparación, el gráfico de la serie y el desglose por categoría con sus porcentajes
- **WHEN** el usuario abre «Ver datos de la serie»
- **THEN** se muestra una tabla con una fila por bucket de la serie, con periodo, ingresos y cantidad de pagos

### Requirement: Estados, error y aviso de otra moneda en Estadísticas

La página `/stats` SHALL mostrar estados claros de carga, error con botón «Reintentar» y vacío cuando el periodo no tiene ingresos, y un aviso cuando `other_currency_count` sea mayor que 0. Las mutaciones de ingresos y categorías SHALL invalidar las consultas de estadísticas además de las ya existentes.

#### Scenario: Periodo vacío y aviso de otra moneda

- **WHEN** el resumen devuelve `payment_count` 0
- **THEN** la página muestra «No hay ingresos en este periodo.», los totales en 0, «Sin ingresos» en los mejores periodos y el desglose vacío
- **WHEN** `other_currency_count` es mayor que 0
- **THEN** se muestra un aviso de que hay ingresos en otra moneda que no se incluyen en las estadísticas

#### Scenario: Error de consulta e invalidación

- **WHEN** la consulta falla
- **THEN** se muestra un mensaje de error y un botón «Reintentar» que repite la consulta
- **WHEN** el usuario crea, edita o elimina un ingreso, o modifica una categoría
- **THEN** las consultas de estadísticas quedan invalidadas y la próxima visita a `/stats` solicita datos actualizados
