// Portada pública de la versión B. No hay demo pública: practicar lleva al registro.
// La intención de practicar vive en sessionStorage.

export const PRACTICE_INTENT_KEY = "sa.pilot.practiceIntent";

export function rememberPracticeIntent(storage) {
  storage?.setItem(PRACTICE_INTENT_KEY, "coach");
}

export function takePracticeIntent(storage) {
  const intent = storage?.getItem(PRACTICE_INTENT_KEY) === "coach" ? "coach" : null;
  if (intent) storage.removeItem(PRACTICE_INTENT_KEY);
  return intent;
}

/** Sin sesión, fuera de #access y de #cms, y fuera del modo invitado de cursos. */
export function showPublicCover({ token, route, guest }) {
  if (token || guest) return false;
  const page = String(route || "home").split("/")[0];
  return page !== "access" && page !== "cms";
}

/** A dónde manda cada botón de la portada. Practicar deja la intención para después del acceso. */
export function coverAuthEntry(action, storage) {
  if (action === "practice") {
    rememberPracticeIntent(storage);
    return { view: "register", destination: "coach" };
  }
  return { view: "login", destination: "home" };
}

export const COVER_LANG_KEY = "sa.pilot.coverLang";

const feature = (title, line) => Object.freeze({ title, line });

export const COVER_COPY = Object.freeze({
  es: Object.freeze({
    langLabel: "Idioma",
    es: "Español",
    en: "English",
    login: "Iniciar sesión",
    practice: "Empezar a practicar",
    have: "¿Ya tienes cuenta?",
    signIn: "Inicia sesión",
    by: "by AgenticOS",
    heroStatus: "Tu agente coach está en línea",
    robotLabel: "Robot animado del coach de ventas",
    features: Object.freeze([
      feature("Coach de ventas con IA", "Ensaya la respuesta cuando un cliente dice «Lo voy a pensar»."),
      feature("Presentación ganadora", "Recorre la presentación ganadora, paso a paso."),
      feature("Recursos y mucho más", "Guiones, agenda, calculadoras y tu hoja de metas."),
    ]),
    ctaBefore: "Crea tu cuenta y",
    ctaEm: "despierta tu siguiente nivel",
    ctaLead: "Tu agente coach entrena contigo. Activa tu panel, tus calculadoras, tu Goal Sheet y el Coach de IA con tus propios datos.",
    privacyBefore: "Acepto el",
    privacyLink: "aviso de privacidad",
    privacyAfter: "para crear la cuenta con Google.",
    googleOn: "Usaremos tu nombre y correo de Google para tu cuenta.",
    googleOff: "Marca el aviso de privacidad para crear tu cuenta con Google.",
    perks: Object.freeze(["Panel del vendedor", "Calculadoras", "Goal Sheet", "Agenda y Smart Diary", "Coach de IA"]),
    footPlace: "by AgenticOS · Riviera Maya, México",
  }),
  en: Object.freeze({
    langLabel: "Language",
    es: "Español",
    en: "English",
    login: "Log in",
    practice: "Start practicing",
    have: "Already have an account?",
    signIn: "Log in",
    by: "by AgenticOS",
    heroStatus: "Your AI coach agent is online",
    robotLabel: "Animated sales coach robot",
    features: Object.freeze([
      feature("AI Sales Coach", "Practice the reply when a client says “Let me think about it.”"),
      feature("Winning Roadmap", "Walk the winning roadmap, one step at a time."),
      feature("Resources and much more", "Scripts, calendar, calculators, and your goal sheet."),
    ]),
    ctaBefore: "Create your account and",
    ctaEm: "unlock your next level",
    ctaLead: "Your AI coach agent trains with you. Turn on your panel, calculators, Goal Sheet, and AI Coach with your own data.",
    privacyBefore: "I accept the",
    privacyLink: "privacy notice",
    privacyAfter: "to create the account with Google.",
    googleOn: "We will use your Google name and email for your account.",
    googleOff: "Check the privacy notice to create your account with Google.",
    perks: Object.freeze(["Seller panel", "Calculators", "Goal Sheet", "Agenda and Smart Diary", "AI Coach"]),
    footPlace: "by AgenticOS · Riviera Maya, Mexico",
  }),
});

export function copyKeyPaths(value, prefix = "") {
  if (Array.isArray(value)) return value.flatMap((item, index) => copyKeyPaths(item, prefix + "[" + index + "]"));
  if (value && typeof value === "object") {
    return Object.keys(value).sort().flatMap((key) => copyKeyPaths(value[key], prefix ? prefix + "." + key : key));
  }
  return [prefix];
}

export function coverCopy(lang) {
  return COVER_COPY[lang === "en" ? "en" : "es"];
}

export function readCoverLang(storage) {
  return storage?.getItem(COVER_LANG_KEY) === "en" ? "en" : "es";
}

export function rememberCoverLang(storage, lang) {
  const next = lang === "en" ? "en" : "es";
  storage?.setItem(COVER_LANG_KEY, next);
  return next;
}

/** Enlaces viejos a la demo (#demo, #ejemplo): la demo ya no existe y esas rutas muestran la portada. */
export function isLegacyDemoRoute(route) {
  const page = String(route || "").replace(/^\/+/, "").split("/")[0];
  return page === "demo" || page === "ejemplo";
}
