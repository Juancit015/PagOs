# Spec Delta

## Purpose

Permite importar ingresos existentes desde archivos CSV y XLSX de forma determinista, con mapeo de columnas, vista previa de errores y duplicados, confirmación transaccional idempotente e historial aislado por usuario.

## ADDED Requirements

### Requirement: Carga de archivo CSV o XLSX

`POST /api/v1/imports` SHALL aceptar un único archivo multipart `.csv` o `.xlsx` de un usuario autenticado y crear un borrador con su análisis inicial. MUST rechazar `.xls`, extensiones no admitidas, archivos corruptos o contenido que no corresponda al formato declarado. El nombre original solo se conserva como metadato.

#### Scenario: Subir un CSV válido

- **WHEN** un usuario autenticado sube un archivo `.csv` válido en `POST /api/v1/imports`
- **THEN** la API responde `201` con un borrador en estado `draft`, su resumen inicial y el mapeo detectado

#### Scenario: Subir un XLSX válido

- **WHEN** un usuario autenticado sube un archivo `.xlsx` válido
- **THEN** la API responde `201` con un borrador que interpreta los encabezados y filas de la primera hoja

#### Scenario: Formato no admitido o archivo corrupto

- **WHEN** el usuario sube un `.xls`, un archivo con extensión distinta de `.csv`/`.xlsx` o un archivo dañado
- **THEN** la API rechaza la carga con `415` o `422` sin crear borrador

#### Scenario: Carga sin sesión

- **WHEN** un cliente sin sesión envía `POST /api/v1/imports`
- **THEN** la API responde `401`

### Requirement: Límites de archivo y datos originales

El archivo MUST pesar como máximo 2 MB, contener como máximo 5 000 filas de datos y 50 columnas, con la fila 1 reservada para encabezados. Al exceder un límite SHALL rechazarse sin crear borrador (`413` por tamaño, `422` por filas o columnas). El contenido original MUST NOT almacenarse; solo nombre, hash SHA-256, metadatos, mapeo y filas normalizadas.

#### Scenario: Archivo demasiado grande

- **WHEN** el usuario sube un archivo de más de 2 MB
- **THEN** la API responde `413` con código de error y no crea borrador

#### Scenario: Exceso de filas o columnas

- **WHEN** el archivo contiene más de 5 000 filas de datos o más de 50 columnas
- **THEN** la API responde `422` y no crea borrador

#### Scenario: El archivo original no queda almacenado

- **WHEN** finaliza una carga válida
- **THEN** no existe ningún archivo del usuario en el directorio de subidas y solo se guardan los metadatos y las filas normalizadas

### Requirement: Codificación CSV y lectura XLSX

Los `.csv` SHALL decodificarse como UTF-8 con o sin BOM y, si falla la decodificación, como `cp1252`; si tampoco resulta legible MUST rechazarse. Los `.xlsx` SHALL validarse como libro Office/ZIP legible y leerse únicamente de la primera hoja, ignorando las hojas adicionales.

#### Scenario: CSV en UTF-8 con BOM

- **WHEN** se carga un CSV codificado en UTF-8 con BOM y tildes en los encabezados
- **THEN** las columnas y textos se interpretan sin caracteres corruptos

#### Scenario: CSV en cp1252

- **WHEN** se carga un CSV que no es UTF-8 válido pero sí `cp1252`
- **THEN** el archivo se decodifica con `cp1252` y las tildes se conservan

#### Scenario: XLSX con varias hojas

- **WHEN** se carga un libro `.xlsx` cuya primera hoja contiene los datos y la segunda otros distintos
- **THEN** solo se procesan los encabezados y filas de la primera hoja

#### Scenario: Codificación ilegible

- **WHEN** el archivo no puede decodificarse como UTF-8 ni como `cp1252`
- **THEN** la API rechaza la carga con un error de validación

### Requirement: Detección automática y mapeo manual de columnas

El análisis SHALL detectar las columnas de fecha, monto, descripción y categoría por alias conocidos (`fecha`/`date`, `monto`/`importe`/`pago`/`amount`, `descripción`/`concepto`/`detalle`, `categoría`/`tipo`), ignorando mayúsculas, tildes y espacios sobrantes. Si falta fecha o monto el borrador SHALL quedar pendiente de mapeo. `PUT /api/v1/imports/{id}/mapping` SHALL permitir fijar o cambiar las columnas y recalcular la vista previa; fecha y monto son obligatorias.

#### Scenario: Detección automática por alias

- **WHEN** el archivo tiene encabezados `Fecha`, `Importe`, `Concepto` y `Tipo`
- **THEN** el borrador asocia automáticamente esas columnas a fecha, monto, descripción y categoría

#### Scenario: Mapeo manual de columnas

- **WHEN** el usuario envía un mapeo con columnas existentes para fecha y monto
- **THEN** el sistema recalcula las filas y devuelve la vista previa actualizada

#### Scenario: Mapeo incompleto

- **WHEN** el usuario envía un mapeo sin fecha, sin monto o con una columna inexistente
- **THEN** la API responde `422` y no modifica el mapeo anterior

#### Scenario: Archivo sin mapeo automático claro

- **WHEN** el archivo no permite detectar fecha o monto por alias
- **THEN** la API responde `201` con el borrador pendiente de mapeo y sin filas procesadas como válidas hasta recibir uno

### Requirement: Normalización de fechas y montos

Cada fila SHALL normalizarse con la zona horaria y fecha de hoy del perfil del usuario y la moneda de su perfil. Las fechas aceptadas son `dd/mm/aaaa`, `d/m/aa`, `aaaa-mm-dd` y `dd-mm-aaaa`; ante ambigüedad SHALL interpretarse `dd/mm/aaaa` y MUST rechazarse fechas futuras o inválidas. Los montos SHALL ser positivos, con hasta 2 decimales significativos y prefijos `S/`, `$` o símbolo de moneda y espacios; se guardan como céntimos enteros. La moneda no se toma del prefijo.

#### Scenario: Fechas válidas y ambigua

- **WHEN** el archivo contiene `05/03/2026`, `5/3/26`, `2026-03-05` y `05-03-2026`
- **THEN** todas se interpretan como el 5 de marzo de 2026

#### Scenario: Fecha futura o imposible

- **WHEN** una fila contiene una fecha posterior a hoy en la zona horaria del perfil o una fecha inexistente
- **THEN** la fila queda en estado `error` con su número y el motivo

#### Scenario: Montos con separadores y prefijos

- **WHEN** el archivo contiene `80`, `80.50`, `80,50`, `S/ 1,234.56` y `$ 1.234,56`
- **THEN** se interpretan como céntimos enteros positivos correctos

#### Scenario: Monto inválido o fuera de rango

- **WHEN** una fila contiene un monto no numérico, igual a cero, negativo, con más de 2 decimales significativos o mayor al máximo permitido de ingresos
- **THEN** la fila queda en estado `error` con su número y el motivo

### Requirement: Descripción y categoría por fila

La descripción SHALL recortarse y admitir hasta 200 caracteres; si los excede la fila MUST quedar en `error` sin truncarla. La categoría del archivo SHALL asignarse a la categoría visible del usuario (del sistema o propia activa) que coincida sin distinguir mayúsculas ni tildes; si no hay coincidencia la fila SHALL importarse como «Sin categoría» con un aviso en la vista previa y MUST NOT crearse categorías automáticamente.

#### Scenario: Descripción excesiva

- **WHEN** una fila tiene una descripción de más de 200 caracteres tras recortar espacios
- **THEN** la fila queda en estado `error` indicando el exceso y no se trunca en silencio

#### Scenario: Categoría coincidente sin distinguir mayúsculas ni tildes

- **WHEN** una fila indica `jornál` o `JORNAL` y existe la categoría visible «Jornal / trabajo diario»
- **THEN** la fila se asocia a la categoría correspondiente

#### Scenario: Categoría desconocida o inactiva

- **WHEN** una fila indica una categoría que no coincide con ninguna categoría visible del usuario
- **THEN** la fila queda válida con categoría «Sin categoría» y muestra un aviso en la vista previa sin crear categorías

### Requirement: Detección de duplicados

Una fila válida SHALL marcarse como `duplicate` si coincide en fecha, monto y descripción normalizada (minúsculas, sin tildes y espacios colapsados) con un pago existente del usuario o con otra fila anterior del mismo archivo. Por defecto los duplicados SHALL omitirse al confirmar; solo con la opción explícita `skip_duplicates=false` SHALL importarse como pagos nuevos.

#### Scenario: Duplicado de un pago existente

- **WHEN** una fila coincide en fecha, monto y descripción normalizada con un ingreso ya registrado por el usuario
- **THEN** la fila se muestra como duplicada y se omite por defecto al confirmar

#### Scenario: Duplicado dentro del archivo

- **WHEN** dos filas válidas del mismo archivo tienen la misma fecha, monto y descripción normalizada
- **THEN** la primera se procesa como válida y la posterior se marca como duplicada

#### Scenario: Importar duplicados de forma explícita

- **WHEN** el usuario elige importar duplicadas (`skip_duplicates=false`) y confirma
- **THEN** las filas duplicadas se crean como pagos nuevos además de las filas válidas

### Requirement: Vista previa y filas de la importación

`GET /api/v1/imports/{id}` SHALL devolver estado, mapeo, moneda, columnas y resumen con total, válidas, con error, duplicadas, importadas y omitidas. `GET /api/v1/imports/{id}/rows` SHALL devolver filas paginadas con número de fila, valores originales, interpretación, estado, mensaje de error o aviso, categoría resuelta y pago creado si existe. La vista previa MUST reflejar `skip_duplicates` y solo estar disponible para borradores propios vigentes.

#### Scenario: Resumen con errores y duplicados

- **WHEN** el usuario consulta un borrador con filas válidas, erróneas y duplicadas
- **THEN** el resumen muestra los contadores separados y las filas detallan el motivo por fila

#### Scenario: Filas paginadas

- **WHEN** el usuario solicita una página de filas con `limit` y `offset`
- **THEN** recibe esa página con el total de filas y conserva el número de fila original del archivo

#### Scenario: Cambio de opción de duplicados

- **WHEN** el usuario actualiza `skip_duplicates` antes de confirmar
- **THEN** la vista previa recalcula los estados y contadores de duplicados sin crear pagos

### Requirement: Confirmación transaccional e idempotente

`POST /api/v1/imports/{id}/confirm` SHALL crear en una única transacción un pago por cada fila válida no omitida, con fecha, monto, descripción, categoría resuelta, moneda del perfil en el momento de confirmar, `source=import` e `import_id`. Las filas importadas SHALL quedar `imported`, las omitidas o duplicadas `skipped` y el borrador `confirmed`. Un segundo intento MUST responder `409` sin duplicar pagos y un fallo MUST revertir toda la operación.

#### Scenario: Confirmar un borrador válido

- **WHEN** el usuario confirma un borrador con filas válidas y duplicadas omitidas
- **THEN** se crean exactamente los pagos de las filas válidas con `source=import` e `import_id`, el borrador queda `confirmed` y el resumen devuelve los importados y omitidos

#### Scenario: Confirmación repetida

- **WHEN** el usuario o un reintento confirma dos veces la misma importación
- **THEN** el segundo intento responde `409` y no crea pagos adicionales

#### Scenario: Confirmación de un borrador con error de persistencia

- **WHEN** ocurre un error al crear los pagos durante la confirmación
- **THEN** no queda ningún pago ni cambio de estado parcial de la importación

#### Scenario: Confirmación de un borrador expirado

- **WHEN** el usuario confirma un borrador cuya vigencia de 24 horas terminó
- **THEN** la API responde `409`, el borrador queda descartado y no se crean pagos

### Requirement: Expiración, descarte e historial

Los borradores sin confirmar SHALL expirar a las 24 horas de su creación y no podrán editarse ni confirmarse después. `DELETE /api/v1/imports/{id}` SHALL descartar un borrador propio con `204`; un borrador confirmado MUST rechazarse con `409`. `GET /api/v1/imports` SHALL listar las importaciones del usuario, incluidas confirmadas y descartadas, de más reciente a más antigua con metadatos y contadores.

#### Scenario: Descartar un borrador

- **WHEN** el usuario elimina un borrador propio vigente
- **THEN** la API responde `204`, el borrador queda `discarded` y ya no puede confirmarse

#### Scenario: Eliminar una importación confirmada

- **WHEN** el usuario intenta eliminar una importación ya confirmada
- **THEN** la API responde `409` y conserva el historial y los pagos

#### Scenario: Historial tras confirmar

- **WHEN** el usuario consulta `GET /api/v1/imports` después de confirmar y descartar importaciones
- **THEN** ve ambas importaciones ordenadas de más reciente a más antigua con estado, fecha, archivo y contadores

### Requirement: Aislamiento por usuario de las importaciones

Todas las operaciones de importación MUST filtrar por el usuario de la sesión. Sin sesión SHALL responder `401`; sobre un recurso de otro usuario SHALL responder `404` sin revelar su existencia, incluso si quien consulta es administrador.

#### Scenario: Consultar un borrador ajeno

- **WHEN** un usuario autenticado intenta ver, mapear, listar filas, confirmar o descartar una importación de otro usuario
- **THEN** la API responde `404` sin modificar la importación ajena

#### Scenario: Listado propio

- **WHEN** dos usuarios tienen importaciones
- **THEN** cada uno solo ve las suyas en `GET /api/v1/imports` y en su historial

### Requirement: Pagos importados en las vistas existentes

Los pagos creados por una importación SHALL estar disponibles en `GET /api/v1/payments`, el dashboard y las estadísticas como ingresos del usuario con su moneda, conservando `source=import` e `import_id`. Eliminar un pago importado MUST eliminar solo el pago y conservar intacto el snapshot de la importación.

#### Scenario: Dashboard refleja la importación

- **WHEN** el usuario confirma una importación con pagos del mes en curso y abre el dashboard
- **THEN** los totales, el número de pagos y la actividad reciente incluyen los pagos importados

#### Scenario: Eliminar un pago importado

- **WHEN** el usuario elimina un pago creado por una importación
- **THEN** el pago desaparece de las vistas, la importación y su fila original conservan el snapshot y la referencia al pago queda vacía

### Requirement: Asistente de importación en `/imports`

La ruta protegida `/imports`, accesible desde la navegación lateral, SHALL ofrecer un asistente paso a paso: subir archivo, mapear columnas con los menús de selección personalizados, previsualizar y confirmar, además del historial. Debe validar extensión y tamaño antes de subir, mostrar estados de carga, vacío y error, gestionar conflictos y expiraciones, y actualizar ingresos, dashboard, estadísticas y categorías tras confirmar.

#### Scenario: Flujo completo de importación

- **WHEN** el usuario sube un archivo válido, revisa el mapeo, la vista previa y confirma
- **THEN** ve el resumen de resultados y la importación confirmada en el historial

#### Scenario: Vista previa con errores y duplicados

- **WHEN** el archivo contiene filas erróneas y duplicadas
- **THEN** la vista previa muestra el resumen, el número de fila y el motivo de cada error o aviso, y permite cambiar explícitamente la opción de importar duplicadas

#### Scenario: Confirmación reflejada sin recargar

- **WHEN** el usuario confirma una importación desde `/imports`
- **THEN** las consultas de ingresos, dashboard, estadísticas y categorías se invalidan y muestran los pagos importados

#### Scenario: Conflicto o expiración en la interfaz

- **WHEN** la confirmación devuelve `409` por doble envío o expiración
- **THEN** la interfaz muestra un mensaje claro, actualiza el estado de la importación y no duplica pagos

#### Scenario: Validación previa en el navegador

- **WHEN** el usuario selecciona un archivo con extensión no admitida o mayor de 2 MB
- **THEN** la interfaz muestra el error antes de enviarlo al backend
