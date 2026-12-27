# dashboard Specification

## Purpose

Ofrece al usuario un resumen confiable de su mes en curso calculado en el servidor con su moneda y zona horaria, para que las cifras coincidan siempre con sus ingresos registrados.

## Requirements

### Requirement: Resumen mensual

El sistema SHALL exponer `GET /api/v1/dashboard/summary` con sesión obligatoria y parámetro opcional `month` en formato `YYYY-MM`; si se omite, usará el mes calendario actual en la zona horaria del perfil. Responderá 200 con `month`, `currency_code`, `income_cents`, `payment_count`, `elapsed_days`, `days_in_month`, `average_daily_cents`, `projection_cents`, `is_current_month`, `recent_payments` y `other_currency_count`. Un mes inválido responderá 422 `invalid_month`; sin sesión, 401.

#### Scenario: Resumen del mes actual por defecto

- **WHEN** un usuario autenticado consulta `GET /api/v1/dashboard/summary` sin parámetros
- **THEN** el sistema responde 200 con `month` igual al mes calendario actual en la zona horaria de su perfil, `is_current_month` en `true` y `currency_code` igual a la moneda actual del perfil

#### Scenario: Consultar un mes pasado

- **WHEN** el usuario consulta `GET /api/v1/dashboard/summary?month=2025-02`
- **THEN** el sistema responde 200 con `month` `"2025-02"`, `is_current_month` en `false` y `projection_cents` en `null`

#### Scenario: Mes inválido o sin sesión

- **WHEN** el usuario envía un `month` como `2026-13`, `2026-1` o texto no válido
- **THEN** el sistema responde 422 con código `invalid_month`
- **WHEN** un cliente sin sesión consulta el endpoint
- **THEN** el sistema responde 401

### Requirement: Ingresos y cantidad del mes

El sistema SHALL calcular `income_cents` como la suma de `amount_cents` y `payment_count` como la cantidad de ingresos del usuario autenticado cuya moneda sea la moneda actual de su perfil y cuyo `paid_on` esté entre el primer y el último día del mes consultado, ambos inclusive. Un mes sin ingresos SHALL devolver ambos valores en 0 y nunca incluirá ingresos de otro usuario ni de otra moneda.

#### Scenario: Mes con ingresos en la moneda del perfil

- **WHEN** el usuario tiene ingresos en su moneda actual dentro del mes consultado, ingresos en otra moneda y otro usuario tiene ingresos en la misma moneda
- **THEN** `income_cents` y `payment_count` incluyen solo los ingresos propios del usuario en su moneda actual dentro de ese mes

#### Scenario: Mes vacío

- **WHEN** el usuario no tiene ingresos en su moneda actual en el mes consultado
- **THEN** `income_cents` es 0, `payment_count` es 0 y `recent_payments` es una lista vacía

### Requirement: Días transcurridos

El sistema SHALL calcular `elapsed_days` según el mes consultado respecto a hoy en la zona horaria del perfil: si el mes ya terminó, los días calendario totales del mes; si está en curso, los días desde el primer día hasta hoy, ambos inclusive; si aún no empieza, 0. `days_in_month` SHALL ser la cantidad de días calendario del mes, considerando años bisiestos.

#### Scenario: Mes ya terminado

- **WHEN** el usuario consulta un mes anterior al actual
- **THEN** `elapsed_days` es igual a `days_in_month`, por ejemplo 29 para febrero de 2024

#### Scenario: Mes en curso o futuro

- **WHEN** el mes consulta el mes actual y hoy es el día 1
- **THEN** `elapsed_days` es 1
- **WHEN** el usuario consulta un mes posterior al actual
- **THEN** `elapsed_days` es 0

### Requirement: Promedio diario

El sistema SHALL calcular `average_daily_cents` como `income_cents` dividido entre `elapsed_days`, redondeado half-up al céntimo entero; si `elapsed_days` es 0, el promedio SHALL ser 0. El cálculo MUST usar aritmética entera sobre céntimos, nunca coma flotante.

#### Scenario: Promedio con redondeo half-up

- **WHEN** el mes tiene 3 días transcurridos y 100 céntimos de ingresos
- **THEN** `average_daily_cents` es 33
- **WHEN** el mes tiene 2 días transcurridos y 101 céntimos de ingresos
- **THEN** `average_daily_cents` es 51

#### Scenario: Promedio sin días o sin ingresos

- **WHEN** el mes aún no empieza o está vacío
- **THEN** `average_daily_cents` es 0

### Requirement: Proyección mensual

El sistema SHALL calcular `projection_cents` únicamente cuando el mes consultado es el mes en curso, como `income_cents × days_in_month ÷ elapsed_days` usando la razón exacta de ingresos entre días transcurridos, redondeada half-up al céntimo entero. Para meses pasados o futuros `projection_cents` SHALL ser `null`. La proyección es una estimación y nunca modifica datos.

#### Scenario: Proyección del mes en curso

- **WHEN** el mes en curso tiene 30 días, 25 días transcurridos y 200 000 céntimos de ingresos
- **THEN** `average_daily_cents` es 8000 y `projection_cents` es 240 000

#### Scenario: Proyección sin encadenar redondeos

- **WHEN** el mes en curso tiene 31 días, 3 días transcurridos y 100 céntimos de ingresos
- **THEN** `average_daily_cents` es 33 y `projection_cents` es 1033, calculado con la razón exacta 100 × 31 ÷ 3

#### Scenario: Proyección fuera del mes en curso

- **WHEN** el usuario consulta un mes anterior o posterior al actual
- **THEN** `projection_cents` es `null`

### Requirement: Actividad reciente

El sistema SHALL devolver en `recent_payments` hasta los últimos 5 ingresos del usuario en la moneda actual de su perfil dentro del mes consultado, ordenados por `paid_on` descendente, luego `created_at` descendente y luego `id` descendente, con la misma representación que el resto de ingresos (fecha, descripción, categoría y monto).

#### Scenario: Más de cinco ingresos en el mes

- **WHEN** el mes consultado tiene 7 ingresos del usuario en su moneda actual
- **THEN** `recent_payments` contiene exactamente 5 ingresos, los más recientes según el orden de fecha, creación e `id` descendentes

#### Scenario: Sin ingresos en el mes

- **WHEN** el mes consultado no tiene ingresos del usuario en su moneda actual
- **THEN** `recent_payments` es una lista vacía

### Requirement: Aviso de ingresos en otra moneda

El sistema SHALL devolver `other_currency_count` como la cantidad total de ingresos del usuario en monedas distintas a la moneda actual de su perfil, sin limitarla al mes consultado. Esos ingresos MUST quedar excluidos de `income_cents`, `payment_count`, `average_daily_cents`, `projection_cents` y `recent_payments`.

#### Scenario: Hay ingresos en otra moneda

- **WHEN** el perfil está en `USD` y el usuario tiene 2 ingresos en `USD` y 3 ingresos en `PEN`
- **THEN** el resumen devuelve `other_currency_count` 3 y sus métricas solo reflejan los 2 ingresos en `USD`
- **AND** al cambiar el perfil a `PEN`, el resumen devuelve `other_currency_count` 2 y sus métricas solo reflejan los 3 ingresos en `PEN`

### Requirement: Cálculo en la zona horaria del perfil

El sistema SHALL determinar el mes actual, la fecha de hoy y los días transcurridos usando la zona horaria configurada en el perfil, no la zona horaria del servidor ni la del navegador. Un cambio de zona horaria en el perfil SHALL aplicarse en la siguiente consulta del resumen.

#### Scenario: Cambio de mes en el límite UTC

- **WHEN** en UTC es 1 de enero de 2026 a las 02:00 y el perfil tiene zona horaria `America/Lima`, donde todavía es 31 de diciembre de 2025 a las 21:00
- **THEN** el resumen sin parámetros devuelve `month` `"2025-12"` e `is_current_month` en `true` para diciembre de 2025
- **AND** para `month=2026-01` devuelve `elapsed_days` 0 y `projection_cents` `null`

### Requirement: Saludo del dashboard con emoji

El encabezado del dashboard SHALL mostrar el saludo con el nombre visible del perfil en el formato `Hola, {display_name} 👋`. El emoji SHALL formar parte del texto visible del saludo y no ser una imagen.

#### Scenario: Saludo personalizado

- **WHEN** el usuario con nombre visible «Ana Pérez» abre el dashboard
- **THEN** el encabezado muestra el texto «Hola, Ana Pérez 👋»

### Requirement: Llamada a la acción única en Inicio

El dashboard SHALL ofrecer un único enlace «Registrar ingreso» dirigido a `/payments?nuevo=1`, ubicado en el encabezado de la página. El estado vacío de actividad reciente MUST informar de que no hay ingresos del mes sin mostrar un segundo enlace ni botón «Registrar ingreso».

#### Scenario: Inicio con actividad reciente

- **WHEN** el usuario tiene ingresos en el mes y se muestra la actividad reciente
- **THEN** existe un solo enlace «Registrar ingreso» en la página y apunta a `/payments?nuevo=1`
- **AND** la actividad reciente conserva el enlace «Ver todos» hacia `/payments`

#### Scenario: Inicio sin ingresos en el mes

- **WHEN** el usuario no tiene ingresos en el mes y la actividad reciente está vacía
- **THEN** el estado vacío muestra el mensaje de que aún no hay ingresos registrados
- **AND** no contiene un enlace ni botón «Registrar ingreso» adicional
- **AND** el encabezado mantiene el único enlace «Registrar ingreso» de la página
