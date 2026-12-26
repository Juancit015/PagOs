# Registro de decisiones — PagOs

Cada decisión relevante queda aquí con su motivo. Si una decisión cambia, se añade una nueva entrada que reemplace a la anterior (no se borra el historial).

| ID | Decisión | Motivo | Etapa |
|---|---|---|---|
| D-001 | **Solo ingresos en la v1**; la UI usa "ingresos" y "PagOs" queda como marca | El concepto trata de dinero que *te pagan*. "Pagos" se confunde con gastos. Gastos/saldos quedan para después | 0 |
| D-002 | **Público inicial:** trabajadores independientes y pequeños emprendedores que cobran día a día, contexto Perú | Nombra un nicho concreto y un caso de uso claro | 0 |
| D-003 | **Ejecución local v1** con Docker Compose; sin nube por ahora | No hay servicio en la nube disponible; GitHub como distribución | 0 |
| D-004 | **Licencia MIT** | Máxima libertad de uso y contribución; simple para un proyecto open source | 0 |
| D-005 | **Stack:** React + TS + Vite; FastAPI + Python; PostgreSQL | Propuesta original viable; Python aporta pandas/openpyxl para importación y SDKs de IA | 0 |
| D-006 | **Moneda por usuario** (por defecto PEN); cada pago guarda su moneda; **sin conversión**; los totales excluyen pagos de otra moneda y lo avisan | Evita sumar unidades incompatibles sin inventar tasas de cambio | 0 |
| D-007 | **Zona horaria por usuario** (por defecto `America/Lima`); `paid_on` es fecha local; marcas de tiempo en UTC | "Ingresos de hoy" depende de la zona horaria; evita bugs de fin de día | 0 |
| D-008 | **Montos en enteros de céntimos** (`BIGINT`) | Evita errores de redondeo de `float` | 0 |
| D-009 | **Pagos e Historial son un solo módulo** (`/payments`): registro rápido + lista con filtros | Evita dos pantallas casi idénticas; "Historial" es la lista sin filtros | 0 |
| D-010 | **Categorías:** seed del sistema + categorías propias; las propias con pagos se desactivan, no se borran | Conserva la integridad histórica sin complicar con borrado lógico | 0 |
| D-011 | **Métricas definidas por escrito** en el `SPEC.md` antes de programar; una única implementación por métrica | Evita discrepancias entre dashboard, estadísticas e IA | 0 |
| D-012 | **IA proveedor-agnóstica** configurada por el admin: OpenAI, Anthropic, Gemini y OpenAI-compatible | Una sola integración base cubre nube y modelos locales (Ollama, OpenRouter, etc.) | 0 |
| D-013 | **Requisitos mínimos del modelo en v1:** texto + tool calling + salida JSON. **Visión fuera de la v1** | Excel/CSV no se envían al modelo: se procesan en backend. La visión se reserva para recibos futuros | 0 |
| D-014 | **Clave de IA cifrada en servidor** (Fernet con `PAGOS_ENCRYPTION_KEY`), nunca devuelta al navegador | Evita exponer credenciales y permite configurar desde la UI | 0 |
| D-015 | **El modelo nunca calcula ni escribe directamente:** herramientas acotadas, cálculo en SQL/Python y confirmación explícita para crear pagos | Fiabilidad de cifras, seguridad y confianza del usuario | 0 |
| D-016 | **Importación determinista primero** (pandas/openpyxl); la IA solo puede sugerir mapeo de columnas de forma opcional | Menos costo, más testeable y robusto; la IA no es un requisito para importar | 0 |
| D-017 | **Importación con vista previa, detección de duplicados por fecha+monto+descripción y confirmación manual**; borradores expiran a 24 h; confirmación idempotente | Evita duplicados y escrituras accidentales; el original no se almacena | 0 |
| D-018 | **Primer usuario registrado = admin**; el admin solo configura IA y no ve datos financieros ajenos | Instalación local sin configuración previa y con privilegios mínimos | 0 |
| D-019 | **Sesión con JWT en cookie HttpOnly SameSite=Lax** (7 días); sin verificación de email ni recuperación por correo en v1 | Seguridad razonable para app local; menos piezas que mantener | 0 |
| D-020 | **Sin soft delete** en pagos; borrado definitivo con confirmación en UI | Simplicidad; las importaciones conservan el snapshot de lo subido | 0 |
| D-021 | **Monolito modular** con módulos por dominio y capas router→service→repository | Evita espagueti y microservicios prematuros; fácil de testear y refactorizar | 0 |
| D-022 | **Respuestas de IA sin streaming en v1** | Menos complejidad; la UI queda preparada para añadirlo | 0 |
| D-023 | **Dependencias con `uv` (backend) y `npm` (frontend)** | Estándar actual, rápido y reproducible | 0 |
| D-024 | **Versiones de la Etapa 1:** Python 3.13, Node 24 LTS, React 19, Vite 8, Tailwind CSS 4, `uv` 0.14. Lint del frontend con **oxlint** (sin ESLint/Prettier por ahora) | La plantilla oficial de Vite 8 usa oxlint (rápido, cero configuración); ESLint/Prettier se reevalúan si el código de UI lo pide | 1 |
| D-025 | **`GET /api/v1/health` consulta la base con `SELECT 1`** y responde `503` si falla | Un healthcheck que no prueba la dependencia crítica da falsos positivos | 1 |
| D-026 | **Rate limit en memoria por proceso** (ventana deslizante de 5 min; 5 intentos por IP y email en login/registro y 5 por usuario en cambio de contraseña; un login correcto limpia los contadores) | Suficiente para la instancia local de un solo worker; si se escala se reemplaza por un almacén compartido (p. ej. Redis) | 2 |
| D-027 | **Primer usuario administrador con `pg_advisory_xact_lock`**; el registro no inicia sesión automáticamente y responde `201` con los datos públicos del usuario | Evita carreras entre registros concurrentes y mantiene explícito el inicio de sesión; el admin solo configura la IA y no accede a datos ajenos | 2 |
| D-028 | **Avatar validado por contenido con Pillow**, recortado a 512×512 y re-codificado a WebP sin metadatos; se guarda como `avatars/<user_id>.webp` bajo `UPLOAD_DIR` y se sirve por `GET /profile/avatar` autenticado | Elimina metadatos y nombres maliciosos, reduce el peso y mantiene la foto privada del usuario | 2 |
| D-029 | **Frontend con React Router, TanStack Query, React Hook Form + Zod y un contexto de sesión mínimo**; rutas públicas y protegidas con guards | Estado del servidor en caché, formularios validados en cliente (sin confiar en él para seguridad) y sin estado global innecesario | 2 |
| D-030 | **Cuentas con nombre de usuario en lugar de email:** registro con nombre (1–60), usuario (3–30; `a-z`, `0-9`, punto, guion o guion bajo, normalizado a minúsculas y único `CITEXT`) y contraseña (8–128); login por usuario; el rate limit usa usuario en lugar de email | En una app local sin verificación ni recuperación por correo el email era un dato innecesario; el usuario es más directo. Reemplaza la parte de email de D-019 y D-026 | 2 |
| D-031 | **Moneda por defecto USD** para los perfiles nuevos; el catálogo mantiene `PEN`, `USD` y `EUR` y el perfil puede cambiarla | Pedido del usuario; los valores iniciales muestran dólares por defecto. Reemplaza el valor por defecto de D-006 | 2 |

## Cómo registrar una nueva decisión

Añadir una fila con el siguiente ID, redacción en presente, motivo breve y etapa. Si reemplaza a otra, indicarlo en el motivo (p. ej. "Reemplaza D-013").
