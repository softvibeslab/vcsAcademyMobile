// Portada pública de la versión B. Los datos de ejemplo no salen de la red
// ni se guardan en localStorage. La intención de practicar vive en sessionStorage.
import { loanPayment } from "./calculators-model.mjs";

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

export const DEMO_MONTH_PERCENT = 68;

export const DEMO_PANEL = Object.freeze({
  name: "Vendedor Demo",
  greeting: "Martes · hoy tienes 2 tours y 1 seguimiento.",
  kpis: Object.freeze([
    ["Tours hoy", "2", "1 pendiente"],
    ["Ventas del mes", "6", "↑ 2 vs. mes pasado"],
    ["Cierre", "32%", "meta 30%"],
    ["VPG", "$1,800", "por tour calificado"],
  ]),
  agenda: Object.freeze([
    ["10:00", "Tour · Familia Pérez", "Primera visita · 4 personas", "Listo"],
    ["12:30", "Tour · Pareja Ramírez", "Viene recomendada", "Pendiente"],
    ["16:00", "Seguimiento · Sr. Torres", "«Lo voy a pensar» · llamada", "Hoy"],
  ]),
  monthPercent: 68,
  tools: Object.freeze([
    ["Smart Diary", "Anota cada visita y recibe «Para tu próxima visita»."],
    ["Coach IA", "Practica objeciones cuando quieras."],
    ["Agenda", "Tus tours y seguimientos en un solo lugar."],
    ["Pitch book", "Guiones y respuestas a objeciones."],
  ]),
});

export const COVER_LANG_KEY = "sa.pilot.coverLang";

const feature = (title, line) => Object.freeze({ title, line });
const row = (label, value, note) => Object.freeze([label, value, note]);
const visit = (time, title, detail, status, warm = false) => Object.freeze({ time, title, detail, status, warm });

export const COVER_COPY = Object.freeze({
  es: Object.freeze({
    langLabel: "Idioma",
    es: "Español",
    en: "English",
    login: "Iniciar sesión",
    practice: "Empezar a practicar",
    have: "¿Ya tienes cuenta?",
    signIn: "Inicia sesión",
    scroll: "Mira a tu agente coach en acción ↓",
    by: "by AgenticOS",
    heroStatus: "Tu agente coach está en línea",
    back: "Volver",
    backLabel: "Volver a la portada",
    robotLabel: "Robot animado del coach de ventas",
    features: Object.freeze([
      feature("Coach de ventas con IA", "Ensaya la respuesta cuando un cliente dice «Lo voy a pensar»."),
      feature("Presentación ganadora", "Recorre la presentación ganadora, paso a paso."),
      feature("Recursos y mucho más", "Guiones, agenda, calculadoras y tu hoja de metas."),
    ]),
    eyebrow: "Así entrena tu agente coach",
    demoTitle: "Entra al sistema: tu entrenamiento, en vivo",
    demoLead: "Explora el demo sin registrarte: tu panel, tus calculadoras y tu hoja de metas, con datos de ejemplo.",
    example: "EJEMPLO",
    bannerTitle: "Home de ejemplo.",
    bannerBody: "Todos los nombres, tours y cifras de esta sección son datos demo, no reales. Al registrarte verás los tuyos.",
    secPanel: "Tu panel",
    panelLabel: "Vista previa del panel (ejemplo)",
    appbar: "Inicio · tu panel",
    hello: "Hola,",
    seller: "Vendedor Demo",
    greeting: "Martes · hoy tienes 2 tours y 1 seguimiento.",
    kpis: Object.freeze([
      row("Tours hoy", "2", "1 pendiente"),
      row("Ventas del mes", "6", "↑ 2 vs. mes pasado"),
      row("Cierre", "32%", "meta 30%"),
      row("VPG", "$1,800", "por tour calificado"),
    ]),
    agendaTitle: "Agenda de hoy",
    agendaZone: "Hora de Cancún",
    tourCount: "2 tours",
    agenda: Object.freeze([
      visit("10:00", "Tour · Familia Pérez", "Primera visita · 4 personas", "Listo"),
      visit("12:30", "Tour · Pareja Ramírez", "Viene recomendada", "Pendiente", true),
      visit("16:00", "Seguimiento · Sr. Torres", "«Lo voy a pensar» · llamada", "Hoy", true),
    ]),
    monthTitle: "Meta del mes",
    monthUnit: "Volumen en USD",
    tools: Object.freeze([
      row("Smart Diary", "", "Anota cada visita y recibe «Para tu próxima visita»."),
      row("Coach IA", "", "Practica objeciones cuando quieras."),
      row("Agenda", "", "Tus tours y seguimientos en un solo lugar."),
      row("Pitch book", "", "Guiones y respuestas a objeciones."),
    ]),
    secCalc: "Calculadora de venta",
    calcLabel: "Calculadora de venta (ejemplo interactivo)",
    calcTitle: "Calcula tu venta",
    calcHint: "Mueve los valores y mira el resultado",
    price: "Precio · USD",
    down: "Enganche · %",
    closing: "Costo de contrato · USD",
    rate: "Tasa nominal anual · %",
    term: "Plazo · meses",
    termLabel: "Plazo en meses",
    due: "Total a pagar al firmar",
    dueNote: "Enganche + costo de contrato",
    downResult: "Enganche",
    closingResult: "Costo de contrato",
    principal: "Saldo a financiar",
    monthly: "Mensualidad estimada",
    invalid: "Revisa los valores. Usan el mismo rango que la calculadora de la app.",
    calcFine: "Misma fórmula que Enganche y mensualidades. El costo de contrato se paga al firmar y no se financia. Es una estimación, no una oferta.",
    secGoal: "Tu hoja de metas",
    goalLabel: "Goal Sheet de ejemplo",
    goalTitle: "Mi meta de este mes",
    goalHint: "Tus tours, ventas y avance",
    goalMeta: "Meta mensual",
    goalNow: "Actual",
    goalProgress: "Avance",
    progressLabel: "Avance de la meta mensual",
    commission: "Volumen en USD · Comisión estimada del mes:",
    rateNote: "(6%)",
    qualified: "Tours calificados",
    goalTours: "meta 28",
    sales: "Ventas",
    goalSales: "meta 8",
    close: "Cierre",
    goalClose: "meta 30%",
    vpgNote: "volumen / tour",
    weeksLabel: "Volumen por semana · USD (ejemplo)",
    weeksAria: "Volumen por semana, ejemplo",
    weeks: Object.freeze(["S1", "S2", "S3", "S4 · en curso"]),
    addSale: "+ Venta de ejemplo",
    addTour: "+ 1 tour",
    reset: "Restablecer",
    secCoach: "Practica con el Coach",
    coachLabel: "Práctica con el Coach (ejemplo)",
    coachTitle: "Ensaya «Lo voy a pensar»",
    coachHint: "El Coach hace de cliente y al final te califica",
    chat: Object.freeze([
      Object.freeze({ who: "coach", label: "COACH · CLIENTE", text: "Me gustó, pero lo voy a pensar y te aviso." }),
      Object.freeze({ who: "user", label: "TÚ", text: "Claro. Para ayudarte a decidir, ¿qué es lo que te gustaría pensar: el precio, el momento o la membresía?" }),
      Object.freeze({ who: "coach", label: "COACH · CLIENTE", text: "Más que nada el momento, quiero hablarlo con mi esposa." }),
    ]),
    score: "8/10",
    scoreTitle: "Buena pregunta de descubrimiento.",
    scoreNote: "Siguiente nivel: ofrece una cita con tu pareja antes de que se vayan.",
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
    footDemo: "Los nombres y cifras del demo son datos de ejemplo.",
  }),
  en: Object.freeze({
    langLabel: "Language",
    es: "Español",
    en: "English",
    login: "Log in",
    practice: "Start practicing",
    have: "Already have an account?",
    signIn: "Log in",
    scroll: "Watch your AI coach agent in action ↓",
    by: "by AgenticOS",
    heroStatus: "Your AI coach agent is online",
    back: "Back",
    backLabel: "Back to the home page",
    robotLabel: "Animated sales coach robot",
    features: Object.freeze([
      feature("AI Sales Coach", "Practice the reply when a client says “Let me think about it.”"),
      feature("Winning Roadmap", "Walk the winning roadmap, one step at a time."),
      feature("Resources and much more", "Scripts, calendar, calculators, and your goal sheet."),
    ]),
    eyebrow: "See how your coach agent trains",
    demoTitle: "Enter the system: your training, live",
    demoLead: "Explore the demo without signing up: your panel, your calculators, and your goal sheet, with sample data.",
    example: "SAMPLE",
    bannerTitle: "Sample home.",
    bannerBody: "Every name, tour, and figure in this section is demo data, not real. After you sign up, you will see your own.",
    secPanel: "Your panel",
    panelLabel: "Panel preview (sample)",
    appbar: "Home · your panel",
    hello: "Hello,",
    seller: "Demo Seller",
    greeting: "Tuesday · you have 2 tours and 1 follow-up today.",
    kpis: Object.freeze([
      row("Tours today", "2", "1 pending"),
      row("Sales this month", "6", "↑ 2 vs. last month"),
      row("Close rate", "32%", "goal 30%"),
      row("VPG", "$1,800", "per qualified tour"),
    ]),
    agendaTitle: "Today's agenda",
    agendaZone: "Cancún time",
    tourCount: "2 tours",
    agenda: Object.freeze([
      visit("10:00", "Tour · Pérez family", "First visit · 4 people", "Ready"),
      visit("12:30", "Tour · Ramírez couple", "Referred", "Pending", true),
      visit("16:00", "Follow-up · Mr. Torres", "“Let me think about it” · call", "Today", true),
    ]),
    monthTitle: "Month goal",
    monthUnit: "Volume in USD",
    tools: Object.freeze([
      row("Smart Diary", "", "Log each visit and get “For your next visit.”"),
      row("AI Coach", "", "Practice objections whenever you want."),
      row("Agenda", "", "Your tours and follow-ups in one place."),
      row("Pitch book", "", "Scripts and answers to objections."),
    ]),
    secCalc: "Sale calculator",
    calcLabel: "Sale calculator (interactive sample)",
    calcTitle: "Calculate your sale",
    calcHint: "Move the values and see the result",
    price: "Price · USD",
    down: "Down payment · %",
    closing: "Contract cost · USD",
    rate: "Nominal annual rate · %",
    term: "Term · months",
    termLabel: "Term in months",
    due: "Total due at signing",
    dueNote: "Down payment + contract cost",
    downResult: "Down payment",
    closingResult: "Contract cost",
    principal: "Balance to finance",
    monthly: "Estimated monthly payment",
    invalid: "Check the values. They use the same range as the in-app calculator.",
    calcFine: "Same formula as Down payment and monthly payments. The contract cost is paid at signing and is not financed. This is an estimate, not an offer.",
    secGoal: "Your goal sheet",
    goalLabel: "Sample Goal Sheet",
    goalTitle: "My goal this month",
    goalHint: "Your tours, sales, and progress",
    goalMeta: "Monthly goal",
    goalNow: "Current",
    goalProgress: "Progress",
    progressLabel: "Monthly goal progress",
    commission: "Volume in USD · Estimated commission this month:",
    rateNote: "(6%)",
    qualified: "Qualified tours",
    goalTours: "goal 28",
    sales: "Sales",
    goalSales: "goal 8",
    close: "Close rate",
    goalClose: "goal 30%",
    vpgNote: "volume / tour",
    weeksLabel: "Volume by week · USD (sample)",
    weeksAria: "Volume by week, sample",
    weeks: Object.freeze(["S1", "S2", "S3", "S4 · in progress"]),
    addSale: "+ Sample sale",
    addTour: "+ 1 tour",
    reset: "Reset",
    secCoach: "Practice with the Coach",
    coachLabel: "Coach practice (sample)",
    coachTitle: "Practice “Let me think about it”",
    coachHint: "The Coach plays the client and scores you at the end",
    chat: Object.freeze([
      Object.freeze({ who: "coach", label: "COACH · CLIENT", text: "I liked it, but let me think about it and I’ll let you know." }),
      Object.freeze({ who: "user", label: "YOU", text: "Of course. To help you decide, what would you like to think about: the price, the timing, or the membership?" }),
      Object.freeze({ who: "coach", label: "COACH · CLIENT", text: "Mostly the timing. I want to talk it over with my wife." }),
    ]),
    score: "8/10",
    scoreTitle: "Good discovery question.",
    scoreNote: "Next level: offer a meeting with your partner before they leave.",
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
    footDemo: "The names and figures in the demo are sample data.",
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

export const DEMO_GOAL = Object.freeze({
  meta: 50000,
  volume: 34000,
  tours: 19,
  sales: 6,
  commissionRate: 0.06,
  weeks: Object.freeze([
    ["S1", 48],
    ["S2", 62],
    ["S3", 78],
    ["S4 · en curso", 40],
  ]),
});

export const DEMO_LOAN = Object.freeze({ price: 18000, down: 20, closing: 495, rate: 12, months: 48 });
export const LOAN_TERMS = Object.freeze([24, 36, 48, 60]);

export const DEMO_CHAT = Object.freeze([
  ["coach", "COACH · CLIENTE", "Me gustó, pero lo voy a pensar y te aviso."],
  ["user", "TÚ", "Claro. Para ayudarte a decidir, ¿qué es lo que te gustaría pensar: el precio, el momento o la membresía?"],
  ["coach", "COACH · CLIENTE", "Más que nada el momento, quiero hablarlo con mi esposa."],
]);

export const DEMO_SCORE = Object.freeze({
  score: "8/10",
  title: "Buena pregunta de descubrimiento.",
  note: "Siguiente nivel: ofrece una cita con tu pareja antes de que se vayan.",
});

export function previewLoan(input = DEMO_LOAN) {
  try {
    return loanPayment(input.price, input.down, input.rate ?? DEMO_LOAN.rate, input.months, input.closing);
  } catch {
    return null;
  }
}

export function goalSnapshot(state) {
  const tours = Math.max(0, Number(state.tours) || 0);
  const sales = Math.max(0, Number(state.sales) || 0);
  const volume = Math.max(0, Number(state.volume) || 0);
  const meta = Number(state.meta) || 0;
  return {
    volume,
    percent: meta > 0 ? Math.min(100, Math.round((volume / meta) * 100)) : 0,
    commission: Math.round(volume * (Number(state.commissionRate) || 0)),
    tours,
    sales,
    closing: tours > 0 ? Math.round((sales / tours) * 100) : 0,
    vpg: tours > 0 ? Math.round(volume / tours) : 0,
  };
}

export function addExampleSale(state, price) {
  const amount = Number(price) > 0 ? Number(price) : 0;
  const sales = state.sales + 1;
  return { ...state, volume: state.volume + amount, sales, tours: Math.max(state.tours, sales) };
}

export function addExampleTour(state) {
  return { ...state, tours: state.tours + 1 };
}

/** Vista aparte del demo (#demo). #ejemplo se acepta por compatibilidad con enlaces viejos. */
export const PUBLIC_DEMO_ROUTE = "demo";
export function isPublicDemoRoute(route) {
  const page = String(route || "").replace(/^\/+/, "").split("/")[0];
  return page === "demo" || page === "ejemplo";
}
