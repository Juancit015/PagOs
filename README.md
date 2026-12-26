# PagOs

Sistema web de gestión de ingresos personales para trabajadores independientes y pequeños emprendedores que cobran día a día.

> **Estado:** Fase 0 — planificación. Todavía no existe código de aplicación.

## Qué es PagOs

PagOs permite registrar los ingresos que recibes cada día, ver un dashboard con tus números reales, consultar tu historial y tus estadísticas, importar pagos desde Excel/CSV y conversar con un agente de IA (PAGOs AI) que consulta tus datos usando herramientas internas.

La app habla siempre de **ingresos** en su interfaz; "PagOs" queda como marca del producto.

## Alcance de la v1 (resumen)

- Solo **ingresos** (no gastos, no saldos, no presupuestos).
- Cuentas de usuario con email y contraseña, con **aislamiento total de datos** entre usuarios.
- Perfil editable: nombre, descripción, foto, oficio, moneda (por defecto `PEN`) y zona horaria.
- Registro de pagos diarios con monto, fecha, descripción y categoría.
- Dashboard con ingresos del mes, pagos registrados, promedio diario, proyección estimada y actividad reciente.
- Historial con filtros y estadísticas (mejor día, mejor semana, mejor mes, categorías, series).
- Importación de **CSV y XLSX** con vista previa, validación, detección de duplicados y confirmación manual.
- **PAGOs AI:** chat con agente que consulta tus datos mediante herramientas. Las acciones de escritura (crear un pago) requieren confirmación explícita.
- Configuración de proveedor de IA (OpenAI, Anthropic, Gemini u OpenAI-compatible) a nivel de instancia, con clave cifrada en el servidor.
- Ejecución **local** con Docker Compose, distribuible como proyecto open source.

## Fuera de la v1

Gastos, presupuestos, conversión de monedas, verificación de email, recuperación de contraseña por correo, pagos/suscripciones, app móvil nativa, sincronización bancaria, OCR de recibos (visión), asesoría fiscal o financiera.

## Documentación

| Documento | Contenido |
|---|---|
| [docs/SPEC.md](docs/SPEC.md) | Especificación funcional: módulos, reglas de negocio y definiciones de métricas |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Stack, estructura del repositorio, modelo de datos, API y seguridad |
| [docs/AI.md](docs/AI.md) | Agente PAGOs AI: proveedores, herramientas, confirmaciones y privacidad |
| [docs/ROADMAP.md](docs/ROADMAP.md) | Etapas de desarrollo con entregables y criterios de "terminado" |
| [docs/DECISIONS.md](docs/DECISIONS.md) | Registro de decisiones tomadas y sus motivos |

## Stack previsto

- **Frontend:** React + TypeScript + Vite, React Router, TanStack Query, Tailwind CSS, Recharts.
- **Backend:** Python 3.12+ con FastAPI, SQLAlchemy 2.0, Alembic, Pydantic v2.
- **Base de datos:** PostgreSQL.
- **Procesamiento de archivos:** pandas + openpyxl.
- **IA:** adaptadores por proveedor (OpenAI / Anthropic / Gemini / OpenAI-compatible) con tool calling.
- **Infra local:** Docker Compose (PostgreSQL + backend + frontend).

## Estructura objetivo del repositorio

```
PagOs/
├─ docs/                  # Especificación, arquitectura, IA, roadmap y decisiones
├─ backend/               # API FastAPI (se crea en la Etapa 1)
├─ frontend/              # SPA React (se crea en la Etapa 1)
├─ scripts/               # Utilidades (backup, seed, etc.)
├─ docker-compose.yml     # Entorno local (Etapa 1)
└─ README.md / LICENSE
```

## Hoja de ruta

| Etapa | Objetivo |
|---|---|
| 0 | Planificación y decisiones (documentos) |
| 1 | Esqueleto del monorepo, Docker Compose y CI |
| 2 | Cuentas, sesión y perfil |
| 3 | Pagos y dashboard |
| 4 | Historial y estadísticas |
| 5 | Importación CSV/XLSX con vista previa y confirmación |
| 6 | PAGOs AI en modo lectura (chat + herramientas) |
| 7 | Acciones de IA con confirmación, pulido y release v1.0 |

Detalle en [docs/ROADMAP.md](docs/ROADMAP.md).

## Licencia

MIT — ver [LICENSE](LICENSE).
