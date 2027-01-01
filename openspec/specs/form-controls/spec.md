# form-controls Specification

## Purpose

Define el comportamiento visual, de accesibilidad y de interacción de los controles de formulario reutilizables de PagOs, en particular los menús desplegables personalizados de selección única que sustituyen a los `<select>` nativos en toda la aplicación.

## Requirements

### Requirement: Menú desplegable personalizado de selección única

El sistema SHALL ofrecer un control de selección única con un menú desplegable propio en lugar del popup nativo del navegador. Cerrado SHALL mostrar la etiqueta de la opción seleccionada; al abrirse SHALL mostrar un panel con las opciones disponibles y, al elegir una, actualizar el valor y cerrar el panel. Un control deshabilitado MUST NOT abrir el panel ni cambiar su valor.

#### Scenario: Abrir y seleccionar una opción

- **WHEN** el usuario pulsa el disparador del control «Oficio» y elige «Electricista» en el panel
- **THEN** el control muestra «Electricista» como opción seleccionada, actualiza el valor del formulario y cierra el panel
- **AND** el panel ya no está visible

#### Scenario: Control deshabilitado

- **WHEN** el catálogo aún se está cargando y el control está deshabilitado
- **THEN** el disparador aparece deshabilitado y no abre el panel ni con clic ni con teclado
- **AND** conserva la etiqueta de la opción que tenía seleccionada

### Requirement: Cobertura global y conservación de opciones

Todos los controles de selección de la aplicación SHALL usar el menú desplegable personalizado: Perfil («Oficio», «Moneda», «Zona horaria» e «Idioma») e Ingresos («Categoría» del formulario y «Categoría» y «Orden» de los filtros). MUST conservarse los mismos valores, etiquetas, orden, opciones especiales y datos enviados a la API, sin dejar `<select>` nativos visibles.

#### Scenario: Perfil conserva opciones y envío

- **WHEN** el usuario elige «Otro» en «Oficio», completa el detalle y guarda cambios con «Moneda» USD, «Zona horaria» America/Bogota e «Idioma» Español
- **THEN** el formulario muestra «Detalle del oficio» y envía a `PATCH /api/v1/profile` los mismos valores que antes del cambio de control

#### Scenario: Filtros de Ingresos conservan opciones especiales

- **WHEN** el usuario elige una categoría propia inactiva en «Categoría» y «Mayor monto primero» en «Orden» y pulsa «Aplicar filtros»
- **THEN** la opción inactiva se muestra como «{nombre} (desactivada)» y la petición incluye su `category_id` y `sort=amount_desc`
- **AND** el resumen de filtros activos muestra la categoría y el orden elegidos

#### Scenario: Formulario conserva la categoría inactiva actual

- **WHEN** el usuario edita un ingreso cuya categoría fue desactivada
- **THEN** el menú de «Categoría» incluye y muestra seleccionada esa categoría con el sufijo «(desactivada)»
- **AND** guardar sin cambiarla envía el mismo `category_id`

### Requirement: Accesibilidad y etiquetado

El control SHALL exponer la semántica de un combobox de selección única: la etiqueta visible MUST nombrar el control, el disparador SHALL comunicar si está expandido, deshabilitado o inválido, y el panel SHALL exponer las opciones con su estado de selección. Al abrir el panel, la opción seleccionada o, si no la hay, la primera opción disponible SHALL quedar como opción activa.

#### Scenario: Nombre accesible y estado expandido

- **WHEN** el usuario enfoca o abre el control «Oficio»
- **THEN** el control se identifica con el nombre accesible «Oficio», informa `aria-expanded` falso cuando está cerrado y verdadero cuando está abierto
- **AND** el panel asociado expone las opciones y solo la seleccionada tiene `aria-selected` verdadero

#### Scenario: Estado inválido y foco desde la etiqueta

- **WHEN** el formulario muestra un error de validación en el campo y el usuario pulsa su etiqueta visible
- **THEN** el control comunica `aria-invalid` verdadero y la etiqueta lleva el foco al disparador

### Requirement: Interacción con teclado y cierre

El menú SHALL ser operable solo con teclado: Enter, Espacio o flecha abajo abren el panel; flechas arriba y abajo, Inicio y Fin mueven la opción activa; Enter o Espacio seleccionan; Escape cierra sin cambiar la selección y devuelve el foco al disparador; Tab cierra el panel. Un clic fuera del control MUST cerrar el panel sin cambiar la selección.

#### Scenario: Seleccionar con teclado

- **WHEN** el usuario enfoca el disparador, pulsa Enter para abrir, recorre las opciones con flechas y pulsa Enter sobre «Electricista»
- **THEN** el valor cambia a «Electricista», el panel se cierra y el foco vuelve al disparador

#### Scenario: Cancelar con Escape

- **WHEN** el usuario abre el panel, mueve la opción activa y pulsa Escape
- **THEN** el panel se cierra sin modificar el valor seleccionado y el foco permanece en el disparador

#### Scenario: Cerrar al pulsar fuera o tabular

- **WHEN** el panel está abierto y el usuario pulsa fuera del control o pulsa Tab
- **THEN** el panel se cierra sin cambiar la selección

### Requirement: Estilo coherente y estados visuales

El panel SHALL renderizarse como un elemento propio de la interfaz con la paleta esmeralda y slate de PagOs, sin depender del aspecto del sistema operativo. MUST mostrar estados hover y activo, una marca de verificación en la opción seleccionada, foco visible en el disparador y desplazamiento interno cuando la lista es larga.

#### Scenario: Opción seleccionada y foco visible

- **WHEN** el usuario abre el menú con teclado
- **THEN** el disparador muestra un anillo de foco visible y la opción seleccionada muestra una marca de verificación
- **AND** la opción activa se distingue visualmente de las demás

#### Scenario: Lista larga con desplazamiento

- **WHEN** el usuario abre el menú «Oficio», que contiene las dieciséis opciones del catálogo
- **THEN** el panel limita su altura y permite desplazarse internamente
- **AND** al recorrer con el teclado la opción activa permanece visible dentro del panel
