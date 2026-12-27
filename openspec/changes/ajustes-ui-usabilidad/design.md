# Design

## Context

Ver `proposal.md` para la motivación. El estado actual relevante es:

- `frontend/src/app/AppLayout.tsx` dibuja el logotipo completo con `src/assets/logo-pagos.png` y, al colapsar el panel, muestra un `<span>` con la letra «P». En el bloque de usuario junto a «Salir» siempre dibuja la inicial del nombre visible, sin consultar `profile.has_avatar`.
- `frontend/public/` ya contiene los favicons oficiales (`favicon-32x32.png`, `favicon.ico`, etc.), por lo que no hace falta añadir recursos ni dependencias.
- El perfil y su avatar viven en `features/auth/AuthProvider` (query `['me']`) y `features/profile` (`uploadAvatar`, `deleteAvatar`, `avatarUrl`). `ProfilePage` ya llama a `applyProfile` al subir o quitar la foto, por lo que la barra lateral puede reaccionar al mismo estado sin peticiones extra.
- `DashboardPage` repite el enlace «Registrar ingreso» en el encabezado y en el estado vacío de actividad reciente. `PaymentsPage` repite el botón «Registrar ingreso» en el encabezado y en el estado vacío del listado, y conserva «Categorías» en el encabezado.
- La versión publicada es `0.3.0`; los ajustes se publicarán como parche `0.3.1` siguiendo el precedente de `0.2.1`.

## Goals / Non-Goals

**Goals:**

- Reutilizar el favicon existente como marca del menú colapsado.
- Mostrar la foto de perfil en la barra lateral con respaldo de inicial y actualización inmediata tras subir o quitar la foto.
- Dejar una sola acción clara por pantalla en Inicio e Ingresos, conservando el acceso a Categorías.
- Añadir el emoji `👋` al saludo del dashboard.
- Cerrar la iteración como `0.3.1` con pruebas y documentación actualizadas.

**Non-Goals:**

- No se cambia la API, el esquema de base de datos ni las reglas de negocio de ingresos, categorías o dashboard.
- No se rediseña la navegación ni se mueve el panel de categorías de su ubicación actual.
- No se añaden formatos de imagen, dependencias ni cambios en la optimización del avatar.
- No se agregan botones nuevos para sustituir los duplicados retirados.

## Decisions

### 1. Favicon como marca colapsada

En `AppLayout.tsx`, el `<span>` con «P» se reemplaza por una imagen que referencia el recurso público `/favicon-32x32.png`, mostrada solo en el estado colapsado de escritorio con el mismo tamaño visual que el icono anterior. Se mantiene el logotipo completo cuando el panel está expandido y en la cabecera móvil.

- **Por qué:** el favicon es la marca oficial de la plataforma y ya está disponible en producción; evita dibujar una letra que no representa la identidad.
- **Alternativa descartada:** importar el PNG desde `assets/`; duplicaría un recurso ya existente y complicaría el empaquetado sin beneficio.
- **Accesibilidad:** la imagen lleva texto alternativo «PagOs»; el control de apertura/cierre conserva sus `aria-label` y `aria-expanded`.

### 2. Avatar compartido desde el estado de sesión

`AppLayout.tsx` reutiliza `avatarUrl` de `features/profile/api.ts` y el estado `user.profile` que ya actualiza `AuthProvider.applyProfile`. El bloque de usuario calcula la URL solo cuando `profile.has_avatar` es verdadero; si la imagen falla (`onError`), cae a la inicial. El estado de error se reinicia cuando cambia la URL para que una nueva subida vuelva a intentar cargar la imagen.

- **Por qué:** el backend ya devuelve `has_avatar` y `updated_at` en `Me`/`Profile`, y `ProfilePage` ya actualiza la query `['me']` tras subir o quitar la foto. No se necesita una query ni un endpoint nuevo.
- **Por qué la versión `?v=updated_at`:** evita que el navegador muestre una foto antigua en caché después de reemplazarla.
- **Alternativa descartada:** descargar el avatar con otra query independiente; duplicaría peticiones y podría desincronizarse del perfil.
- **Pruebas:** además del caso con foto y sin foto, se cubre el evento `error` de la imagen y la actualización tras subir o quitar la foto desde `ProfilePage`.

### 3. Una acción principal por pantalla

- **Dashboard:** se conserva el enlace «Registrar ingreso» del encabezado hacia `/payments?nuevo=1`; el estado vacío de actividad reciente queda solo informativo (texto), sin enlace ni botón repetido. La actividad con datos mantiene «Ver todos».
- **Ingresos:** se conserva el botón «Registrar ingreso» del encabezado y se retira el del estado vacío de la lista. El botón «Categorías» permanece en el encabezado con su comportamiento de panel desplegable.
- **Por qué:** la acción principal sigue visible incluso cuando ya hay datos (el escenario que se rompería si se quitara el botón del encabezado), y desaparece la duplicación que confundía en el estado vacío.
- **Alternativa descartada:** eliminar los botones del encabezado; dejaría sin acceso a registrar ingresos cuando la lista tiene datos y perdería el acceso visible a Categorías.

### 4. Saludo con emoji

El encabezado del dashboard pasa a renderizar `Hola, {display_name} 👋` como texto plano en el mismo `<h1>`. Se actualizan las pruebas que consultan el encabezado por su nombre accesible exacto y la prueba E2E.

- **Por qué:** mantiene el saludo en un único nodo de texto, sin imágenes ni elementos interactivos extra.
- **Trade-off:** el nombre accesible del encabezado incluye el emoji; cualquier aserción exacta debe incluirlo.

### 5. Versión `0.3.1` y documentación

Se actualiza la cadena de versión en backend (`__init__.py`, `pyproject.toml`, `uv.lock`, `test_health.py`), frontend (`package.json`, `package-lock.json`, `shared/version.ts`), `CHANGELOG.md`, `README.md` y `docs/ROADMAP.md`, y se registra la decisión D-036 en `docs/DECISIONS.md`. No hay migración de base de datos.

## Risks / Trade-offs

- **Imagen de avatar cacheada o eliminada** → la URL incluye `?v=updated_at`; al quitar la foto `has_avatar` pasa a `false` y se muestra la inicial.
- **Fallo de red al cargar el avatar** → `onError` muestra la inicial y no rompe la barra lateral; al cambiar la URL se reintenta.
- **Pruebas existentes del saludo** → se actualizan `App.test.tsx`, `DashboardPage.test.tsx` y `e2e/etapa-3.spec.ts` para el nombre con emoji.
- **Duplicidad de imágenes con `alt="PagOs"` en el DOM de pruebas** → las pruebas del favicon localizan la imagen por su `src` dentro del `aside`; el CSS oculta la variante que no corresponde en cada estado.
- **Cambio de versión en varios archivos** → una tarea específica de verificación con `rg`/búsqueda de referencias evita dejar `0.3.0` como versión actual; los registros históricos de changelog y roadmap se conservan.

## Migration Plan

1. Aplicar los cambios de UI y pruebas en frontend; ejecutar lint, tipos, pruebas y build.
2. Actualizar versiones y documentación a `0.3.1`; verificar `/api/v1/health` y las pruebas de salud del backend.
3. Ejecutar E2E en un stack limpio, hacer commit conventional en español, push a `main`, comprobar CI verde y archivar el cambio OpenSpec.
4. Rollback: revertir el commit de la iteración; no hay cambios de datos que deshacer.
