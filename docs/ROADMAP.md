# Hoja de ruta — PagOs v1

> Regla de oro: **no se inicia una etapa sin cerrar la anterior**. Cada etapa entrega algo que funciona de punta a punta, con pruebas y CI en verde. Las estimaciones de esfuerzo son orientativas.

## Etapa 0 — Planificación y decisiones ✅

**Objetivo:** dejar por escrito qué se construye y cómo, antes de escribir código.

Entregables:
- `README.md`, `LICENSE` (MIT), `.gitignore`.
- `docs/SPEC.md`, `docs/ARCHITECTURE.md`, `docs/AI.md`, `docs/ROADMAP.md`, `docs/DECISIONS.md`.

Terminado cuando: las decisiones de producto y técnicas están registradas y el usuario aprueba los documentos.

---

## Etapa 1 — Esqueleto, Docker Compose y CI ✅

> Cerrada el 2026-12-25 (versión `0.1.0`). El lint del frontend usa `oxlint` en lugar de ESLint (ver D-024).

**Objetivo:** que todo el mundo (y nosotros mismos) pueda levantar el proyecto y verificar calidad con un comando.

Entregables:
- Repositorio git inicializado con la estructura de carpetas de `ARCHITECTURE.md`.
- Backend FastAPI mínimo con `GET /api/v1/health`, configuración por entorno (`pydantic-settings`), conexión a PostgreSQL y Alembic inicializado.
- Frontend React + TypeScript + Vite mínimo con layout base y página de bienvenida.
- `docker-compose.yml` con `db` (PostgreSQL 17), `backend` y `frontend`; `.env.example`; README con instrucciones.
- CI en GitHub Actions: backend (ruff, mypy, pytest) y frontend (eslint, tsc, vitest, build).
- Script `scripts/dev.sh` o equivalente documentado (opcional).

Terminado cuando:
- `docker compose up --build` levanta los tres servicios y `http://localhost:5173` muestra la app conectada al backend, que responde `{"status":"ok"}`.
- Un test trivial de backend y otro de frontend pasan en local y en CI.
- Existe `.env.example` completo y ningún secreto real está en git.

---

## Etapa 2 — Cuentas, sesión y perfil ✅

> Cerrada el 2026-12-26 (versión `0.2.0`; ajustes publicados con `0.2.1`). Incluye rate limit en memoria para login, registro y cambio de contraseña; primer usuario admin con bloqueo transaccional; avatar validado y re-codificado a WebP 512×512 servido por endpoint autenticado; frontend con React Router, TanStack Query y React Hook Form + Zod. Los ajustes `0.2.1` sustituyen el email por nombre de usuario, ponen el dólar (`USD`) como moneda por defecto, añaden «ver contraseña» y placeholders en login/registro, y retiran el enlace de GitHub del menú lateral.

**Objetivo:** un usuario puede registrarse, iniciar sesión, editar su perfil y sus datos quedan aislados.

Entregables backend:
- Tablas `users`, `profiles`, `currencies` (seed PEN, USD, EUR), `app_settings`; migración Alembic.
- Registro, login, logout, `me`, cambio de contraseña; cookie HttpOnly; Argon2id; primer usuario admin.
- CRUD de perfil, subida/borrado de avatar (validación y re-codificación), `GET /profile/avatar`.
- `GET /meta/currencies`, `GET /meta/occupations`.
- Rate limit básico en login/registro.

Entregables frontend:
- Páginas de registro, login y perfil; layout autenticado con navegación; contexto de sesión y rutas protegidas.
- Selector de moneda, oficio (con "Otro") y zona horaria; subida de foto con vista previa.

Terminado cuando:
- Flujo registro → login → editar perfil → logout → login funciona en navegador.
- Tests de API cubren: usuario duplicado, contraseña débil, credenciales inválidas, acceso sin sesión (401), usuario A no accede a datos de B (404), primer usuario es admin y el segundo no.
- Tests de UI para los formularios de login/registro/perfil.

---

## Etapa 3 — Ingresos, categorías y dashboard ✅

> Cerrada el 2026-12-26 (versión `0.3.0`). La interfaz usa «Ingresos» aunque las rutas y la API conserven `payments` (D-001, D-035); incluye migración `0003_categories_payments`, pruebas backend (61), frontend (46) y E2E con Playwright en CI. Ajustes de interfaz publicados con `0.3.1`: favicon en el menú colapsado, foto de perfil en la barra lateral, una acción principal por pantalla y saludo con emoji (D-036).

**Objetivo:** el corazón del producto: registrar ingresos y verlos reflejados.

Entregables backend:
- Tablas `categories`, `payments`; migraciones; seed de categorías del sistema.
- CRUD de categorías (reglas de sistema/propias, desactivar vs eliminar) y de pagos (validaciones de monto, fecha no futura en zona del usuario, moneda y categoría).
- Endpoint `GET /dashboard/summary` con las definiciones exactas del `SPEC.md`.
- Tests de servicios y API con casos límite de métricas (mes vacío, mes en curso, día 1, fin de mes, pagos en otra moneda, cambio de zona horaria).

Entregables frontend:
- Página `/payments`: botón "Registrar pago", formulario rápido (monto, fecha por defecto hoy, descripción, categoría), lista paginada, editar y eliminar con confirmación.
- Página `/` dashboard: tarjetas de mes, proyección etiquetada como estimación, actividad reciente, estado vacío con llamada a la acción y aviso de pagos en otra moneda.
- Gestión de categorías propias.

Terminado cuando:
- Registrar un pago actualiza el dashboard sin recargar la página; las cifras cuadran con las fórmulas del `SPEC.md`.
- Un usuario no puede leer, editar ni eliminar pagos o categorías de otro.
- Tests de métricas y de permisos en verde; E2E del flujo registro → pago → dashboard.

---

## Etapa 4 — Historial con filtros y estadísticas ✅

> Cerrada el 2026-12-28 (versión `0.4.0`). Filtros combinables en `GET /api/v1/payments` y barra de filtros en `/payments`; `GET /api/v1/stats/overview` con totales, mejores periodos, serie por día/semana/mes, desglose por categoría y comparación; página `/stats` con presets, rango personalizado validado, gráfico Recharts con tabla accesible e invalidación de `['stats']`; sin migración (D-037, D-038). Pruebas backend (79), frontend (68) y E2E (`etapa-3.spec.ts` y `etapa-4.spec.ts`). Ajustes de interfaz publicados con `0.4.1`: menús desplegables personalizados y accesibles en Perfil e Ingresos que sustituyen a los `<select>` nativos (D-039), con frontend ampliado a 78 pruebas. Ajustes publicados con `0.4.2`: política de contraseñas nuevas con mayúscula, minúscula, número y longitud 8–128, checklist accesible en tiempo real en Registro y Perfil, y validación equivalente en backend sin cambios en el login (D-040).

**Objetivo:** entender la evolución de los ingresos.

Entregables backend:
- Filtros del listado de pagos (rango de fechas, categoría, texto, orden y paginación).
- `GET /stats/overview` (totales, mejor día/semana/mes, serie por día/semana/mes, desglose por categoría, comparación con periodo anterior).
- Tests de agregaciones y empates.

Entregables frontend:
- `/payments` con barra de filtros y resumen del filtro.
- `/stats` con selector de periodo, tarjetas de mejores periodos, gráfico de serie temporal (Recharts) y desglose por categoría.

Terminado cuando:
- Los filtros y estadísticas coinciden con los datos de prueba; periodo sin datos muestra estados vacíos claros.
- Sin consultas N+1 (revisado con logs de SQL en desarrollo).

---

## Etapa 5 — Importación CSV/XLSX ✅

> Cerrada el 2026-12-31 (versión `0.5.0`). Migración `0004_imports` con `imports`/`import_rows` (`columns` y `raw` JSONB, FK `payments.import_id` con `ON DELETE SET NULL` e índice); parser `openpyxl` + `csv` estándar sin `pandas` (D-041), límites 2 MB/5 000 filas/50 columnas, CSV UTF-8 con/sin BOM y respaldo `cp1252`, XLSX solo primera hoja; detección por alias y mapeo manual, duplicados contra pagos existentes y dentro del archivo, confirmación transaccional e idempotente con `SELECT ... FOR UPDATE`, borradores a 24 h e historial (D-042). Página `/imports` con subida validada en cliente, mapeo con `SelectMenu`, vista previa paginada, opción «Importar duplicadas», resultado e invalidación de `['imports']`, `['payments']`, `['dashboard']`, `['stats']` y `['categories']`. Pruebas backend (150), frontend (98) y E2E `etapa-5.spec.ts` junto con `etapa-3.spec.ts` y `etapa-4.spec.ts`.

**Objetivo:** convertir la importación en una función estrella, sin depender de la IA.

Entregables backend:
- Tablas `imports`, `import_rows`; migraciones.
- Parser CSV y XLSX con límites de tamaño/filas/columnas y validación de contenido.
- Detección por alias, mapeo manual, normalización de fechas/montos/texto/categorías, validación por fila, detección de duplicados (contra pagos existentes y dentro del archivo), vista previa paginada.
- Confirmación transaccional e idempotente; expiración de borradores a 24 h; historial de importaciones.
- Suite de tests con archivos fixture (CSV UTF-8, CSV cp1252, XLSX, columnas con otros nombres, fechas ambiguas, montos con coma, filas erróneas, duplicados, doble confirmación).

Entregables frontend:
- `/imports`: zona de subida con validaciones, asistente paso a paso (mapeo → vista previa → confirmar), resumen de resultados, historial de importaciones.

Terminado cuando:
- Un archivo real de ejemplo se importa y el dashboard refleja exactamente los pagos válidos.
- Las filas con error se muestran con su número y motivo; los duplicados se omiten por defecto y el usuario puede decidirlo explícitamente.
- Ningún archivo original queda almacenado; no se puede confirmar una importación ajena, expirada o dos veces.

---

## Etapa 6 — PAGOs AI (modo lectura)

**Objetivo:** conversar con los datos propios con un agente fiable.

Entregables backend:
- Tablas `ai_conversations`, `ai_messages`, `ai_actions`, `ai_provider_configs`; cifrado Fernet; endpoints de configuración admin y "probar conexión".
- Capa de adaptadores con proveedor falso de pruebas; adaptadores OpenAI, Anthropic, Gemini y OpenAI-compatible.
- Prompt del sistema versionado; bucle de agente con máximo de iteraciones; herramientas `get_income_summary`, `list_payments`, `get_income_statistics`, `forecast_income` reutilizando los servicios de dashboard/stats.
- Endpoints de conversaciones y mensajes; límite de uso; mapeo de errores del proveedor.

Entregables frontend:
- `/settings` pestaña IA (solo admin): proveedor, modelo, clave (nunca visible), URL base, probar conexión, activar.
- `/ai`: lista de conversaciones, chat, preguntas sugeridas, indicador de herramientas en uso, aviso de privacidad, manejo de errores y estado "IA no configurada".

Terminado cuando:
- Preguntas de resumen, estadísticas y proyección responden con cifras idénticas a las pantallas equivalentes (tests con proveedor falso y prueba manual con una clave real).
- Sin IA configurada todo lo demás sigue funcionando.
- Conversaciones aisladas por usuario; claves nunca presentes en respuestas ni logs.

### Etapa 6b (opcional) — Mapeo asistido de columnas

Solo si el mapeo determinista de la Etapa 5 no identifica fecha y monto: consulta a la IA con encabezados y ≤ 3 filas de ejemplo, salida JSON validada contra columnas reales y aplicada como sugerencia editable en la UI. No bloquea la v1.0.

---

## Etapa 7 — Escritura con confirmación, endurecimiento y release v1.0

**Objetivo:** cerrar el ciclo del agente y publicar una versión estable.

Entregables:
- Herramienta `propose_create_payment` + tarjeta de confirmación en el chat + endpoints confirmar/cancelar con expiración (15 min), idempotencia y auditoría en `ai_actions`.
- Eliminación de cuenta con contraseña y borrado en cascada (incluidos archivos).
- Endurecimiento: revisión de cabeceras, rate limits, validación de uploads, mensajes de error, logs sin datos sensibles.
- Script de backup/restauración (base + uploads); README definitivo con instalación, configuración de IA, respaldo y solución de problemas.
- Revisión de accesibilidad y responsive; textos pulidos.
- Release `v1.0.0` en GitHub con notas; checklist de aceptación del `SPEC.md` completo.

Terminado cuando:
- Todos los criterios de aceptación de la v1.0 del `SPEC.md` se cumplen y están evidenciados con tests o prueba manual documentada.
- CI en verde y una instalación limpia desde cero funciona siguiendo solo el README.

---

## Después de la v1 (no ahora)

Ideas a evaluar según uso real: gastos y saldo, visión para recibos, importación desde el chat, PWA/offline, inglés, despliegue en la nube con guía Docker, copias de seguridad automáticas, exportación de datos (CSV/JSON), más herramientas de IA, notificaciones y recordatorios.

## Riesgos y mitigaciones

| Riesgo | Mitigación |
|---|---|
| Alcance crece y nada termina | Etapas cerradas con criterios; ideas nuevas van a "Después de la v1" |
| Cálculos inconsistentes entre pantallas e IA | Una sola función de servicio por métrica, reutilizada por API y herramientas |
| La IA inventa cifras o escribe sin permiso | Herramientas acotadas, cálculo en código, confirmación obligatoria, tests con proveedor falso |
| Archivos maliciosos o enormes | Límites, validación por contenido, solo primera hoja, sin almacenar originales |
| Fuga de claves o datos entre usuarios | Cifrado en reposo, claves nunca devueltas, `user_id` siempre desde la sesión, tests de aislamiento |
| Cambios de proveedor/API de IA | Adaptadores aislados y modelos configurables por texto |
| Pérdida de datos en local | Script de backup documentado en Etapa 7 y volumen persistente en Docker |
