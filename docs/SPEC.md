# Especificación funcional — PagOs v1

> Estado: aprobado para Fase 0. Cualquier cambio de alcance se anota en `docs/DECISIONS.md`.

## 1. Objetivo

PagOs ayuda a trabajadores independientes y pequeños emprendedores que cobran día a día a registrar sus ingresos en segundos, entender sus números y consultarlos en lenguaje natural mediante un agente de IA. La v1 es una aplicación web **local** (self-hosted), open source (MIT) y multiusuario.

## 2. Público objetivo

- Trabajadores independientes que cobran por día o por trabajo (albañiles, gasfiteros, electricistas, taxistas, mototaxistas, estilistas, cocineros, repartidores, etc.).
- Pequeños emprendedores y comerciantes con ingresos variables.
- Contexto inicial: Perú (zona horaria `America/Lima`), con posibilidad de elegir otra zona horaria. La moneda por defecto es `USD` (dólar estadounidense) y puede cambiarse en el perfil entre las disponibles en el catálogo (`PEN`, `USD`, `EUR`).

## 3. Principios de producto

1. **Registrar un ingreso debe tomar segundos.**
2. **Los números los calcula el código** (SQL/Python); la IA solo interpreta, resume y explica.
3. **Nada se escribe sin consentimiento:** la IA propone, el usuario confirma.
4. **Los datos de un usuario nunca son visibles para otro.**
5. **La IA es opcional:** sin proveedor configurado, todo lo demás funciona al 100 %.
6. **Cada etapa se entrega probada y funcionando de punta a punta.**

## 4. Alcance de la v1

Dentro: cuentas, perfil, moneda, pagos (ingresos), categorías, dashboard, historial, estadísticas, importación CSV/XLSX con confirmación, chat de IA con herramientas de lectura y una acción de escritura confirmada, configuración de IA, página Acerca de, eliminación de cuenta.

Fuera: gastos, presupuestos, saldos, conversión de monedas, OCR/visión, importación desde PDF, verificación de email, recuperación de contraseña por correo, facturación/cobros a usuarios, app móvil nativa, notificaciones, integraciones bancarias.

## 5. Roles y permisos

| Rol | Cómo se obtiene | Puede |
|---|---|---|
| Usuario | Se registra | Gestionar solo sus propios pagos, categorías, perfil, importaciones, conversaciones y acciones de IA |
| Admin | El **primer usuario registrado** en la instancia lo es automáticamente | Todo lo de usuario + configurar proveedores de IA y probar la conexión |

El admin **no** puede ver los datos financieros de otros usuarios.

## 6. Módulos funcionales

### 6.1 Cuentas y sesión

- Registro con nombre (1–60 caracteres), usuario (3–30 caracteres: letras, números, punto, guion o guion bajo; normalizado a minúsculas) y contraseña nueva (8 a 128 caracteres, con al menos una letra mayúscula, una letra minúscula y un número; sin símbolo obligatorio).
- Login y logout. Sesión con JWT en cookie `HttpOnly`, `SameSite=Lax` (ver `ARCHITECTURE.md`). El login no aplica la política de complejidad para no bloquear cuentas existentes.
- Sin verificación de email ni recuperación por correo en v1 (no se usa email).
- Cambio de contraseña autenticado (pide contraseña actual). La nueva contraseña cumple la misma política de complejidad que el registro.
- La interfaz de registro y de cambio de contraseña muestra una checklist accesible en tiempo real con los requisitos de longitud y complejidad y, como último punto, la confirmación de que ambas contraseñas coinciden; el backend valida las mismas reglas.
- Eliminación de cuenta (Etapa 7): requiere contraseña; borra en cascada pagos, categorías personalizadas, importaciones, conversaciones, acciones, archivos y configuración personal.
- Mensajes de error de login genéricos ("Credenciales inválidas") para no revelar si un usuario existe.

### 6.2 Perfil y moneda

Campos del perfil:

| Campo | Reglas |
|---|---|
| Nombre visible | Obligatorio, 1–60 caracteres |
| Descripción (bio) | Opcional, hasta 300 caracteres |
| Foto de perfil | Opcional. JPEG/PNG/WebP, máx. 2 MB. Se re-encuadra a 512×512, se re-codifica (elimina metadatos) y se sirve por endpoint autenticado |
| Oficio | Lista: Albañil, Gasfitero, Electricista, Carpintero, Mecánico, Taxista/Transportista, Mototaxista, Comerciante/Emprendedor, Vendedor ambulante, Agricultor, Pescador, Estilista/Barbero, Cocinero, Repartidor/Delivery, Profesional independiente, Otro |
| Oficio (detalle) | Obligatorio solo si elige "Otro", hasta 60 caracteres |
| Moneda | Código ISO 4217 de la tabla `currencies`; por defecto `USD` |
| Zona horaria | IANA (ej. `America/Lima`); por defecto `America/Lima` |

Reglas de moneda:

- La v1 **no convierte monedas**. Cada pago guarda la moneda del perfil en el momento de crearlo.
- El dashboard, historial y estadísticas muestran solo los pagos de la moneda actual del perfil. Si existen pagos en otra moneda, se avisa ("Tienes N pagos en otra moneda que no se incluyen"). No se mezclan monedas en una misma suma.
- Cambiar de moneda no modifica pagos ya registrados.

La zona horaria define qué día es "hoy" al crear pagos, validar fechas y calcular periodos.

### 6.3 Pagos e historial

Un pago (ingreso) tiene: `id`, `amount_cents`, `currency_code`, `paid_on` (fecha local), `description` (opcional, ≤200), `category_id` (opcional), `source` (`manual` | `import`), `import_id` (opcional).

Reglas:

- Monto estrictamente mayor que 0 y hasta 99 999 999 999 céntimos (S/ 999 999 999.99). Se ingresa con 2 decimales y se guarda como entero en céntimos.
- `paid_on` no puede ser futura respecto a "hoy" en la zona horaria del usuario.
- Categoría: solo del sistema o propia del usuario. Si se omite, el pago queda "Sin categoría".
- Crear, editar y eliminar (con confirmación en la UI). Eliminar es definitivo; los registros de importación conservan el snapshot original.
- La UI de **Pagos** es una sola página `/payments`: botón destacado "Registrar pago", lista con filtros (rango de fechas, categoría, búsqueda en descripción), orden por fecha descendente y paginación de 20. "Historial" es esta misma página sin filtros activos.

Categorías del sistema (seed): Jornal / trabajo diario, Servicios, Ventas, Propinas, Comisiones, Otros. El usuario puede crear categorías propias (nombre único por usuario, hasta 40 caracteres). Las categorías del sistema no se editan ni eliminan. Una categoría propia con pagos asociados solo se **desactiva** (deja de ofrecerse, los pagos la conservan); sin pagos asociados se elimina.

### 6.4 Dashboard

Página inicial (`/`). Muestra, para el **mes calendario actual en la zona horaria del usuario**:

- Ingresos acumulados del mes.
- Pagos registrados del mes.
- Promedio diario del mes.
- Proyección mensual (etiquetada como estimación).
- Actividad reciente: últimos 5 pagos del mes (fecha, descripción/categoría, monto).
- Acceso rápido a "Registrar pago".
- Aviso si hay pagos en otra moneda excluidos de los totales.

Definiciones exactas en la sección 7.

### 6.5 Estadísticas

Página `/stats` con selector de periodo (mes actual por defecto; rangos personalizados permitidos):

- Totales del periodo: ingresos, número de pagos, promedio diario.
- Mejor día, mejor semana y mejor mes del periodo (fecha/rango, monto).
- Serie temporal de ingresos con granularidad día, semana o mes.
- Desglose por categoría (monto y porcentaje; incluye "Sin categoría").
- Comparación con el periodo anterior de igual duración (diferencia y porcentaje) cuando exista información.

### 6.6 Importaciones (CSV / XLSX)

Flujo obligatorio en 6 pasos:

1. **Subir archivo** en `/imports`. Formatos: `.csv` (UTF-8 con o sin BOM; si falla, `cp1252`) y `.xlsx` (solo la primera hoja). No se admite `.xls`. Límites: 2 MB, 5 000 filas de datos, 50 columnas. Fila 1 = encabezados.
2. **Analizar columnas.** El backend detecta automáticamente columnas de fecha, monto, descripción y categoría por alias conocidos (fecha/date, monto/importe/pago/amount, descripción/concepto/detalle, categoría/tipo). Si no hay mapeo claro, el usuario lo elige en la UI.
3. **Normalizar y validar** en el backend: fechas, montos, moneda del perfil, texto.
4. **Previsualizar:** resumen (válidas, con error, duplicadas) y filas con su interpretación y mensajes de error por fila.
5. **Duplicados:** una fila es duplicada si coincide en fecha + monto + descripción normalizada (minúsculas, sin tildes, espacios colapsados) con un pago existente del usuario o con otra fila del archivo. Por defecto se omiten; el usuario puede marcar "importar duplicadas" de forma explícita.
6. **Confirmar:** solo entonces se crean los pagos, en una única transacción. La confirmación es idempotente (un segundo intento devuelve conflicto y no duplica nada).

Reglas de parseo:

- Fechas aceptadas: `dd/mm/aaaa`, `d/m/aa`, `aaaa-mm-dd`, `dd-mm-aaaa`. Ante ambigüedad (día y mes ≤ 12) se interpreta `dd/mm/aaaa` y la fecha resultante se muestra en la vista previa.
- Montos aceptados: `80`, `80.50`, `80,50`, `1,234.56`, `1.234,56`, con prefijos `S/`, `$`, `€` y espacios. Siempre positivos; monto ≤ 0, no numérico o con más de 2 decimales significativos = fila con error.
- Descripción: texto recortado, hasta 200 caracteres; si excede, error de fila (no se trunca en silencio).
- Categoría del archivo: si coincide (sin distinguir mayúsculas/tildes) con una categoría visible del usuario se asigna; también se reconoce el primer segmento antes de `/` (por ejemplo, `Jornal` coincide con `Jornal / trabajo diario`). Si no coincide, la fila se importa como "Sin categoría" y se avisa en la vista previa. No se crean categorías automáticamente.
- Los borradores sin confirmar expiran a las 24 horas y se descartan. Los archivos originales no se almacenan; solo metadatos y filas normalizadas.
- La importación es **determinista y no depende de la IA**. La asistencia de IA para mapear columnas es opcional (Etapa 6b) y nunca confirma ni escribe.

### 6.7 PAGOs AI

Página `/ai`: chat con conversaciones persistentes por usuario.

- Lista de conversaciones (título = primeros 60 caracteres del primer mensaje), nueva conversación, eliminar conversación.
- Mensajes de usuario (máx. 2 000 caracteres) y del asistente. En v1 las respuestas no son en streaming; se muestra un indicador mientras el agente trabaja.
- Preguntas sugeridas iniciales: "¿Cuánto gané este mes?", "¿Cuál fue mi mejor semana?", "¿Cuánto podría ganar a fin de mes?".
- El agente responde en español, con cifras obtenidas exclusivamente de herramientas del backend. Si no hay datos suficientes, lo dice.
- Las herramientas de lectura se ejecutan automáticamente. La única escritura de la v1 es **crear un pago**: el agente devuelve una propuesta que la UI muestra como tarjeta (fecha, monto, descripción, categoría) con botones Confirmar / Cancelar. Solo al confirmar se guarda el pago (ver `AI.md`).
- Si no hay proveedor de IA configurado, la página explica que un administrador debe configurarlo y el resto de la app sigue funcionando.
- Errores de proveedor (clave inválida, cuota, límite de tasa, timeout) se muestran con mensajes claros y no rompen la conversación.

Detalle técnico en [AI.md](AI.md).

### 6.8 Configuración y Acerca de

`/settings`:

- **Cuenta** (cualquier usuario): cambiar contraseña; eliminar cuenta (Etapa 7).
- **Inteligencia Artificial** (solo admin): elegir proveedor (OpenAI, Anthropic, Gemini, OpenAI-compatible), modelo, clave API y URL base (solo OpenAI-compatible); guardar; "Probar conexión"; activar un proveedor. La clave nunca se devuelve al navegador, solo si existe y sus últimos 4 caracteres. Los usuarios no admin ven el estado ("IA configurada / no configurada") sin acceso a claves.

`/about`: nombre y versión de PagOs, licencia MIT, enlace al repositorio, descripción breve del stack y aviso de que las respuestas de IA pueden contener errores y no constituyen asesoría financiera.

## 7. Definiciones de métricas

Todas las sumas consideran únicamente pagos del usuario autenticado y de la moneda actual de su perfil. Los periodos son rangos de fechas calendario inclusivos (`from` y `to`). "Hoy" es la fecha actual en la zona horaria del usuario. Las semanas son ISO (lunes a domingo).

| Métrica | Definición |
|---|---|
| Ingresos del periodo | Suma de `amount_cents` de los pagos con `paid_on` dentro del periodo |
| Pagos registrados | Cantidad de pagos con `paid_on` dentro del periodo |
| Días transcurridos | Si el periodo ya terminó: días calendario totales del periodo. Si está en curso: días desde el inicio hasta hoy, ambos inclusive. Si aún no empieza: 0 |
| Promedio diario | Ingresos del periodo ÷ días transcurridos (0 si días transcurridos = 0) |
| Proyección mensual | Solo para el mes en curso: promedio diario × días calendario del mes. Redondeado a 2 decimales. Es una estimación lineal, nunca un dato real |
| Mejor día | Fecha del periodo con mayor suma diaria de ingresos; en empate, la más reciente |
| Mejor semana | Semana ISO del periodo con mayor suma semanal; en empate, la más reciente. Si el periodo corta una semana, se consideran solo los días dentro del periodo |
| Mejor mes | Mes calendario del periodo con mayor suma mensual; en empate, el más reciente |
| Comparación con periodo anterior | Periodo inmediatamente anterior de igual duración en días. Variación absoluta y porcentual; si el anterior es 0, el porcentaje se muestra como "—" |
| Desglose por categoría | Suma por categoría (o "Sin categoría") sobre los ingresos del periodo; porcentaje sobre el total del periodo |

Ejemplo: mes en curso con 25 días transcurridos, S/ 2 000 acumulados y 30 días en el mes → promedio diario S/ 80.00; proyección S/ 2 400.00.

## 8. Reglas transversales

- **Aislamiento:** toda consulta y escritura usa el `user_id` de la sesión; jamás un `user_id` enviado por el cliente, por la URL o por el modelo de IA.
- **Dinero:** entero en céntimos (`BIGINT`); nunca `float`. Redondeo half-up solo para presentación y proyección.
- **Fechas:** `paid_on` es `DATE` local; las marcas de creación/edición son `TIMESTAMPTZ` en UTC.
- **Borrado de pagos:** definitivo. Los snapshot de importaciones no se modifican.
- **Errores:** respuestas JSON con `{ "code": "...", "message": "..." }` y código HTTP adecuado (400, 401, 403, 404, 409, 413, 422, 429, 502, 503).
- **Privacidad:** los datos solo salen del servidor hacia el proveedor de IA configurado y solo lo necesario para responder la consulta (ver `AI.md`).

## 9. Requisitos no funcionales

- **Idioma:** español; textos centralizados para facilitar traducción futura.
- **UI:** responsive (móvil ≥ 360 px y escritorio), navegación clara, estados de carga, vacío y error en cada pantalla, accesibilidad básica (foco, etiquetas, contraste, navegación por teclado).
- **Rendimiento local:** respuestas de API habituales < 300 ms; listas paginadas; sin consultas N+1.
- **Calidad:** backend con ruff + mypy + pytest; frontend con ESLint + TypeScript estricto + Vitest; CI obligatoria en cada push. Reglas de negocio críticas (métricas, permisos, importación, confirmación de IA) con tests dedicados.
- **Operación local:** `docker compose up` levanta PostgreSQL, backend y frontend; migraciones Alembic; script de backup de base de datos y uploads.
- **Seguridad:** ver `ARCHITECTURE.md` (contraseñas con Argon2id, cookies HttpOnly, validación de archivos, límites de tamaño, rate limit en login, secretos fuera del repositorio).

## 10. Criterios de aceptación de la v1.0

1. Dos usuarios registrados no pueden verse ni modificarse datos entre sí (probado por API).
2. Registrar, editar y eliminar pagos funciona y el dashboard/estadísticas reflejan los cambios de inmediato.
3. Las métricas cumplen exactamente la sección 7 (probadas con casos límite: mes vacío, mes en curso, empates, cambio de mes, zona horaria).
4. Importar un CSV y un XLSX de prueba crea exactamente los pagos válidos; las filas con error se informan; los duplicados se omiten por defecto; confirmar dos veces no duplica.
5. Con IA configurada, el agente responde correctamente preguntas de resumen, estadísticas y proyección usando herramientas; nunca inventa cifras.
6. El agente puede proponer un pago; nada se guarda hasta pulsar Confirmar; cancelar no guarda nada.
7. Sin IA configurada, toda la aplicación funciona salvo el chat, que muestra un aviso claro.
8. CI en verde, README con instrucciones de instalación local, licencia MIT y release `v1.0.0`.
