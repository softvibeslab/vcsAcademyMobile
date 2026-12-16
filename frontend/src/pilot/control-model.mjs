// Home «Centro de control» (propuesta 3 elegida por Roger, 15-dic-2026).
// Sin datos (visitante o cuenta sin registros) cada métrica muestra ceros: «00.00» conteos,
// «$00.00» dinero y «00.00%» porcentajes (Roger, 15-dic-2026: quitar los guiones del marcador anterior).
// Con registros del Goal Sheet se muestran los valores reales.
import { metricsFor, periodEntries, localDate, money } from "./model.mjs";

export const ZERO_COUNT = "00.00";
export const ZERO_MONEY = "$00.00";
export const ZERO_PERCENT = "00.00%";

const nf = new Intl.NumberFormat("es-MX", { maximumFractionDigits: 0 });

/** Texto de una métrica: ceros si no hay dato; si lo hay, el valor con prefijo/sufijo ($ o %). */
export function metricText(value, { hasData, prefix = "", suffix = "" } = {}) {
  if (!hasData || value === null || value === undefined || Number.isNaN(Number(value)))
    return prefix == "$" ? ZERO_MONEY : suffix == "%" ? ZERO_PERCENT : ZERO_COUNT;
  return prefix + nf.format(Number(value)) + suffix;
}

/** Meta guardada en este navegador (misma clave y regla que Perfil y el Home anterior). */
export function readMonthlyGoal(userId, storage, today = localDate()) {
  if (!userId) return 0;
  try {
    const store = storage ?? (typeof localStorage === "undefined" ? null : localStorage);
    const goal = JSON.parse(store?.getItem("sa.pilot.goal." + userId) || "{}");
    return goal.month === today.slice(0, 7) ? Number(goal.amount) || 0 : 0;
  } catch {
    return 0;
  }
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
    salesCount: metrics.salesCount,
    closingPercent: metrics.closingPercent,
    vpg: metrics.vpg,
    monthRecords: monthEntries.length,
    heatmap: monthHeatmap(monthEntries, today),
    text: {
      actual: metricText(month.volume, { hasData: hasMonthData, prefix: "$" }),
      goal: metricText(goal, { hasData: goalDefined, prefix: "$" }),
      progress: metricText(percent, { hasData: goalDefined && hasMonthData, suffix: "%" }),
      tours: metricText(metrics.qualifiedTours, { hasData: hasPeriodData }),
      sales: metricText(metrics.salesCount, { hasData: hasPeriodData }),
      closing: metricText(metrics.closingPercent, { hasData: hasPeriodData, suffix: "%" }),
      vpg: metricText(metrics.vpg, { hasData: hasPeriodData, prefix: "$" }),
      records: metricText(monthEntries.length, { hasData: hasMonthData }),
    },
  };
}

/** Celdas del mapa de calor del mes (semanas que empiezan en lunes). level 0-4 según registros del día. */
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
