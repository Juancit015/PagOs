# Spec Delta

## ADDED Requirements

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
