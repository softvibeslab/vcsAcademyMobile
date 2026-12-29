// Licencia activa = puede capturar y guardar datos. Sin licencia la app queda en «modo vista»:
// se puede recorrer todo, pero los formularios y guardados piden activar la licencia.
// Lógica pura (se prueba con node --test). El servidor sigue siendo la fuente de verdad del plan.
// ─── BANDERA MAESTRA (21-dic-2026, Roger: «quitar lo de activar licencia por ahora para revisar flujos completos») ───
// false = ninguna sección se bloquea ni muestra «Activar licencia», «Modo vista», candados, tarjetas PREMIUM ni el muro
//         de créditos del AI Coach. La lógica de licencia sigue intacta debajo.
// true  = vuelve todo como estaba (plan gratis con licencia para Agenda, Smart Diary, Notebook y Roleplay; 20 mensajes del Coach).
export const LICENSE_GATES_ENABLED = false;

// ─── SEGUNDA BANDERA (21-dic-2026, Roger: «por ahora no solicitemos crear cuentas o requerir licencia») ───
// false = la app abre directo, sin pedir crear cuenta, correo ni WhatsApp: ni «Crea tu cuenta gratis», ni «Completa tus datos»,
//         ni «Probar el Goal Sheet sin registro», ni avisos de invitado. El front abre en silencio una cuenta de invitado
//         anónima (open-session-model.mjs). Quien ya tiene sesión sigue normal.
// true  = vuelve el registro gratis con correo + WhatsApp, el paso «Completa tus datos» y el Goal Sheet sin registro.
export const ACCOUNT_REQUIRED = false;

const STAFF = ["admin", "manager", "to_manager", "trainer", "coach"];

/** Funciones que piden licencia para capturar datos. Cambiar aquí si Roger decide otra lista.
 * Plan gratis (16-dic-2026): metas (Goal Sheet, meta del mes), «Mis métricas», aro MI GOAL e historial son gratis
 * para cualquier cuenta registrada (con correo y WhatsApp). Siguen con licencia: Agenda, Smart Diary, Notebook y Roleplay.
 * El AI Coach es gratis con créditos de inicio (coach-credits-model.mjs). */
export const LICENSE_LOCKS = Object.freeze({
  goalsheet: false, // Goal Sheet y «Ponerte al día»: GRATIS (lead magnet, Roger 16-dic-2026)
  diary: true, // Smart Diary y registro de visitas
  agenda: true, // seguimientos de la agenda (se capturan en Goal Sheet)
  notebook: true, // Notebook y diario de aprendizaje
  goal: false, // meta del mes en Perfil: GRATIS (lead magnet, Roger 16-dic-2026)
  coach: false, // conversar con el AI Coach: libre sin licencia (decisión de Roger, 15-dic-2026)
  roleplay: true, // iniciar y enviar roleplays
});

export function hasActiveLicense(user, today = new Date().toISOString().slice(0, 10)) {
  if (!user) return false;
  if (user.tier) return user.tier === "premium" || user.tier === "staff";
  if ((user.roles || []).some((role) => STAFF.includes(role))) return true;
  if (user.plan !== "premium") return false;
  return !user.plan_expires_at || String(user.plan_expires_at).slice(0, 10) >= today;
}

/** Página de compra de licencia. Vacía = «Activar licencia» abre el canje de código como siempre. */
export const LICENSE_PURCHASE_URL = "";

/** URL de compra válida (solo https) o "" si no hay. */
export function purchaseUrl(url = LICENSE_PURCHASE_URL) {
  try {
    const parsed = new URL(String(url || "").trim());
    return parsed.protocol === "https:" ? parsed.href : "";
  } catch {
    return "";
  }
}

export function isLocked(user, feature, locks = LICENSE_LOCKS, enabled = LICENSE_GATES_ENABLED) {
  if (!enabled) return false;
  return Boolean(locks[feature]) && !hasActiveLicense(user);
}

/** ¿Se muestra el modo vista / avisos de licencia? Con la bandera apagada, nunca. */
export function showLicenseUi(user, enabled = LICENSE_GATES_ENABLED) {
  return Boolean(enabled) && !hasActiveLicense(user);
}

export const LICENSE_COPY = Object.freeze({
  es: {
    title: "Modo vista",
    body: "Puedes recorrer toda la app. Para registrar y guardar tus datos, activa tu licencia.",
    short: "Activa tu licencia para capturar y guardar.",
    cta: "Activar licencia",
  },
  en: {
    title: "View mode",
    body: "You can explore the whole app. To log and save your data, activate your license.",
    short: "Activate your license to enter and save data.",
    cta: "Activate license",
  },
});

export function licenseLang(storage) {
  try {
    return storage?.getItem("sa.pilot.coverLang") === "en" ? "en" : "es";
  } catch {
    return "es";
  }
}

export function licenseCopy(lang) {
  return LICENSE_COPY[lang] || LICENSE_COPY.es;
}
