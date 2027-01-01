# Design

## Context

Ver `proposal.md` para la motivación y `specs/imports/spec.md` para el contrato de comportamiento. El estado actual relevante:

- `backend/app/modules/` sigue el patrón `router -> service -> repository` con modelos SQLAlchemy, schemas Pydantic y errores `AppError` (`{code, message}`). No existe aún el módulo `imports` ni las tablas asociadas.
- `backend/app/modules/payments/models.py` ya define `Payment.source` (`manual`/`import`) y `Payment.import_id` nullable **sin FK**, preparados para la Etapa 5 (D-033). `MAX_AMOUNT_CENTS = 99_999_999_999` y el límite de descripción de 200 caracteres ya están definidos en el módulo de pagos.
- `backend/app/models_registry.py` registra los modelos para Alembic SQLAlchemy; la última migración es `0003_categories_payments.py`.
- `backend/pyproject.toml` no incluye todavía `openpyxl` ni `pandas`. `docs/ARCHITECTURE.md` describe el esquema previsto de `imports`/`import_rows`, los endpoints y la validación de uploads; `docs/DECISIONS.md` fija la importación determinista, vista previa, expiración a 24 h y confirmación idempotente (D-016, D-017).
- El backend ya tiene un patrón de subida de archivos en `users/router.py` (lectura acotada a `max_*_bytes + 1`, `413` si excede) y `core/config.py` centraliza límites. El frontend no tiene aún ruta `/imports`; usa React Router, TanStack Query, `SelectMenu` y estilos compartidos en `shared/ui/styles.ts`.
- `frontend/src/shared/api/client.ts` soporta `formData` internamente pero no expone un helper `apiPostForm`; hay que añadirlo para el upload multipart.
- Las pruebas backend usan PostgreSQL real con transacción revertida por prueba (`tests/conftest.py`) y `TestClient`; las de frontend usan Vitest + Testing Library con `apiMock.tsx`; las E2E usan Playwright con el stack en Docker.

## Goals / Non-Goals

**Goals:**

- Implementar el flujo completo de importación CSV/XLSX en backend y frontend reutilizando los patrones existentes de módulos, tests y UI.
- Garantizar determinismo, límites estrictos de archivo, aislamiento por usuario, ausencia de almacenamiento del original, confirmación transaccional e idempotente y expiración de borradores.
- Mantener las reglas monetarias y de fechas existentes (céntimos enteros, zona horaria del perfil, categorías visibles, moneda del perfil).
- Añadir la menor dependencia posible y dejar pruebas con fixtures representativos.

**Non-Goals:**

- No se implementa mapeo asistido por IA (Etapa 6b), ni chat, ni OCR/PDF ni `.xls`.
- No se almacenan archivos originales ni se ofrece descarga del archivo subido.
- No se crean categorías ni se cambian reglas de pagos manuales, dashboard o estadísticas.
- No se añade edición de filas importadas ni reimportación desde una importación confirmada.
- No se implementa borrado en cascada de cuentas (Etapa 7), aunque las FK usan `ON DELETE CASCADE`/`SET NULL` coherentes.

## Decisions

### 1. Módulo `imports` con separación parser / servicio / repositorio

Se crea `backend/app/modules/imports/` con:

- `models.py`: `Import` e `ImportRow`.
- `parser.py`: lectura y decodificación de CSV/XLSX, extracción de encabezados/filas crudas, límites y utilidades puras de normalización (fechas, montos, descripción, categoría, clave de duplicado).
- `repository.py`: consultas y persistencia de importaciones, filas y pagos candidatos a duplicado.
- `service.py`: casos de uso (crear borrador, mapear/recalcular, previsualizar, confirmar, descartar, historial), reglas de expiración y transacción.
- `schemas.py` y `router.py`: contrato HTTP y serialización.

Se registra el router en `backend/app/api/router.py` y los modelos en `backend/app/models_registry.py`.

- **Por qué:** respeta la arquitectura modular existente y separa el parseo puro (fácil de probar) de las reglas de negocio y la persistencia.
- **Alternativa descartada:** poner la lógica en `payments`; mezclaría responsabilidades y acoplaría el importador al router de ingresos.

### 2. Esquema de datos y migración `0004_imports`

Se añade `backend/alembic/versions/0004_imports.py` con:

- Tabla `imports`: `id UUID PK`, `user_id UUID NOT NULL FK users ON DELETE CASCADE`, `original_filename VARCHAR(255) NOT NULL`, `file_hash CHAR(64) NOT NULL`, `status VARCHAR(12) NOT NULL CHECK status IN ('draft','confirmed','discarded')`, `mapping JSONB NULL`, `columns JSONB NOT NULL` (encabezados normalizados/índice para mapear aunque falte el archivo), `skip_duplicates BOOL NOT NULL DEFAULT true`, `currency_code CHAR(3) NOT NULL`, `row_count INT NOT NULL DEFAULT 0`, `imported_count INT NOT NULL DEFAULT 0`, `skipped_count INT NOT NULL DEFAULT 0`, `error_count INT NOT NULL DEFAULT 0`, `created_at TIMESTAMPTZ NOT NULL`, `expires_at TIMESTAMPTZ NOT NULL`, `confirmed_at TIMESTAMPTZ NULL`; índice `(user_id, created_at DESC)`.
- Tabla `import_rows`: `id BIGSERIAL PK`, `import_id UUID NOT NULL FK imports ON DELETE CASCADE`, `row_number INT NOT NULL`, `raw JSONB NOT NULL`, `parsed_date DATE NULL`, `parsed_amount_cents BIGINT NULL`, `parsed_description VARCHAR(200) NULL`, `parsed_category_name VARCHAR(80) NULL`, `category_id UUID NULL FK categories ON DELETE SET NULL`, `status VARCHAR(12) NOT NULL CHECK status IN ('valid','error','duplicate','imported','skipped')`, `error_message VARCHAR(300) NULL`, `duplicate_of_payment_id UUID NULL FK payments ON DELETE SET NULL`, `payment_id UUID NULL FK payments ON DELETE SET NULL`; índice único `(import_id, row_number)` e índice por `import_id`.
- En `payments`: FK `import_id -> imports.id ON DELETE SET NULL` e índice opcional `(import_id)` para consultas de origen.

`columns` se añade al esquema previsto en `docs/ARCHITECTURE.md` para poder mostrar el mapeo y recalcular sin conservar el archivo. El `raw` de cada fila guarda un objeto JSON con los valores originales indexados por índice de columna (y su texto), lo que permite recalcular con otro mapeo sin el archivo. El aviso de categoría no encontrada se deriva de `parsed_category_name IS NOT NULL AND category_id IS NULL` en filas `valid`, sin columna extra.

- **Por qué guardar `columns` y `raw`:** el archivo original no se conserva por privacidad y límites; para permitir remapear y auditar el snapshot se necesitan los encabezados y valores crudos.
- **Alternativa descartada:** guardar el archivo en `uploads/`; incumple el requisito de no almacenar originales y añade riesgo de seguridad.
- **Migración:** `downgrade` elimina la FK e índice de `payments.import_id`, y luego las tablas `import_rows` e `imports`.

### 3. Dependencias: `openpyxl` y CSV con biblioteca estándar

Se añade `openpyxl` a las dependencias de `backend/pyproject.toml` y se actualiza `uv.lock`. Los CSV se leen con el módulo estándar `csv` sobre bytes decodificados; los XLSX con `openpyxl.load_workbook(..., read_only=True, data_only=True)`.

- **Por qué no `pandas`:** con 5 000 filas y 50 columnas no aporta valor frente a `csv` + `openpyxl`; evita una dependencia muy pesada y el riesgo de inferencia silenciosa de tipos/fechas. La detección y validación deben ser explícitas y deterministas.
- **Consecuencia:** se actualiza `docs/ARCHITECTURE.md` (fila de stack de archivos) y se registra la decisión en `docs/DECISIONS.md` en la implementación.
- **Alternativa considerada:** `pandas` según D-005/D-016; se pospone por peso y comportamiento de parseo menos controlable. Si en el futuro se necesita para analítica, puede añadirse sin cambiar el contrato HTTP.

### 4. Lectura segura y límites

- En `POST /imports` se lee `file` en memoria con límite `max_import_bytes + 1` (config `max_import_bytes = 2 * 1024 * 1024`). Si excede: `413 file_too_large`. Se valida extensión `.csv`/`.xlsx` y tipo declarado; `.xls` o extensiones ajenas: `415 unsupported_file_type`.
- **CSV:** se intenta `utf-8-sig` (cubre UTF-8 con y sin BOM) y, si falla `UnicodeDecodeError`, `cp1252`; si también falla: `422 invalid_import_file`. Se parsea con `csv.reader` sobre `io.StringIO(newline="")`; se rechazan filas con más de 50 columnas y más de 5 000 filas de datos no vacías. La fila 1 son encabezados; se recortan espacios y se ignoran filas completamente vacías conservando el número de fila original para los mensajes.
- **XLSX:** antes de abrir con `openpyxl`, se valida que el contenido sea un ZIP legible y se inspeccionan los tamaños descomprimidos de sus entradas para rechazar expansiones desproporcionadas (límite de seguridad, p. ej. 50 MB totales) y evitar zip bombs. Se carga con `read_only=True, data_only=True`, se toma `wb.worksheets[0]` y se rechazan hojas que excedan 50 columnas o 5 000 filas de datos. Errores de formato/corrupción/hoja vacía: `422 invalid_import_file`.
- Los valores de celda se normalizan a texto para `raw` (fechas ISO o texto original, números sin notación científica cuando sea posible); nunca se evalúan fórmulas. El upload se limita por tamaño antes de abrir el libro.
- **Por qué en memoria:** el máximo es 2 MB; no hace falta tocar disco y se garantiza que el original no se persiste.
- **Riesgo de zip bomb:** mitigado con la comprobación previa de entradas ZIP; `openpyxl` además se ejecuta sobre datos ya acotados.

### 5. Parseo de columnas y normalización

- La detección automática normaliza cada encabezado (recorte, minúsculas, sin tildes, espacios colapsados) y compara contra alias:
  - fecha: `fecha`, `date`, `fecha pago`, `paid_on`;
  - monto: `monto`, `importe`, `pago`, `amount`, `total`;
  - descripción: `descripción`, `descripcion`, `concepto`, `detalle`, `description`;
  - categoría: `categoría`, `categoria`, `tipo`, `category`.
  Se asigna la primera coincidencia por rol; el mapeo usa índices de columna (0..N-1) para tolerar encabezados repetidos o vacíos. Si falta fecha o monto, `mapping` queda con los campos detectados y `pending_mapping=true` en la respuesta; las filas crudas se guardan con estado `error` y mensaje «Mapeo pendiente» hasta que el usuario envíe un mapeo válido, momento en que se recalculan.
- **Fechas:** si el valor ya es `date`/`datetime` de XLSX se usa su fecha; si es texto, se aceptan `dd/mm/aaaa`, `d/m/aa`, `aaaa-mm-dd` y `dd-mm-aaaa` (con `/` o `-` según corresponda), convirtiendo años de 2 dígitos a 2000+aa. Ante ambigüedad se interpreta día/mes. Se rechazan fechas inválidas y futuras comparando con `today` en `ZoneInfo(profile.timezone)` (helper `_today_for_profile`).
- **Montos:** parser de texto sin `float`: admite espacios, prefijos `S/`, `$`, `€` y símbolo de moneda; decide separador decimal (si hay ambos, el último es decimal; si solo hay coma seguida de 1-2 dígitos al final es decimal; si no, coma como millar), exige positivo, hasta 2 decimales significativos y rango `1..MAX_AMOUNT_CENTS`. Se convierte a céntimos con aritmética entera/`Decimal` y se rechaza cualquier resto no representable. No se usa la moneda del prefijo.
- **Descripción:** `strip`; vacía o `None` se guarda `None`; más de 200 caracteres es error de fila (no se trunca).
- **Categoría:** se comparan nombres normalizados (minúsculas, sin tildes, espacios colapsados) contra categorías visibles del usuario (sistema activas o propias activas) cargadas una vez; si no coincide se guarda `parsed_category_name` tal cual (recortado a 80) sin `category_id` y la fila es válida con aviso.
- **Clave de duplicado:** `(paid_on, amount_cents, normalized_description)` donde `normalized_description = strip_accents(description or "").casefold()` con espacios colapsados. Se consultan los pagos existentes del usuario para las fechas presentes en el archivo en una sola consulta (`paid_on IN (...)` de fechas únicas) y se construye un set en memoria; se recorre el archivo en orden y las apariciones posteriores se marcan `duplicate`. `skip_duplicates` decide si se omiten o se importan, pero las filas duplicadas conservan su estado `duplicate` en la vista previa y el contador.
- **Por qué:** replica exactamente las reglas de `docs/SPEC.md` 6.6 con aritmética segura y sin inferencia implícita.

### 6. Estados, expiración y confirmación

- Estados de `Import`: `draft` (editable/confirmable hasta `expires_at`), `confirmed`, `discarded`.
- Estados de `ImportRow`: `valid`, `error`, `duplicate`, `imported`, `skipped`.
- `expires_at = created_at + 24 h`; todos los accesos de servicio comprueban `now >= expires_at` con un helper `_utcnow()` parcheable en pruebas (como en dashboard). Si un borrador está vencido se marca `discarded` (persistido) y las operaciones de mapeo/confirmación responden `409 import_expired`.
- `DELETE /imports/{id}` sobre `draft` marca `discarded` y responde `204`; sobre `confirmed` responde `409 import_not_draft`; sobre `discarded` es idempotente `204`; sobre ajeno/inexistente `404`.
- **Confirmación (`POST /imports/{id}/confirm`)**:
  1. Busca la importación del usuario con `SELECT ... FOR UPDATE` para serializar confirmaciones concurrentes.
  2. Si no existe: `404`; si `confirmed`: `409 import_already_confirmed`; si `discarded` o expirada: `409` (marcando `discarded` si vencía).
  3. Dentro de la misma transacción, revalida el perfil actual (moneda y categorías visibles) y recalcula las filas desde `raw` + `mapping` si es necesario, manteniendo las reglas del momento de creación: moneda del perfil actual, categoría visible actual (si dejó de estar visible pasa a «Sin categoría» con aviso). Las filas `error` nunca se importan.
  4. Inserta un `Payment` por cada fila `valid` (o `duplicate` si `skip_duplicates=false`) con `source="import"`, `import_id`, moneda del perfil, fechas/montos/descripción/categoría resueltos; asigna `payment_id` a la fila y la marca `imported`; marca el resto de filas no importadas como `skipped` (errores permanecen `error`).
  5. Actualiza `status="confirmed"`, `confirmed_at`, `currency_code` y contadores; hace `commit` único. Cualquier excepción hace rollback completo y se propaga como error.
  6. Un segundo intento (secuencial o concurrente) ve `confirmed` y responde `409` sin crear pagos.
- **Por qué `SELECT FOR UPDATE` y no una bandera en memoria:** la idempotencia debe sostenerse ante reintentos y peticiones concurrentes en PostgreSQL; el bloqueo por fila es simple y suficiente.
- **Alternativa descartada:** clave de idempotencia externa en cabecera; el estado de la importación ya es el recurso idempotente y el contrato pide `409` en el segundo intento.

### 7. Contrato HTTP

Todos los endpoints requieren `CurrentUser` y filtran por `user_id`; recurso ajeno o inexistente = `404 import_not_found`.

| Método y ruta | Uso |
|---|---|
| `POST /api/v1/imports` | Subida multipart `file`; `201` con detalle (columnas, mapeo, resumen, estado). |
| `GET /api/v1/imports?limit&offset` | Historial propio paginado (`limit` 1-100, defecto 20) con `{items,total,limit,offset}`. |
| `GET /api/v1/imports/{id}` | Detalle con columnas, mapeo, `skip_duplicates`, moneda, resumen, `pending_mapping`, `expires_at`, `confirmed_at`. |
| `GET /api/v1/imports/{id}/rows?limit&offset&status?` | Filas paginadas con `row_number`, `raw`, interpretación, `status`, `error_message`, `warning`, categoría resuelta y `payment_id`; `{items,total,limit,offset}`. |
| `PUT /api/v1/imports/{id}/mapping` | Cuerpo `{mapping:{date,amount,description,category}, skip_duplicates?}`; valida índices existentes, exige fecha y monto, recalcula y devuelve detalle. |
| `POST /api/v1/imports/{id}/confirm` | Cuerpo opcional `{skip_duplicates?}`; confirma y devuelve detalle `200`; `409` si ya confirmada/expirada/no es borrador. |
| `DELETE /api/v1/imports/{id}` | Descarta borrador (`204`); `409` si confirmada. |

Mapa de errores coherente con `core/errors.py`: `401 unauthenticated`, `404 import_not_found`, `409 import_expired` / `import_already_confirmed` / `import_not_draft`, `413 file_too_large`, `415 unsupported_file_type`, `422 invalid_import_file` / `invalid_mapping` / `validation_error`.

### 8. Frontend: asistente en `/imports`

- Añadir ruta protegida `/imports` en `frontend/src/app/router.tsx` y entrada «Importar» con icono propio en `AppLayout.tsx` (`icons.tsx`).
- `frontend/src/shared/api/client.ts`: añadir `apiPostForm<T>(path, formData)` reutilizando `request(..., {formData})`. Tipos en `shared/types.ts` (`ImportSummary`, `ImportDetail`, `ImportRow`, `ImportListResponse`, etc.).
- `frontend/src/features/imports/`:
  - `api.ts`: subir (`FormData` con `file`), listar, obtener, filas paginadas, actualizar mapeo/`skip_duplicates`, confirmar, descartar.
  - `ImportsPage.tsx`: cabecera, zona de subida accesible (`input type="file" accept=".csv,.xlsx"` + etiqueta visible y ayuda), validación previa de extensión y tamaño (2 MB) con mensaje específico, estados de carga/error; asistente de pasos según estado del borrador (mapeo → vista previa → confirmar) y panel de historial con acción de descartar borradores. Permite volver a empezar/otra importación.
  - `MappingStep.tsx`: cuatro `SelectMenu` (Fecha, Monto, Descripción, Categoría) con opción «Sin columna» (`""`) para los opcionales, opciones con índice de columna y etiqueta de encabezado; valida fecha/monto en cliente antes de enviar.
  - `PreviewStep.tsx`: resumen con contadores (válidas, con error, duplicadas, importadas, omitidas), casilla/control accesible «Importar duplicadas» que actualiza `skip_duplicates` y refresca filas/resumen, tabla responsive con número de fila, fecha/monto/descripción/categoría interpretados, estado textual y mensaje de error/aviso, paginación de filas; botón Confirmar deshabilitado mientras envía y oculto si no está en `draft`.
  - `ImportResult.tsx` / estados: tras confirmar muestra resumen final y enlace a Ingresos; en `409` recarga el detalle y muestra el mensaje de la API.
  - Historial: lista de importaciones con archivo, fecha, estado, contadores y, para borradores, botón de descartar; permite abrir una importación para ver su vista previa/snapshot.
- Tras confirmar se invalida `['imports']`, `['imports', id]` y también `['payments']`, `['dashboard']`, `['stats']` y `['categories']` para reflejar los pagos sin recargar.
- Estilo con `shared/ui/styles.ts` y Tailwind existente; estados no dependen solo del color (texto/icono), tablas con `overflow-x-auto`, etiquetas accesibles y foco visible. Reutiliza `Alert` y `SelectMenu`; no se añaden librerías UI.

### 9. Pruebas

- **Backend:** nuevas pruebas en `backend/tests/test_imports.py` (API) y `backend/tests/test_import_parser.py` (parseo puro si se separa), con fixtures en `backend/tests/fixtures/imports/`: CSV UTF-8 con BOM, CSV `cp1252`, CSV con encabezados alternativos, archivo con fechas ambiguas/montos con coma/errores/duplicados, y XLSX de dos hojas. Cubrir: auth, límites 2 MB/5 000 filas/50 columnas, `.xls`/corrupto, mapeo automático y manual, fechas y montos, descripción/categorías, duplicados contra existentes y dentro del archivo, `skip_duplicates`, vista previa paginada, expiración con `_utcnow` parcheado, confirmación transaccional e idempotente (doble confirmación `409`), aislamiento entre usuarios/admin, descarte, historial y reflejo en dashboard/payments con borrado posterior del pago.
- **Frontend:** `frontend/src/features/imports/ImportsPage.test.tsx` con Vitest + Testing Library + `apiMock` (mock de `fetch` multipart): validación de extensión/tamaño, flujo de subida/mapeo/vista previa/confirmación, cambio de duplicados, error `409`, historial y descarte, invalidación de queries.
- **E2E:** `frontend/e2e/etapa-5.spec.ts` con Playwright: registro/inicio de sesión, navegación a `/imports`, subida de CSV (contenido generado en memoria o fixture E2E), mapeo/vista previa, confirmación y comprobación en Ingresos/Dashboard; correr contra stack limpio.
- **Verificación:** backend `ruff check`, `ruff format --check`, `mypy app tests`, `pytest -q`; frontend `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`; E2E con Playwright.

### 10. Versión y documentación

La etapa se publica como versión menor `0.5.0` en `backend/app/__init__.py`, `backend/pyproject.toml`, `backend/uv.lock`, `backend/tests/test_health.py`, `frontend/package.json`, `frontend/package-lock.json` y `frontend/src/shared/version.ts`. Se actualizan `CHANGELOG.md`, `README.md`, `docs/ROADMAP.md` (estado de Etapa 5), `docs/ARCHITECTURE.md` (dependencias de archivos, tablas/columnas reales y contratos de importación), `docs/SPEC.md` si algún detalle necesita precisión y `docs/DECISIONS.md` con la decisión de parser (sin `pandas`) y del contrato de importación.

## Risks / Trade-offs

- **Cambio de perfil entre carga y confirmación** (moneda/categorías) → la confirmación revalida con el perfil y categorías vigentes antes de insertar; la respuesta y el snapshot final reflejan lo aplicado.
- **Archivos XLSX maliciosos o zip bomb** → límite de 2 MB en memoria, validación ZIP y tamaño descomprimido acotado antes de `openpyxl`, solo primera hoja y sin evaluar fórmulas.
- **Doble confirmación concurrente** → `SELECT ... FOR UPDATE` por importación dentro de la transacción; el segundo intento recibe `409`.
- **Duplicados con volumen** → una consulta de pagos candidatos por fechas únicas del archivo y set en memoria; sin N+1 por fila.
- **Sin `pandas` se pierde comodidad para formatos exóticos** → el alcance exige CSV y XLSX simples; el parser explícito es más testeable y predecible. Se documenta la decisión.
- **Filas pendientes de mapeo almacenadas como `error`** → la API expone `pending_mapping=true` y la UI muestra el paso de mapeo en lugar de un resumen de errores; al mapear se recalculan todos los estados. Es una simplificación coherente con el check de estados de la tabla.
- **Borradores vencidos no se purgan de inmediato** → se marcan `discarded` de forma perezosa al consultarlos o operar con ellos; el historial los muestra como descartados y la confirmación los rechaza.
- **Snapshot tras borrar pagos** → `import_rows.payment_id` y `payments.import_id` usan `ON DELETE SET NULL`; el snapshot de filas permanece y el historial no se rompe.

## Migration Plan

1. Aplicar la migración `0004_imports` en orden tras `0003_categories_payments`; `alembic upgrade head`.
2. Desplegar backend con la nueva dependencia `openpyxl` instalada (`uv sync`) y el módulo `imports` registrado.
3. Desplegar frontend con la ruta/navegación `/imports`.
4. Rollback: `alembic downgrade 0003_categories_payments` elimina las tablas `import_rows`/`imports` y la FK de `payments.import_id` (los pagos existentes se conservan; sus `import_id` quedarían sin referencia). En código, revertir los cambios de módulo, router y frontend. No hay datos previos de importaciones que migrar.

## Open Questions

Ninguna bloqueante. El detalle exacto de textos de ayuda y estilos visuales puede ajustarse durante la implementación sin cambiar los contratos de `specs/imports/spec.md`.
