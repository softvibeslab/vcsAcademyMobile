// Home «Centro de control» (propuesta 3 elegida por Roger, 15-dic-2026).
// Sin datos (visitante o cuenta sin registros) cada métrica muestra ceros: «00» conteos,
// «$00» dinero y «00%» porcentajes (Roger, 15-dic-2026: quitar los guiones del marcador anterior).
// Con registros del Goal Sheet se muestran los valores reales.
import { metricsFor, periodEntries, localDate, money } from "./model.mjs";

export const ZERO_COUNT = "00";
export const ZERO_MONEY = "$00";
export const ZERO_PERCENT = "00%";

const nf = new Intl.NumberFormat("es-MX", { maximumFractionDigits: 0 });

/** Texto de una métrica: ceros si no hay dato; si lo hay, el valor con prefijo/sufijo ($ o %). */
export function metricText(value, { hasData, prefix = "", suffix = "" } = {}) {
  if (!hasData || value === null || value === undefined || Number.isNaN(Number(value)))
    return prefix == "$" ? ZERO_MONEY : suffix == "%" ? ZERO_PERCENT : ZERO_COUNT;
  return prefix + nf.format(Number(value)) + suffix;
}

export const PENDING_GOAL_KEY = "sa.pilot.pendingGoal";
export const DEFAULT_MONTHLY_GOAL = 50000;

/** Lee una meta pendiente elegida en el onboarding (antes de tener userId). */
export function readPendingGoal(storage, today = localDate()) {
  try {
    const store = storage ?? (typeof localStorage === "undefined" ? null : localStorage);
    const goal = JSON.parse(store?.getItem(PENDING_GOAL_KEY) || "{}");
    return goal.month === today.slice(0, 7) ? Number(goal.amount) || 0 : 0;
  } catch {
    return 0;
  }
}

/** Guarda (o limpia si amount <= 0) la meta mensual elegida en el onboarding. */
export function savePendingGoal(amount, storage, today = localDate()) {
  const store = storage ?? (typeof localStorage === "undefined" ? null : localStorage);
  if (!store) return 0;
  const num = Number(amount);
  try {
    if (!(num > 0) || !Number.isFinite(num)) {
      store.removeItem(PENDING_GOAL_KEY);
      return 0;
    }
    store.setItem(PENDING_GOAL_KEY, JSON.stringify({ month: today.slice(0, 7), amount: String(num) }));
    return num;
  } catch {
    return 0;
  }
}

/** Guarda la meta mensual del usuario (misma clave que Perfil y el Home). */
export function saveMonthlyGoal(userId, amount, storage, today = localDate()) {
  const num = Number(amount);
  if (!(num > 0) || !Number.isFinite(num)) throw Error("Escribe una meta mayor a cero.");
  if (!userId) return savePendingGoal(num, storage, today);
  const store = storage ?? (typeof localStorage === "undefined" ? null : localStorage);
  if (store) {
    try {
      store.setItem("sa.pilot.goal." + userId, JSON.stringify({ month: today.slice(0, 7), amount: String(num) }));
      store.removeItem(PENDING_GOAL_KEY);
    } catch {
      // Modo privado sin almacenamiento.
    }
  }
  return num;
}

/** Aplica la meta elegida en el onboarding a la cuenta recién iniciada. */
export function claimPendingGoal(userId, storage, today = localDate()) {
  if (!userId) return 0;
  const pending = readPendingGoal(storage, today);
  if (!(pending > 0)) return 0;
  return saveMonthlyGoal(userId, pending, storage, today);
}

/** Meta guardada en este navegador (misma clave y regla que Perfil y el Home anterior). */
export function readMonthlyGoal(userId, storage, today = localDate()) {
  const store = storage ?? (typeof localStorage === "undefined" ? null : localStorage);
  if (userId) {
    try {
      const goal = JSON.parse(store?.getItem("sa.pilot.goal." + userId) || "{}");
      if (goal.month === today.slice(0, 7) && Number(goal.amount) > 0) return Number(goal.amount);
    } catch {
      // continúa al fallback pendiente
    }
  }
  return readPendingGoal(store, today);
}

/**
 * Semáforo de ritmo de meta (Roger, 15-dic-2026: «When under budget red can work like on zeroes»).
 * Ritmo esperado:
 * - Mes: meta mensual × (día del mes / días del mes), contando hoy.
 * - Semana: meta mensual / días del mes × días transcurridos de la semana (lunes = 1 … hoy).
 * - Hoy: meta mensual / días del mes.
 * Semana y Hoy se comparan contra el volumen del periodo elegido; Mes contra el volumen del mes.
 */
export function daysInMonth(today = localDate()) {
  const [y, m] = today.slice(0, 7).split("-").map(Number);
  return new Date(y, m, 0).getDate();
}

export function goalPace(goal, period = "month", today = localDate()) {
  const g = Number(goal) || 0;
  if (g <= 0) return 0;
  const dim = daysInMonth(today);
  const daily = g / dim;
  if (period === "today") return daily;
  if (period === "week") {
    const dow = (new Date(today + "T12:00:00").getDay() + 6) % 7;
    return daily * (dow + 1);
  }
  return daily * Number(today.slice(8, 10));
}

export const PACE_LABELS = Object.freeze({
  empty: "EN ESPERA DE DATOS",
  red: "BAJO META",
  yellow: "CERCA DE LA META",
  green: "EN META",
  neutral: "SIN META DEFINIDA",
});

/** Estado del semáforo: empty (sin datos, rojo), neutral (sin meta, verde), red (<80%), yellow (80–99.99%), green (≥100%). */
export function paceStatus({ hasData, goalDefined, actual, pace }) {
  if (!hasData) return { state: "empty", ratio: null };
  if (!goalDefined || !(pace > 0)) return { state: "neutral", ratio: null };
  const ratio = (Number(actual) || 0) / pace;
  const state = ratio < 0.8 ? "red" : ratio < 1 ? "yellow" : "green";
  return { state, ratio };
}

/**
 * Modelo de vista del tablero.
 * - entries: registros del Goal Sheet de la cuenta (vacío para visitante).
 * - goal: meta mensual en USD (0 = sin definir).
 * - period: 'today' | 'week' | 'month' (selector del Home con cuenta).
 */
export function controlModel({ entries = [], goal = 0, period = "month", today = localDate(), visitor = false } = {}) {
  const list = Array.isArray(entries) ? entries : [];
  const monthEntries = periodEntries(list, "month", today);
  const periodList = periodEntries(list, period, today);
  const month = metricsFor(monthEntries);
  const metrics = metricsFor(periodList);
  const hasMonthData = monthEntries.length > 0;
  const hasPeriodData = periodList.length > 0;
  const goalDefined = Number(goal) > 0;
  const percent = goalDefined ? Math.round((month.volume / goal) * 100) : null;
  return {
    visitor,
    period,
    hasMonthData,
    hasPeriodData,
    goalDefined,
    goal: goalDefined ? Number(goal) : null,
    monthVolume: month.volume,
    percent,
    dialPercent: percent === null ? 0 : Math.max(0, Math.min(100, percent)),
    qualifiedTours: metrics.qualifiedTours,
    // Socios / No socios (Roger, 15-dic-2026): canal «partners» = Socios; «agency» (Agencia) = No socios.
    // Los tours sin canal no se suman a ninguno de los dos (igual que «Distribución por canal»).
    partnerTours: metrics.channels?.partners?.qualifiedTours || 0,
    nonPartnerTours: metrics.channels?.agency?.qualifiedTours || 0,
    unassignedTours: metrics.channels?.unassigned?.qualifiedTours || 0,
    salesCount: metrics.salesCount,
    closingPercent: metrics.closingPercent,
    vpg: metrics.vpg,
    monthRecords: monthEntries.length,
    heatmap: monthHeatmap(monthEntries, today),
    pace: goalPace(goal, period, today),
    paceActual: period === "month" ? month.volume : metrics.volume,
    ...(() => {
      const st = paceStatus({
        hasData: period === "month" ? hasMonthData : hasPeriodData,
        goalDefined,
        actual: period === "month" ? month.volume : metrics.volume,
        pace: goalPace(goal, period, today),
      });
      return { paceState: st.state, paceRatio: st.ratio, paceLabel: PACE_LABELS[st.state] };
    })(),
    text: {
      actual: metricText(month.volume, { hasData: hasMonthData, prefix: "$" }),
      goal: metricText(goal, { hasData: goalDefined, prefix: "$" }),
      progress: metricText(percent, { hasData: goalDefined && hasMonthData, suffix: "%" }),
      tours: metricText(metrics.qualifiedTours, { hasData: hasPeriodData }),
      partners: metricText(metrics.channels?.partners?.qualifiedTours || 0, { hasData: hasPeriodData }),
      nonPartners: metricText(metrics.channels?.agency?.qualifiedTours || 0, { hasData: hasPeriodData }),
      sales: metricText(metrics.salesCount, { hasData: hasPeriodData }),
      closing: metricText(metrics.closingPercent, { hasData: hasPeriodData, suffix: "%" }),
      vpg: metricText(metrics.vpg, { hasData: hasPeriodData, prefix: "$" }),
      records: metricText(monthEntries.length, { hasData: hasMonthData }),
    },
  };
}

/** Celdas del mapa de calor del mes (semanas que empiezan en lunes). level 0-4 según registros del día. */
/**
 * Recordatorio de follow up: el siguiente seguimiento pendiente (fecha de hoy o futura más cercana);
 * si todos quedaron atrás, el vencido más reciente. reminders = /api/reminders/upcoming (Goal Sheet).
 */
export function nextFollowUp(reminders, today = localDate()) {
  const list = (Array.isArray(reminders) ? reminders : [])
    .filter((r) => r && /^\d{4}-\d{2}-\d{2}$/.test(String(r.follow_up_date || "")))
    .slice()
    .sort((a, b) => String(a.follow_up_date).localeCompare(String(b.follow_up_date)));
  const upcoming = list.find((r) => r.follow_up_date >= today);
  if (upcoming) return { ...upcoming, overdue: false, pending: list.filter((r) => r.follow_up_date >= today).length };
  const overdue = list.filter((r) => r.follow_up_date < today);
  if (overdue.length) return { ...overdue[overdue.length - 1], overdue: true, pending: 0 };
  return null;
}

export function monthHeatmap(monthEntries, today = localDate()) {
  const [y, m] = today.slice(0, 7).split("-").map(Number);
  const days = new Date(y, m, 0).getDate();
  const lead = (new Date(y, m - 1, 1).getDay() + 6) % 7;
  const counts = {};
  for (const e of monthEntries || []) counts[e.date] = (counts[e.date] || 0) + 1;
  const max = Math.max(1, ...Object.values(counts));
  const cells = [];
  for (let i = 0; i < lead; i++) cells.push({ empty: true, key: "lead" + i });
  for (let d = 1; d <= days; d++) {
    const date = today.slice(0, 8) + String(d).padStart(2, "0");
    const count = counts[date] || 0;
    cells.push({ key: date, date, day: d, count, today: date === today, future: date > today, level: count ? Math.max(1, Math.ceil((count / max) * 4)) : 0 });
  }
  while (cells.length % 7) cells.push({ empty: true, key: "tail" + cells.length });
  return { cells, days, records: (monthEntries || []).length };
}

export { money };
