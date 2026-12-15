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
