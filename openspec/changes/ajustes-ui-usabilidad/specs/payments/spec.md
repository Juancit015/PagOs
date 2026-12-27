# Spec Delta

## ADDED Requirements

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
