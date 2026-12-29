# Piloto Sales Academy B · cambios del 15 al 26 de diciembre de 2026

Documento para Roger y para quien haga QA de Sales Academy B. Describe qué contiene la rama `integracion/piloto-b-20261229`, qué está publicado en vivo y qué sigue solo en la rama.

## 1. Resumen

| Dato | Valor |
|---|---|
| Rama | `integracion/piloto-b-20261229` |
| Base | `integracion/portada-publica-b` en `26adee6` («fix(v1): separa el home de ejemplo del intro») |
| Rango de commits | 45 commits, de `07d1b4a` a `6436b7b` (15-dic-2026 a 26-dic-2026), más un commit final que agrega solo este documento |
| Origen | Rama local `fix/portada-demo-al-empezar`. Estos commits existían solo en local; no se reescribieron |
| Piloto | https://salesacademy-b.softvibes.cloud/ |
| Alcance en GitHub | Solo esta rama. Sin PR, sin merge, sin tags y sin cambios en otras ramas |

## 2. Estado actual

**Front publicado.** El front `6436b7b` está publicado desde el 26-dic-2026 en https://salesacademy-b.softvibes.cloud/. El HTML sirve los bundles `pilot-NyiGyZqn.js` y `pilot-Dbfaw01u.css`, los mismos que genera el build de `6436b7b`. Se volvió a confirmar con un GET público del HTML el 29-dic-2026.

**Backend en vivo.** El API que usa el piloto corre la imagen `aisales-v1:staging-google-b-20261226-df96822`. Esa imagen partió del backend que ya estaba en vivo y recibió solo parches mínimos: la bandera `PILOT_OPEN_ALL_CONTENT` en `access.py`, y su uso en `course_cms.py` y en `check_access` de `main.py`. **No tiene `backend/app/leads.py`.**

> **Advertencia:** no reemplazar el `main.py` vivo con el `main.py` de esta rama. El `main.py` de la rama importa `leads` y llama `leads.init_schema()`, endpoints de contacto y créditos, y el control de créditos en el chat del Coach. Como el backend vivo no tiene `leads.py`, copiar ese archivo encima rompería el arranque del API. Cualquier cambio de backend debe aplicarse como parche puntual sobre lo que está vivo, con plan y OK de Roger.

**Mensajes de commit.** Muchos mensajes dicen «local», «local, sin publicar» o «solo front, local, sin publicar». Esos textos describen el momento en que se hizo cada commit, no el estado actual. El estado real es el de este documento: el front `6436b7b` está publicado y acumula los cambios de front de los 45 commits.

**Caso `2b3f366`.** `2b3f366` (historial de Smart Diary como tarjetas tipo notas) nunca se publicó por sí solo. Quedó incluido y reemplazado por `4061f6b`, que además deja en la lista solo las ventas y muestra los montos USD con dos decimales. Existe un paquete de build local de `2b3f366`, pero eso no significa que se haya publicado.

## 3. Historial por tema

Fechas y horas en hora del centro de México.

### 3.1 Portada, acceso y onboarding (15-dic)
- `07d1b4a`, `719f7d9`, `f4dd2d5`: la portada de B deja la demo; primero pasa a una vista `#demo` y luego se quita la demo pública. El acceso queda sin cuentas demo.
- `0eec3f9`, `feffe39`: se quitan Google y privacidad de la portada. «Empezar a practicar» abre la presentación del AI Coach con el robot de cuerpo completo (`#access/intro`).
- `256a724`, `59bf866`: pantalla para elegir perfil (representante o gerente/coach) con núcleo agéntico animado.
- `5aded39`: se quita la sección final de registro de la portada.
- `a97fded`, `87c6d52`: se oculta por ahora la pantalla de crear cuenta (`SHOW_REGISTER_SCREEN`) y después del perfil se entra como visitante (`SKIP_AUTH_AFTER_PROFILE`).
- Avatar nuevo del robot en toda la app, selector ES|EN, logo y textos de la portada (`07d1b4a`).

### 3.2 Licencias y modo vista (15-dic)
- `267a665`: modo vista sin licencia; capturar y guardar datos pide licencia activa (solo front).
- `9a64872`: el AI Coach queda libre sin licencia; URL de compra configurable para «Activar licencia».

### 3.3 Home «Mi desempeño» (15-dic)
- `f812d63` a `11865ff`: diseño «Centro de control». Sin datos muestra ceros (`00`, `$00`, `00%`), amarillo como acento secundario, semáforo de ritmo de meta y aro interactivo de simulación.
- `6e484e9`, `fce1305`: se quita el encabezado del embudo y luego todo el embudo; se prueba un panel de gadgets.
- `8e20c41`, `df65fe6`, `e156a53`: el panel de gadgets se reemplaza por «Mis métricas» (Socios, No socios, Ventas, % de cierre, Número de tours), con tarjeta de Smart Diary, recordatorio de follow up y recomendaciones del AI Coach.
- `5e632a0`, `0cd2113`: números de «Mis métricas» en blanco; flechas curvas junto a la manita del aro MI GOAL.

### 3.4 Perfil (15-dic)
- `326664d`: Perfil v2 y manita en el aro MI GOAL.
- `5a0bd2c`: Perfil tipo credencial («tarjeta de jugador»).

### 3.5 Plan gratis / lead magnet (16-dic)
- `766bbc9`: registro con WhatsApp y aviso de privacidad, metas y métricas gratis, 20 créditos del AI Coach y leads en el API. Es el único commit que agrega `backend/app/leads.py`. Hoy el registro está apagado por la entrada abierta (ver 3.6) y el backend de leads no está en vivo.

### 3.6 Entrada sin registro, sin cuenta y sin licencia (20 y 21-dic)
- `62fbc1a`: Goal Sheet sin registro, con tours en localStorage y migración al registrarse.
- `8c237ed`: licencia desactivada temporalmente con `LICENSE_GATES_ENABLED = false`.
- `ebfd99d`: entrada abierta sin cuenta con `ACCOUNT_REQUIRED = false`; el front abre en silencio una cuenta de invitado anónima.
- `51a3d78`: se quita la tarjeta «Comienza aquí» del Home (`HOME_GUIDE_CARD_ENABLED = false`).

### 3.7 Smart Diary (24 y 25-dic)
- `65b91dd`: se quita la pregunta del apellido del cliente.
- `727ec2b`: cuestionario único con las preguntas de A y B.
- `db962dd`: cuestionario bifurcado Venta / No venta.
- `75d74a4`: si es venta, el tipo de tour es Q en automático.
- `6ea58b0`: sin recomendación del Coach al guardar ni en el historial; se agrega Nombre del rep en Venta.
- `5252dfb`: un solo Nombre del rep en Venta (`rep_name`).
- `d607e77`: Smart Diary como fuente única de métricas; se quita Goal Sheet de la navegación, se pide la meta en el onboarding y se agrega «Editar meta» en Smart Diary. Backend: `tour_visits.py`, `goalsheet_records.py` y `main.py`.
- `5b47783`: meta mensual sin montos sugeridos; el campo empieza vacío.
- `f159f7c`: se quita Smart Notebook; `#notebook` redirige a `#diary`.
- `2b3f366`: historial como tarjetas tipo notas (nunca publicado solo).
- `4061f6b`: la lista tipo notas muestra solo las ventas; las «No venta» se siguen registrando y cuentan en métricas. Montos USD con dos decimales.

### 3.8 Paso 1 y vista de lección (26-dic)
- `df96822`: la Guía y las Calculadoras dicen Smart Diary; el Home queda sin la tarjeta del AI Coach (`HOME_COACH_CARD_ENABLED = false`); el backend abre lecciones 4–11 y Roleplay para pruebas (`PILOT_OPEN_ALL_CONTENT = True`, reversible).
- `6436b7b`: vista de lección estilo Skool (solo front). Es el front publicado.

## 4. Tabla de los 45 commits

«Front publicado» significa que el cambio, o su versión ajustada por commits posteriores, forma parte del front `6436b7b` publicado el 26-dic-2026. No se documentan aquí fechas de publicación intermedias.

| # | Commit | Fecha (hora CDMX) | Qué cambia | Estado |
|---|---|---|---|---|
| 1 | `07d1b4a` | 15-dic 14:08 | Portada B sin demo (demo en `#demo`), avatar nuevo, header ES\|EN, logo y copy | Front publicado; la vista demo se quitó después en `f4dd2d5` |
| 2 | `719f7d9` | 15-dic 15:24 | Quita avisos y etiquetas de ejemplo de `#demo` | Front publicado; vista demo retirada después |
| 3 | `f4dd2d5` | 15-dic 16:03 | Quita la demo pública; practicar lleva al registro; acceso sin cuentas demo | Front publicado |
| 4 | `0eec3f9` | 15-dic 16:39 | Quita Google y privacidad de la portada; presentación del AI Coach antes del registro | Front publicado |
| 5 | `feffe39` | 15-dic 16:48 | Robot de cuerpo completo en la presentación del AI Coach | Front publicado |
| 6 | `256a724` | 15-dic 17:04 | Pantalla de perfil (representante o gerente/coach) | Front publicado |
| 7 | `59bf866` | 15-dic 17:10 | Pantalla de perfil con núcleo agéntico animado | Front publicado |
| 8 | `5aded39` | 15-dic 17:22 | Quita la sección final de registro de la portada | Front publicado |
| 9 | `267a665` | 15-dic 17:40 | Modo vista sin licencia (front) | Front publicado; sin efecto visible mientras `LICENSE_GATES_ENABLED = false` |
| 10 | `9a64872` | 15-dic 17:44 | AI Coach libre sin licencia; URL de compra configurable | Front publicado; URL de compra vacía |
| 11 | `a97fded` | 15-dic 18:16 | Oculta por ahora la pantalla de crear cuenta | Front publicado |
| 12 | `87c6d52` | 15-dic 18:33 | Después del perfil se entra como visitante; tarjeta «Comienza aquí» | Front publicado; la tarjeta se quitó en `51a3d78` |
| 13 | `f812d63` | 15-dic 19:17 | Home «Mi desempeño» con diseño Centro de control | Front publicado |
| 14 | `7c27b3c` | 15-dic 19:27 | Sin datos muestra ceros con decimales | Front publicado; formato ajustado en `05633e6` |
| 15 | `05633e6` | 15-dic 19:28 | Ceros sin decimales (`00`, `$00`, `00%`) | Front publicado |
| 16 | `118981b` | 15-dic 19:31 | Amarillo como acento secundario | Front publicado |
| 17 | `148710e` | 15-dic 19:34 | Semáforo de ritmo de meta | Front publicado |
| 18 | `11865ff` | 15-dic 19:42 | Aro interactivo de simulación sin datos | Front publicado |
| 19 | `6e484e9` | 15-dic 19:47 | Quita el encabezado del embudo de ventas | Front publicado; embudo retirado después |
| 20 | `fce1305` | 15-dic 20:07 | Panel de gadgets en lugar del embudo | Front publicado; reemplazado por «Mis métricas» en `8e20c41` |
| 21 | `8e20c41` | 15-dic 20:14 | Tarjeta «Mis métricas» en lugar de gadgets | Front publicado |
| 22 | `df65fe6` | 15-dic 20:19 | «Mis métricas» v2, recordatorio de follow up y enlace a Smart Diary | Front publicado |
| 23 | `e156a53` | 15-dic 20:30 | Home v3: Smart Diary, follow up y recomendaciones del AI Coach | Front publicado; tarjeta del Coach quitada en `df96822` |
| 24 | `326664d` | 15-dic 20:46 | Perfil v2 y manita en el aro MI GOAL | Front publicado |
| 25 | `5a0bd2c` | 15-dic 20:57 | Perfil credencial | Front publicado |
| 26 | `5e632a0` | 15-dic 22:09 | Números de «Mis métricas» en blanco | Front publicado |
| 27 | `0cd2113` | 15-dic 22:18 | Flechas curvas junto a la manita del aro | Front publicado |
| 28 | `766bbc9` | 16-dic 10:05 | Plan gratis lead magnet: WhatsApp, aviso, 20 créditos, `leads.py` | Front en el build publicado, pero el registro está apagado por `ACCOUNT_REQUIRED = false`. Backend de leads solo en la rama |
| 29 | `62fbc1a` | 20-dic 22:13 | Goal Sheet sin registro | Front publicado; Goal Sheet salió de la navegación en `d607e77` |
| 30 | `8c237ed` | 21-dic 07:29 | Licencia desactivada con `LICENSE_GATES_ENABLED = false` | Front publicado |
| 31 | `ebfd99d` | 21-dic 10:58 | Entrada abierta sin cuenta con `ACCOUNT_REQUIRED = false` | Front publicado |
| 32 | `51a3d78` | 21-dic 20:48 | Quita «Comienza aquí» del Home | Front publicado |
| 33 | `65b91dd` | 24-dic 10:06 | Smart Diary sin apellido del cliente | Front publicado; backend de Smart Diary en vivo: por verificar archivo por archivo |
| 34 | `727ec2b` | 24-dic 11:48 | Cuestionario único A + B | Front publicado; backend por verificar |
| 35 | `db962dd` | 25-dic 09:21 | Cuestionario bifurcado Venta / No venta | Front publicado; backend por verificar |
| 36 | `75d74a4` | 25-dic 09:55 | Venta: tipo de tour Q en automático | Front publicado; backend por verificar |
| 37 | `6ea58b0` | 25-dic 18:02 | Sin recomendación del Coach; Nombre del rep (hasta 5) | Front publicado; backend por verificar |
| 38 | `5252dfb` | 25-dic 18:11 | Un solo Nombre del rep | Front publicado; hay copia local del `tour_visits.py` preparado para desplegar en esta versión |
| 39 | `d607e77` | 25-dic 18:49 | Smart Diary fuente única de métricas; meta en onboarding; Editar meta | Front publicado. El `main.py` vivo (copia previa al parche del 26-dic) coincide con este commit salvo todo lo de leads |
| 40 | `5b47783` | 25-dic 18:54 | Meta mensual sin montos sugeridos | Front publicado |
| 41 | `f159f7c` | 25-dic 19:13 | Quita Smart Notebook | Front publicado |
| 42 | `2b3f366` | 25-dic 19:52 | Historial tipo notas | Nunca publicado solo; incluido y reemplazado en `4061f6b` |
| 43 | `4061f6b` | 25-dic 20:15 | Lista tipo notas solo con ventas; USD con dos decimales | Front publicado |
| 44 | `df96822` | 26-dic 07:19 | Guía y Calculadoras dicen Smart Diary; Home sin tarjeta del Coach; backend abre lecciones 4–11 y Roleplay | Front publicado. Backend: el parche mínimo está en la imagen viva `...-20261226-df96822` |
| 45 | `6436b7b` | 26-dic 10:03 | Lección estilo Skool | Front publicado el 26-dic-2026 |

## 5. Backend: rama frente a lo vivo, archivo por archivo

Evidencia usada, solo local: copias del backend vivo tomadas el 26-dic-2026 antes del parche (`access.py`, `course_cms.py`, `main.py`, `persistence.py`), el parche `paso1-backend.patch`, y la copia de `tour_visits.py` preparada para desplegar `5252dfb`. Para comparar, se aplicó el parche sobre esas copias. No se entró a ningún servidor para este documento, así que el estado exacto del contenedor vivo hoy queda **por verificar** donde se indica.

| Archivo | Rama `6436b7b` | Backend vivo (evidencia local) | Diferencia |
|---|---|---|---|
| `backend/app/access.py` | Agrega `PILOT_OPEN_ALL_CONTENT = True`, `PILOT_OPEN_PREFIXES` y `pilot_opens()` (`df96822`) | Copia previa igual a la base `26adee6`; el parche agrega exactamente lo mismo | Sin diferencia tras el parche |
| `backend/app/course_cms.py` | `readable_module` deja abrir la lección si `pilot_opens` lo permite | Copia previa igual a la base; el parche cambia la misma línea | Sin diferencia tras el parche |
| `backend/app/main.py` | Incluye todo lo de leads (`766bbc9`), la fuente única de métricas (`d607e77`) y el parche de `df96822` | Copia previa = `main.py` de `d607e77` **sin** nada de leads; el parche solo cambia la condición de `check_access` | La rama agrega: import de `leads`, `leads.init_schema()`, campos opcionales de WhatsApp en el registro, control y consumo de créditos en `POST /api/smart-agent/chat`, y los endpoints `PUT /api/me/contact`, `GET /api/me/coach-credits` y `GET /api/admin/leads.csv`. **No copiar el `main.py` de la rama sobre el vivo** |
| `backend/app/leads.py` | Existe (144 líneas): esquema de WhatsApp, consentimiento y créditos, normalización E.164, CSV de leads | No existe en el backend vivo | Solo en la rama |
| `backend/app/persistence.py` | `row_to_user` expone `whatsapp`, `whatsapp_country_code`, `privacy_accepted_at` y `coach_credits_used` | Copia previa igual a la base `26adee6`; el parche no lo toca | La rama agrega esos 4 campos (con valores por defecto si faltan las columnas) |
| `backend/app/tour_visits.py` | Versión de `d607e77`: agrega `metric_entries_for_user`, `metric_entries_for_users` y la conversión de visitas a registros de métricas | La copia preparada para `5252dfb` es idéntica a `5252dfb` y no trae esas funciones. El `main.py` vivo previo al parche sí llama `tour_visits.metric_entries_for_user`, por lo que el `tour_visits.py` vivo debería incluirlas | Rama frente a `5252dfb`: solo las funciones de métricas de `d607e77`. Contenido exacto del archivo vivo: **por verificar** |
| `backend/app/goalsheet_records.py` | `d607e77` agrega métricas nuevas: `total_tours`, `q_tours`, `ct_tours`, `nq_tours`, `no_tour_count`, `avg_down_payment_pct`, `spp_total`, `spiff_total` | No hay copia local del archivo vivo posterior al 25-dic | **Por verificar** |

## 6. Decisiones de producto vigentes y banderas reversibles

Decisiones reflejadas en el código:
- Entrada abierta: no se pide crear cuenta ni licencia por ahora (21-dic).
- Licencias desactivadas temporalmente para revisar los flujos completos (21-dic).
- Smart Diary es la fuente única de métricas; Goal Sheet sale de la navegación (25-dic). `#goalsheet` y `#notebook` redirigen a `#diary`.
- Si el registro es Venta, el tipo de tour es Q en automático (25-dic).
- Un solo Nombre del rep en Venta (25-dic).
- Meta mensual sin montos sugeridos (25-dic).
- Smart Notebook retirado de B (25-dic).
- La lista de Smart Diary muestra solo ventas; las «No venta» cuentan en métricas (25-dic).
- Smart Diary sin recomendación automática del Coach (25-dic).
- Home sin tarjeta de recomendaciones del AI Coach (26-dic).
- Lecciones 4–11 y Roleplay abiertos para pruebas (26-dic).
- Login con Google pausado.

| Bandera | Archivo | Valor actual | Efecto |
|---|---|---|---|
| `ACCOUNT_REQUIRED` | `frontend/src/pilot/license-model.mjs` | `false` | No pide cuenta; el front abre en silencio una cuenta de invitado. `SHOW_REGISTER_SCREEN` y `SKIP_AUTH_AFTER_PROFILE` (`frontend/src/pilot/signup-role-model.mjs`) dependen de ella |
| `LICENSE_GATES_ENABLED` | `frontend/src/pilot/license-model.mjs` | `false` | Sin «Activar licencia», modo vista, candados ni muro de créditos |
| `HOME_GUIDE_CARD_ENABLED` | `frontend/src/pilot/guide-model.mjs` | `false` | Oculta la tarjeta «Comienza aquí» del Home |
| `DIARY_HISTORY_ANALYSIS_ENABLED` | `frontend/src/pilot/TourVisits.jsx` | `false` | Oculta el análisis / aprendizaje con IA en el historial de Smart Diary |
| `HOME_COACH_CARD_ENABLED` | `frontend/src/pilot/Workspace.jsx` | `false` | Oculta la tarjeta «Recomendaciones del AI Coach» del Home |
| `PILOT_OPEN_ALL_CONTENT` | `backend/app/access.py` | `True` | Cualquier cuenta con sesión abre lecciones y escenarios de Roleplay aunque sigan marcados Premium. No cambia la base. En `False` vuelve el bloqueo «Esto es Premium.» |

## 7. Pendientes conocidos

- Login con Google pausado.
- Una lección completada no se puede desmarcar.
- La cuenta de invitado y la meta viven en el navegador (localStorage): se pierden al limpiar datos o cambiar de equipo.
- `LICENSE_LOCKS.diary` sigue en `true` en `license-model.mjs`. No afecta hoy porque las licencias están desactivadas, pero al reactivarlas Smart Diary quedaría como de pago, contrario al plan gratis.
- Los créditos del AI Coach se cuentan en el navegador mientras el API vivo no tenga `leads.py`.
- No hay URL de compra: `LICENSE_PURCHASE_URL` está vacía.
- Quedan textos «Goal Sheet» en código y pantallas hoy ocultas.
- El gancho de entrada (registro con correo y WhatsApp después de fijar la meta, 20 mensajes gratis del Coach) y la prueba de 3 días son solo propuesta; no están aplicados.
- Backend vivo: confirmar `tour_visits.py` y `goalsheet_records.py` archivo por archivo (ver sección 5).

## 8. Cómo correr pruebas y construir

Desde la raíz del repo, con dependencias instaladas (`npm ci`):

```bash
# Build del front de B (genera frontend/dist-v1)
npm run build:v1

# Pruebas de front del piloto
node --test frontend/src/pilot/*.test.mjs

# Pruebas de backend: usar una base SQLite temporal propia, nunca una base real
VCSA_DB_PATH=/tmp/vcsa-test.sqlite3 python3 backend/tests/test_tour_visits.py
VCSA_DB_PATH=/tmp/vcsa-test.sqlite3 python3 backend/tests/test_leads_plan_gratis.py
VCSA_DB_PATH=/tmp/vcsa-test.sqlite3 python3 backend/tests/test_pilot_open_content.py

# Otras suites existentes
npm test
npm run e2e:api
npm run e2e:access
```

Notas para QA:
- Algunas pruebas de backend leen la contraseña demo de una variable de entorno; las cuentas demo están en el README del repo. No copiarlas a reportes.
- `backend/tests/test_leads_plan_gratis.py` prueba `leads.py`, que solo existe en la rama, no en el backend vivo.
- En entornos públicos, limitarse a lectura. Abrir la app en un navegador nuevo crea una cuenta de invitado. Para pruebas con escritura usar una copia local aislada.
