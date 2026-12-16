# Plan gratis (lead magnet) · cambios pendientes en el API de B

Decisión de Roger, 16-dic-2026. El código del API de B sí está en este repo (`backend/app`), así que los cambios
ya están hechos **en local** (commit local, sin push ni despliegue). Para producción falta desplegarlos en el
servidor del API de B (`b.comparar.softvibes.pro`), y eso requiere el OK directo de Roger.

## Migración (idempotente, `backend/app/leads.py::init_schema`)
Columnas nuevas en `users` (solo se agregan si faltan):
`whatsapp TEXT`, `whatsapp_country_code TEXT`, `privacy_accepted_at TEXT`, `privacy_notice_url TEXT`,
`lead_source TEXT`, `coach_credits_used INTEGER NOT NULL DEFAULT 0`.

## Endpoints
1. `POST /api/auth/register`: acepta además `whatsapp`, `whatsapp_country_code`, `privacy_notice_url` (opcionales para
   no romper clientes viejos). Normaliza a E.164 (+52 + 10 dígitos en México); si es inválido responde 422 y no crea la cuenta.
   Guarda `privacy_accepted_at` y `lead_source='registro'`. La respuesta incluye `whatsapp`.
2. `PUT /api/me/contact` (sesión): `{ whatsapp, whatsapp_country_code?, accept_privacy: true, privacy_notice_url?, lead_source? }`.
   Lo usa el paso «Completa tus datos» después del primer acceso con Google o de cuentas previas sin WhatsApp.
3. `GET /api/mobile/me`: incluye `whatsapp`, `whatsapp_country_code`, `privacy_accepted_at`, `coach_credits_used`.
4. `GET /api/me/coach-credits` (sesión): `{ unlimited, total: 20, used, remaining, exhausted }`.
5. `POST /api/smart-agent/chat`: si la cuenta es gratis y ya usó 20, responde 402
   `{ code: "coach_credits_exhausted" }`; si responde bien, suma 1 a `coach_credits_used`. Premium y staff: ilimitado.
   Total configurable con `VCSA_COACH_FREE_CREDITS` (por defecto 20).
6. `GET /api/admin/leads.csv` (solo admin): CSV UTF-8 con BOM: id, nombre, correo, whatsapp, lada,
   privacidad_aceptada_en, aviso_privacidad, origen, plan, plan_vence, roles, estado, creado_en, coach_mensajes_usados, nivel.

## Licencias en el servidor
En el catálogo del API, `function:goalsheet` ya es nivel `gratis`, así que las cuentas gratis ya pueden guardar
Goal Sheet y leer su historial. Revisar en el servidor real que el admin no lo haya cambiado a `premium`.
Recomendado: `require_license` (nivel premium) en las escrituras premium: Smart Diary / tour-visits si se decide,
Notebook, roleplays y lecciones 4-11 (estas ya se controlan por catálogo).

## Mientras el API de producción no tenga estos cambios
El front funciona igual: si `/api/me/contact` responde 404/405/422, guarda el WhatsApp y el consentimiento en
`localStorage` (`sa.pilot.lead.<userId>`), y si `/api/me/coach-credits` no existe, el contador del Coach vive en
`localStorage` (`sa.pilot.coachCredits.<userId>`). Eso es **solo del lado del navegador**: se pierde al cambiar de
dispositivo o borrar datos, y no sirve para exportar leads.
