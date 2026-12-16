// Plan gratis (lead magnet) · decisión de Roger, 16-dic-2026.
// Todos pueden poner sus metas y llevar sus métricas gratis, a cambio de su correo y WhatsApp.
// Registro: nombre, correo, WhatsApp (lada, +52 por defecto), contraseña y casilla obligatoria del aviso de privacidad.
// Lógica pura (se prueba con node --test).

/** Enlace al aviso de privacidad. Hoy apunta a la página /privacidad/ que ya usa el registro. Cambiar solo aquí. */
export const AVISO_PRIVACIDAD_URL = "/privacidad/";

/** Ladas disponibles. México primero (valor por defecto). min/max = dígitos del número nacional. */
export const COUNTRY_CODES = Object.freeze([
  Object.freeze({ code: "+52", iso: "MX", name: "México", flag: "🇲🇽", min: 10, max: 10 }),
  Object.freeze({ code: "+1", iso: "US", name: "EE. UU. / Canadá", flag: "🇺🇸", min: 10, max: 10 }),
  Object.freeze({ code: "+502", iso: "GT", name: "Guatemala", flag: "🇬🇹", min: 8, max: 8 }),
  Object.freeze({ code: "+503", iso: "SV", name: "El Salvador", flag: "🇸🇻", min: 8, max: 8 }),
  Object.freeze({ code: "+504", iso: "HN", name: "Honduras", flag: "🇭🇳", min: 8, max: 8 }),
  Object.freeze({ code: "+505", iso: "NI", name: "Nicaragua", flag: "🇳🇮", min: 8, max: 8 }),
  Object.freeze({ code: "+506", iso: "CR", name: "Costa Rica", flag: "🇨🇷", min: 8, max: 8 }),
  Object.freeze({ code: "+507", iso: "PA", name: "Panamá", flag: "🇵🇦", min: 7, max: 8 }),
  Object.freeze({ code: "+501", iso: "BZ", name: "Belice", flag: "🇧🇿", min: 7, max: 7 }),
  Object.freeze({ code: "+53", iso: "CU", name: "Cuba", flag: "🇨🇺", min: 8, max: 8 }),
  Object.freeze({ code: "+1809", iso: "DO", name: "Rep. Dominicana", flag: "🇩🇴", min: 7, max: 7 }),
  Object.freeze({ code: "+57", iso: "CO", name: "Colombia", flag: "🇨🇴", min: 10, max: 10 }),
  Object.freeze({ code: "+58", iso: "VE", name: "Venezuela", flag: "🇻🇪", min: 10, max: 10 }),
  Object.freeze({ code: "+51", iso: "PE", name: "Perú", flag: "🇵🇪", min: 9, max: 9 }),
  Object.freeze({ code: "+56", iso: "CL", name: "Chile", flag: "🇨🇱", min: 9, max: 9 }),
  Object.freeze({ code: "+54", iso: "AR", name: "Argentina", flag: "🇦🇷", min: 10, max: 11 }),
  Object.freeze({ code: "+55", iso: "BR", name: "Brasil", flag: "🇧🇷", min: 10, max: 11 }),
  Object.freeze({ code: "+593", iso: "EC", name: "Ecuador", flag: "🇪🇨", min: 9, max: 9 }),
  Object.freeze({ code: "+591", iso: "BO", name: "Bolivia", flag: "🇧🇴", min: 8, max: 8 }),
  Object.freeze({ code: "+34", iso: "ES", name: "España", flag: "🇪🇸", min: 9, max: 9 }),
]);

export const DEFAULT_COUNTRY_CODE = "+52";

export function countryInfo(code) {
  return COUNTRY_CODES.find((c) => c.code === code) || COUNTRY_CODES[0];
}

/** Solo dígitos del número capturado (se ignoran espacios, guiones, paréntesis y puntos). */
export function digitsOf(value) {
  return String(value || "").replace(/\D/g, "");
}

/**
 * Valida el WhatsApp. Devuelve { ok, e164, national, country_code, error }.
 * México: 10 dígitos. Otras ladas: según su rango; en total (lada + número) entre 8 y 15 dígitos (E.164).
 * Sin código de verificación (OTP), por decisión de producto.
 */
export function validateWhatsapp(countryCode, rawNumber) {
  const country = COUNTRY_CODES.find((c) => c.code === countryCode);
  if (!country) return { ok: false, error: "Elige la lada de tu país." };
  let national = digitsOf(rawNumber);
  if (!national) return { ok: false, error: "Escribe tu número de WhatsApp." };
  // Si pegaron el número con lada incluida (p. ej. +52 998...), se quita la lada.
  const dial = digitsOf(country.code);
  if (national.length > country.max && national.startsWith(dial) && national.length - dial.length >= country.min)
    national = national.slice(dial.length);
  // México: a veces se escribe 1 después del 52 (formato viejo de celular). Se acepta y se quita.
  if (country.code === "+52" && national.length === 11 && national.startsWith("1")) national = national.slice(1);
  if (national.length < country.min || national.length > country.max) {
    const range = country.min === country.max ? country.min + " dígitos" : "entre " + country.min + " y " + country.max + " dígitos";
    return { ok: false, error: "El WhatsApp de " + country.name + " debe tener " + range + "." };
  }
  const e164 = country.code + national;
  if (digitsOf(e164).length < 8 || digitsOf(e164).length > 15) return { ok: false, error: "Revisa tu número de WhatsApp." };
  return { ok: true, e164, national, country_code: country.code, error: "" };
}

export function validateEmail(value) {
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(value || "").trim());
}

/** Campos de contacto que el front manda al API (registro o paso posterior al primer acceso). */
export function leadPayload({ whatsapp, consent, source }) {
  return {
    whatsapp: whatsapp.e164,
    whatsapp_country_code: whatsapp.country_code,
    accept_privacy: Boolean(consent),
    privacy_notice_url: AVISO_PRIVACIDAD_URL,
    lead_source: source || "registro",
  };
}

// ---- Contacto guardado en este navegador (respaldo mientras el API no guarde el WhatsApp) ----
export const leadKey = (userId) => "sa.pilot.lead." + userId;

export function readLeadLocal(storage, userId) {
  try {
    const value = JSON.parse(storage?.getItem(leadKey(userId)) || "null");
    return value && typeof value === "object" ? value : null;
  } catch {
    return null;
  }
}

export function saveLeadLocal(storage, userId, lead) {
  try {
    storage?.setItem(leadKey(userId), JSON.stringify({ ...lead, saved_at: new Date().toISOString() }));
  } catch {
    // Sin almacenamiento: se vuelve a pedir en la siguiente sesión.
  }
}

/** ¿Hay que pedir el WhatsApp antes de usar las herramientas gratis? */
export function needsLeadContact(user, localLead) {
  if (!user) return false;
  if (user.whatsapp) return false;
  if (localLead && localLead.whatsapp && localLead.accept_privacy) return false;
  return true;
}

/** Intenta guardar en el API. Si el endpoint aún no existe (404/405) o no acepta los campos, queda solo en el navegador. */
export async function syncLeadContact(api, payload) {
  try {
    const data = await api("/api/me/contact", { method: "PUT", body: JSON.stringify(payload) });
    return { synced: true, user: data?.user || null };
  } catch (e) {
    if ([400, 404, 405, 422, 501].includes(e?.status)) return { synced: false, status: e.status };
    throw e;
  }
}
