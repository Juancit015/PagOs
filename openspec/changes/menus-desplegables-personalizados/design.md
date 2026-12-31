# Design

## Context

Ver `proposal.md` para la motivación y `specs/form-controls/spec.md` para el contrato de comportamiento. El estado actual relevante:

- No existe un componente de selección propio en `frontend/src/shared/ui/`; los formularios y filtros usan `<select>` nativo con `inputClass` de `styles.ts`.
- Hay siete `<select>` en la aplicación: «Oficio», «Moneda», «Zona horaria» e «Idioma» en `ProfilePage.tsx`; «Categoría» en `PaymentForm.tsx`; y «Categoría» y «Orden» en `PaymentsPage.tsx`.
- `ProfilePage` y `PaymentForm` usan React Hook Form con `register`; `PaymentsPage` maneja los filtros con estado controlado (`draft`) y un formulario no nativo de RHF.
- El proyecto no usa una librería de componentes UI; ya carga Recharts y el build advierte por el tamaño de ese chunk. El estilo se resuelve con Tailwind CSS 4 y utilidades compartidas.
- Las pruebas de frontend usan Vitest + Testing Library con `fireEvent` y `apiMock.tsx`; los E2E usan Playwright y hoy llaman a `selectOption`.

## Goals / Non-Goals

**Goals:**

- Un único componente controlado de selección única, reutilizable y accesible, con panel propio y estética coherente con PagOs.
- Reemplazar todos los `<select>` actuales sin alterar el estado de formularios, filtros, payloads ni opciones especiales.
- Mantener el costo de bundle y las dependencias sin cambios, y dejar pruebas unitarias, de integración y E2E que cubran interacción con ratón y teclado.

**Non-Goals:**

- No se añade búsqueda/autocompletado dentro del menú, selección múltiple, grupos de opciones, virtualización ni posicionamiento flotante con portal.
- No se cambian labels, textos de opciones, orden de opciones, validaciones ni contratos de API.
- No se rediseñan otros controles (inputs de fecha, botones, textareas) ni la barra de filtros.
- No se incorporan librerías de UI (Radix, Headless UI, Downshift) ni se toca el backend salvo la cadena de versión.

## Decisions

### 1. Componente propio `SelectMenu` en `shared/ui`

Se crea `frontend/src/shared/ui/SelectMenu.tsx` como componente controlado con la API mínima: `id`, `value`, `options` (`{ value, label, disabled? }`), `onChange`, `onBlur?`, `disabled?`, `invalid?` y `describedBy?`. El valor es siempre `string`; las opciones con valor vacío (`""`) representan «Sin categoría» o «Todas las categorías», igual que hoy.

- **Por qué un componente propio y no una librería:** el caso es un combobox de selección única sin búsqueda ni multiselección; una librería añadiría peso al bundle (ya advertido por Recharts) y una dependencia que mantener.
- **Por qué no ocultar un `<select>` nativo:** el popup seguiría siendo el del sistema operativo y no se cumpliría el objetivo visual.
- **Alternativa descartada:** usar `<details>`/`<summary>`; no ofrece el patrón combobox ni el control de teclado y foco requerido.

### 2. Patrón ARIA de combobox de selección única

El disparador es un `<button type="button" role="combobox">` con `aria-haspopup="listbox"`, `aria-expanded`, `aria-controls`, `aria-activedescendant` cuando está abierto, `aria-invalid` y `disabled`. El panel es un `<ul role="listbox">` con `<li role="option" aria-selected>`, montado y oculto con `hidden` cuando está cerrado para que `aria-controls` siempre apunte a un elemento existente. El foco permanece en el disparador; la opción activa se comunica con `aria-activedescendant` y se resalta visualmente.

- **Por qué:** es el patrón WAI-ARIA recomendado para un select sin input de búsqueda, evita perder el foco dentro del panel y simplifica el cierre con Escape/Tab.
- **Etiqueta:** se conserva `<label htmlFor={id}>` y el botón recibe ese `id`; `label` es un elemento etiquetable válido para `button`, por lo que el nombre accesible y el clic en la etiqueta siguen funcionando. Se pasa `aria-describedby` cuando el campo tiene texto de ayuda o error si aporta contexto.
- **Opciones deshabilitadas:** se soportan en el tipo, se omiten al navegar con teclado y no se pueden elegir con clic.

### 3. Estado, teclado y cierre

El componente maneja `open` y `activeIndex` internamente; `value` y `onChange` son controlados por el consumidor. Al abrir, `activeIndex` se sitúa en la opción seleccionada o en la primera habilitada. Con el panel abierto y el foco en el disparador: flechas arriba/abajo recorren opciones habilitadas (con envolvente), Inicio/Fin saltan a los extremos, Enter/Espacio eligen la activa, Escape cierra sin cambiar el valor y Tab cierra dejando que el foco avance. Un listener de `pointerdown` en `document` cierra al pulsar fuera del contenedor. La opción activa se desplaza con `scrollIntoView({ block: 'nearest' })` dentro de un panel con altura máxima y `overflow-y-auto`.

- **Por qué el foco no entra al listbox:** mantiene un único punto de foco, evita perderlo al re-renderizar y facilita devolverlo al disparador tras seleccionar o cancelar.
- **Por qué `pointerdown` fuera:** evita que un clic en otra parte de la página deje el panel abierto y no interfiere con el clic sobre una opción (que está dentro del contenedor).
- **Trade-off:** no se implementa typeahead por letra inicial; con 16 oficios y 13 zonas horarias la navegación por flechas y el desplazamiento son suficientes. Si se pide después, se añade sin cambiar la API.

### 4. Integración con formularios y filtros

- **React Hook Form:** en `ProfilePage` y `PaymentForm` se sustituye `register(...)` por `Controller` para los campos afectados, pasando `field.value`, `field.onChange` y `field.onBlur` a `SelectMenu`. El esquema Zod, los valores por defecto y el payload no cambian. Para los catálogos se construyen opciones `{ value, label }` en el punto de uso, conservando las opciones de respaldo actuales (ocupación/zona horaria fuera de catálogo y moneda mientras carga).
- **Filtros de Ingresos:** se pasa `value={draft.categoryId}` / `value={draft.sort}` y se actualiza `draft` en `onChange`; el resto de la lógica de aplicar/limpiar filtros no cambia.
- **Estados de carga/error:** se conserva `disabled={query.isLoading}` en los controles dependientes de catálogo y se mantiene el texto de error existente debajo del control. `invalid` se deriva de `formState.errors`.
- **Opciones especiales:** «Categoría» del formulario conserva «Sin categoría» y la opción de la categoría inactiva actual; «Categoría» de filtros conserva «Todas las categorías» y el sufijo «(desactivada)» para categorías propias inactivas.

### 5. Estilo visual

El disparador reutiliza la base de `inputClass` (borde slate, fondo blanco, texto pequeño, foco esmeralda) y añade un icono de chevron que rota al abrir. El panel es absoluto bajo el disparador, con `z-20`, fondo blanco, borde slate, sombra, esquinas redondeadas y `max-h-64 overflow-y-auto`. Cada opción es una fila de ancho completo con hover/activo en slate claro, texto esmeralda y check para la seleccionada, y opacidad reducida si está deshabilitada. El contenedor raíz es `relative` y el panel `w-full`, por lo que ocupa el ancho del campo en la rejilla de filtros y en formularios de una o dos columnas.

- **Por qué sin portal:** los formularios y filtros no tienen contenedores con `overflow: hidden` ni `transform`, y el panel cabe en el flujo visual de la tarjeta; un portal añadiría cálculos de posición y manejo de scroll/resize sin beneficio actual.
- **Riesgo de recorte:** si aparece un contenedor con overflow oculto, se revisará en E2E móvil/escritorio y se podrá migrar a portal en una iteración posterior.

### 6. Pruebas y verificación

- Nuevo `SelectMenu.test.tsx`: apertura/cierre, selección con clic, teclado (flechas, Inicio/Fin, Enter/Espacio, Escape, Tab), clic fuera, deshabilitado, inválido, ARIA (`combobox`, `listbox`, `option`, `aria-expanded`, `aria-activedescendant`), check de seleccionada y `scrollIntoView` de la opción activa.
- Actualización de `ProfilePage.test.tsx`, `PaymentsPage.test.tsx` (y cualquier prueba que use `selectOption`/`getByRole('option')` sobre un select nativo): helpers para abrir el combobox y pulsar la opción; se mantienen las aserciones de payload y filtros.
- E2E: reemplazar `selectOption` en `frontend/e2e/etapa-3.spec.ts` y `etapa-4.spec.ts` por un helper de clic en el combobox y la opción; verificar al menos un flujo con teclado.
- Búsqueda final de `<select` en `frontend/src` para confirmar cobertura total (sin contar tests que comprueben ausencia).
- Verificación completa: `oxlint`, `tsc -b`, `vitest run`, `vite build` y E2E contra stack limpio; backend solo cambia versión y prueba de salud.

### 7. Versión y documentación

La iteración se cierra como parche `0.4.1` (precedente de `0.3.1` para ajustes de UI) actualizando las cadenas de versión de backend/frontend, `CHANGELOG.md`, `README.md`, `docs/ROADMAP.md`, `docs/DECISIONS.md` (nueva D-039) y `docs/ARCHITECTURE.md` si la descripción de componentes UI lo requiere.

## Risks / Trade-offs

- **Cobertura incompleta de `<select>`** → lista explícita de siete controles y búsqueda final de `<select`; cualquier select futuro debe usar `SelectMenu`.
- **Regresión de accesibilidad o foco** → pruebas unitarias de teclado/ARIA y E2E con interacción real; el foco permanece en el disparador y se devuelve explícitamente tras seleccionar/cancelar.
- **Pruebas y E2E existentes rotos por dejar de usar `<select>`** → actualizar `ProfilePage.test.tsx`, `PaymentsPage.test.tsx` y los E2E con helpers de selección antes de cerrar la tarea.
- **Panel recortado o fuera de viewport en móvil** → `max-h-64` con scroll interno y verificación E2E en viewport móvil; si un contenedor lo recorta, se evalúa portal.
- **Listas largas y opción activa fuera de vista** → `scrollIntoView({ block: 'nearest' })` al mover la opción activa y panel desplazable.
- **Integración con React Hook Form** → `Controller` mantiene el estado y `onBlur`; las pruebas de Perfil e Ingresos verifican payloads idénticos.
- **Bundle y dependencias** → sin dependencias nuevas; el componente es pequeño y no incorpora librerías de UI.

## Migration Plan

1. Crear `SelectMenu` y sus pruebas unitarias; ejecutar Vitest del componente.
2. Integrar en `PaymentForm`, `PaymentsPage` y `ProfilePage`, actualizando pruebas de integración y E2E.
3. Ejecutar lint, tipos, pruebas, build y E2E en stack limpio.
4. Actualizar versión y documentación a `0.4.1`; verificar health y `uv lock --check`.
5. Commit conventional en español y push a `main`; archivar el cambio OpenSpec tras sincronizar specs.
6. Rollback: revertir el commit de la iteración; no hay migraciones ni datos que deshacer.
