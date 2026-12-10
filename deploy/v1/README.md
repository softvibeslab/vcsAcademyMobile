# Rescate de la release V1 `20261123-top-producer-cms` (versión B)

Esta carpeta y los cambios de `backend/app/` de esta rama recuperan lo que corre hoy en
https://aisalesv1.softvibes.pro/ (y su espejo https://b.comparar.softvibes.pro/), que no estaba en GitHub.

## Origen

| Pieza | Origen | Verificación |
|---|---|---|
| API (`backend/app/*.py`, incluido `course_cms.py`) | Contenedor `aisales-v1-cms-20261123`, ruta `/app/backend`, VPS Sales Academy. Copia de solo lectura (10-dic-2026). | tar.gz `cae0c4bfc5bd46a3f6951044ab7a2bae5f6a1d2a034b15a9f2972417b7cd6262`, igual al calculado en el VPS |
| `deploy/v1/provision-cms-account.py` | `/opt/aisales/provision-cms-account.py` dentro del contenedor | sha256 `a9bdae907ac4…` igual al del VPS |
| `deploy/v1/published-build-20261123/` | Build web público, bajado por HTTPS de `aisalesv1.softvibes.pro` (Last-Modified 23-nov-2026 21:28 UTC-5) | `SHA256SUMS` en la carpeta; idéntico al del espejo |

La base de la rama es `727e31ae` (`fix/v1-responsive-agenda`), que es el fuente más cercano al front publicado:
todo lo que ese commit compila (clases, CSS, manifest, íconos, fuentes, `sw.js`) está byte a byte o 1:1 en el build;
lo único que falta es el CMS de cursos y el catálogo de cursos (ver abajo).

## Cambios respecto a `727e31ae`

- `backend/app/course_cms.py` (nuevo): CMS de cursos (`/api/cms/*`, `/api/courses`, `/api/course-assets/*`).
- `backend/app/main.py`: Roadmap, lecciones, certificación y catálogo público leen los cursos publicados del CMS.
- `backend/app/persistence.py`: semillas con `INSERT OR IGNORE` (como en la release); la contraseña demo sale de `VCSA_DEMO_PASSWORD`.
- `backend/app/smart_agent.py`: prioriza el paso pedido explícitamente («paso 3»).
- `backend/app/cli.py`: se conserva el de GitHub (la release solo quitaba el despacho `pilot-*`, que no afecta a V1).
- `backend/tests/test_course_cms.py`: contrato básico del CMS.

## Contraseña demo

La copia de Infra se redactó (`<REDACTED_DEMO_PASSWORD>`). Ahora se lee de `VCSA_DEMO_PASSWORD`; si no se define,
se usa el marcador. Para reproducir la release hay que pasar el mismo valor que tiene el servidor como variable de entorno.
Las pruebas existentes del repo usan la contraseña de desarrollo del repo: exporta ese valor en `VCSA_DEMO_PASSWORD` antes de correrlas.

## Alta de una cuenta editorial

```
echo '{"email":"…","display_name":"…","role":"admin"}' | python3 deploy/v1/provision-cms-account.py
```
Lee la contraseña inicial del JSON de stdin; nunca la escribas en el repositorio. El rol puede ser `admin` (publica) o `editor`.

## Qué falta

- **Front del CMS y del catálogo de cursos**: el fuente no existe en ningún repo. Se reconstruye en `rescate/v1-cms-front`.
  Mientras tanto, la referencia es `published-build-20261123/assets/pilot-CAZ8ikDT.js`.

## Front del CMS y catálogo (rama `rescate/v1-cms-front`)

El front de `#cms`, `#courses` y `#course/:id` se reescribió en JSX a partir del
bundle publicado (`published-build-20261123/`) y del contrato de `course_cms.py`:

- `frontend/src/pilot/course-model.mjs` (+ `course-model.test.mjs`): permisos, orden
  de módulos/lecciones, validación de video/portada y pendientes para publicar.
- `frontend/src/pilot/CourseReader.jsx`: lector (video, PDF, guiones, checklist).
- `frontend/src/pilot/Courses.jsx`: catálogo y página de curso.
- `frontend/src/pilot/CourseCms.jsx`: lista, editor, vista previa e historial.
- `frontend/src/pilot/courses.css`: estilos `cms-*` y `course-*`.

Con `npx vite build --config vite.v1.config.js` el CSS sale byte a byte igual al
publicado (`pilot-CYlGj5Yc.css`). Única diferencia de texto intencional: el
placeholder del checklist usa un salto de línea real en vez de `\n` literal.

## Acceso con Google (rama `feature/google-login-b`)

Mismo diseño que el piloto A (PR #3), adaptado a la API de V1:

- `GET /api/auth/config` → `{googleClientId}` (null si está apagado).
- `GET /api/auth/google/nonce` → nonce de un solo uso (5 min), guardado como huella.
- `POST /api/auth/google {credential, nonce, accept_privacy}`: se verifica con
  `google-auth` (firma, `aud`, `iss`, `exp`, `email_verified`, nonce). Solo correos
  donde Google es autoritativo (Gmail o Workspace con `hd`). Identidad por `sub`
  (`auth_identities`).
- Si el `sub` ya está ligado, entra a esa cuenta. Si el correo existe, se liga. Si
  no existe, **crea la cuenta** como el registro abierto (`roles ["sales_rep"]`,
  plan `gratis`), y para eso exige `accept_privacy: true`.
- Entrega el mismo token Bearer (y cookie) que `/api/auth/login`.
- No entra con Google a cuentas demo (`user_demo_*`), editoriales del CMS
  (`cms_accounts`), inactivas o ya ligadas a otra cuenta de Google.
- Sin `GOOGLE_CLIENT_ID` todo queda apagado (404) y no aparece el botón.

Para activarlo en un despliegue:

1. Instalar dependencias nuevas (`google-auth`, `requests`, `cachecontrol`).
2. Definir `GOOGLE_CLIENT_ID` en el contenedor (ver `.env.example`).
3. En Google Cloud Console, agregar el origen JavaScript autorizado del dominio.
4. Si nginx manda CSP, permitir `https://accounts.google.com` en `script-src`,
   `frame-src`, `connect-src` y `style-src` (`https://accounts.google.com/gsi/style`).
5. Publicar `/privacidad/` y `/terminos/` (incluidas en `frontend/public/`, en
   BORRADOR) y completar `[razón social]`, `[domicilio]` y `[correo de contacto]`.
