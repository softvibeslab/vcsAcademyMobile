// Simulación del aro «Mi GOAL» cuando el Home no tiene datos reales (Roger, 15-dic-2026:
// «Dejar que el usuario pueda mover el aro en la primera interacción para que vea cómo funciona el Dashboard»).
// Todo es local: no se guarda el valor simulado ni se envía a la API.
import { goalPace, paceStatus, PACE_LABELS } from "./control-model.mjs";
import { localDate, money } from "./model.mjs";

/** Meta mensual de ejemplo cuando la cuenta (o el visitante) no tiene meta definida. */
export const SIM_EXAMPLE_GOAL = 60000;
/** El aro recorre 0–120% del ritmo de la meta en una vuelta completa. */
export const SIM_MAX_PERCENT = 120;
/** Una vuelta completa del aro = 360°. */
export const SIM_STEP = 5;
export const SIM_HOLD_MS = 2500;
export const SIM_RETURN_MS = 700;
export const DIAL_TRIED_KEY = "sa.pilot.homeDialTried";

export const clampSim = (p) => Math.max(0, Math.min(SIM_MAX_PERCENT, Number(p) || 0));

/** Ángulo (grados, horario desde arriba) del punto (x, y) respecto al centro (cx, cy). */
export function angleFromPoint(cx, cy, x, y) {
  const deg = (Math.atan2(x - cx, -(y - cy)) * 180) / Math.PI;
  return (deg + 360) % 360;
}

/** Porcentaje simulado para un ángulo: 360° = 120%. Se redondea a entero. */
export function percentFromAngle(angle) {
  const a = ((Number(angle) % 360) + 360) % 360;
  return Math.round(clampSim((a / 360) * SIM_MAX_PERCENT));
}

/** Ángulo del tirador para un porcentaje simulado. */
export function angleFromPercent(percent) {
  return (clampSim(percent) / SIM_MAX_PERCENT) * 360;
}

/** Posición del tirador (en el viewBox 0 0 104 104, radio r). */
export function handlePoint(percent, r = 44, c = 52) {
  const rad = (angleFromPercent(percent) * Math.PI) / 180;
  return { x: c + r * Math.sin(rad), y: c - r * Math.cos(rad) };
}

/**
 * Evita saltos al cruzar el origen: si el nuevo ángulo queda del otro lado del 0°,
 * se queda en el extremo más cercano (0 o 120) según de dónde venía.
 */
export function resolveCrossing(prevPercent, nextPercent) {
  if (prevPercent <= 30 && nextPercent >= 90) return 0;
  if (prevPercent >= 90 && nextPercent <= 30) return SIM_MAX_PERCENT;
  return nextPercent;
}

/** Meta usada en la simulación: la meta real del mes si existe; si no, la de ejemplo. */
export function simulationGoal(goal) {
  return Number(goal) > 0 ? Number(goal) : SIM_EXAMPLE_GOAL;
}

/**
 * Valores simulados para un porcentaje del ritmo mensual.
 * actual = ritmo del mes × porcentaje / 100. El avance del aro se muestra respecto a la meta mensual.
 */
export function simulate(percent, { goal = SIM_EXAMPLE_GOAL, today = localDate() } = {}) {
  const p = clampSim(percent);
  const g = simulationGoal(goal);
  const pace = goalPace(g, "month", today);
  const actual = Math.round((pace * p) / 100);
  const st = paceStatus({ hasData: true, goalDefined: true, actual: p, pace: 100 });
  const goalPercent = g > 0 ? Math.round((actual / g) * 100) : 0;
  // Métricas de ejemplo proporcionales al avance simulado.
  const tours = Math.round((p / 100) * 20);
  const sales = Math.round(tours * 0.4);
  const closing = tours ? Math.round((sales / tours) * 100) : 0;
  const vpg = tours ? Math.round(actual / tours) : 0;
  const nf = new Intl.NumberFormat("es-MX", { maximumFractionDigits: 0 });
  return {
    percent: p,
    goal: g,
    pace,
    actual,
    state: st.state,
    label: PACE_LABELS[st.state],
    goalPercent,
    dialFill: Math.min(100, goalPercent),
    tours,
    sales,
    closing,
    vpg,
    text: {
      actual: money(actual),
      goal: money(g),
      progress: goalPercent + "%",
      pacePercent: Math.round(p) + "%",
      tours: nf.format(tours),
      sales: nf.format(sales),
      closing: closing + "%",
      vpg: money(vpg),
    },
  };
}

export function readDialTried(storage) {
  try {
    return (storage ?? localStorage).getItem(DIAL_TRIED_KEY) === "1";
  } catch {
    return false;
  }
}

export function rememberDialTried(storage) {
  try {
    (storage ?? localStorage).setItem(DIAL_TRIED_KEY, "1");
    return true;
  } catch {
    return false;
  }
}
