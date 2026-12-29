import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { ZERO_COUNT, ZERO_MONEY, ZERO_PERCENT, metricText, controlModel, monthHeatmap } from "./control-model.mjs";

const source = (name) => readFile(new URL("./" + name, import.meta.url), "utf8");
const today = "2026-12-15";

test("sin datos todas las métricas del Home muestran ceros: 00, $00 y 00%", () => {
  assert.deepEqual([ZERO_COUNT, ZERO_MONEY, ZERO_PERCENT], ["00", "$00", "00%"]);
  for (const model of [controlModel({ visitor: true, today }), controlModel({ entries: [], goal: 0, today })]) {
    assert.deepEqual(model.text, {
      actual: "$00",
      goal: "$00",
      progress: "00%",
      tours: "00",
      sales: "00",
      closing: "00%",
      vpg: "$00",
      records: "00",
      partners: "00",
      nonPartners: "00",
    });
    for (const v of Object.values(model.text)) assert.doesNotMatch(v, /--|-:-|—/);
  }
  assert.equal(metricText(5, { hasData: false }), "00");
});

test("con registros del Goal Sheet el Home muestra los valores reales de las mismas fuentes", () => {
  const entries = [
    { date: "2026-12-02", tour_outcome: "qualified", sales_outcome: "sold", sales_volume: 4000, number_of_sales: 1 },
    { date: "2026-12-10", tour_outcome: "qualified", sales_outcome: "not_sold", sales_volume: 0, number_of_sales: 0 },
    { date: "2026-12-15", tour_outcome: "qualified", sales_outcome: "sold", sales_volume: 2000, number_of_sales: 1 },
    { date: "2026-11-20", tour_outcome: "qualified", sales_outcome: "sold", sales_volume: 9000, number_of_sales: 1 },
  ];
  const m = controlModel({ entries, goal: 12000, today });
  assert.equal(m.text.goal, "$12,000");
  assert.equal(m.text.actual, "$6,000");
  assert.equal(m.text.progress, "50%");
  assert.equal(m.dialPercent, 50);
  assert.equal(m.text.tours, "3");
  assert.equal(m.text.sales, "2");
  assert.equal(m.text.closing, "67%");
  assert.equal(m.text.vpg, "$2,000");
  assert.equal(m.text.records, "3");
  // Con datos, un valor real de cero se muestra como 0 (no es el marcador).
  const z = controlModel({ entries: [{ date: "2026-12-03", tour_outcome: "qualified", sales_outcome: "not_sold", sales_volume: 0, number_of_sales: 0 }], goal: 0, today });
  assert.equal(z.text.sales, "0");
  assert.equal(z.text.goal, "$00");
  assert.equal(z.text.progress, "00%");
});

test("el mapa de calor del mes empieza en lunes y marca hoy", () => {
  const hm = monthHeatmap([{ date: "2026-12-15" }, { date: "2026-12-15" }], today);
  const lead = hm.cells.findIndex((c) => !c.empty);
  assert.equal(lead, 1); // 1-dic-2026 es martes
  assert.equal(hm.cells.length % 7, 0);
  const hoy = hm.cells.find((c) => c.today);
  assert.equal(hoy.count, 2);
  assert.equal(hoy.level, 4);
});

test("el Home del visitante y el de la cuenta usan el tablero Centro de control y conservan sus botones", async () => {
  const guest = await source("GuestWorkspace.jsx");
  assert.match(guest, /<ControlDashboard model=\{model\} followUpCta=/);
  assert.match(guest, /const model = controlModel\(\{ visitor: true \}\);/);
  assert.match(guest, /<VisitorBanner onSignIn=\{\(\) => onSignIn\("home"\)\} \/>/);
  assert.doesNotMatch(guest, /Empieza a explorar/);
  assert.doesNotMatch(guest, /pilot-goal-summary|pilot-home-metrics/);
  const home = await source("Workspace.jsx");
  assert.match(home, /<ControlDashboard model=\{model\} reminders=/);
  assert.doesNotMatch(home, /pilot-goal-summary|pilot-home-metrics/);
  const view = await source("ControlDashboard.jsx");
  assert.match(view, /MI GOAL/);
  // Roger (15-dic-2026): sin embudo de ventas ni gadgets; en su lugar la tarjeta «Mis métricas» con las tres cajas.
  assert.doesNotMatch(view, /Embudo de ventas|TOURS → VENTAS → CIERRE|cc-funnel|cc-arr|cc-fn-bars|cc-fn-note|El embudo se llena|gadget/i);
  assert.match(view, /aria-label="Mis métricas"/);
  assert.match(view, /<h3>Mis métricas<\/h3>/);
  assert.match(view, /Tours calificados/);
  // Roger (15-dic-2026, v2): se quitan «Actividad del mes» y VPG; «Mis métricas» muestra Socios, No socios, Ventas, % de cierre y Número de tours.
  assert.doesNotMatch(view, /Actividad del mes|cc-heat|aria-label="VPG"|cc-vpg/);
  for (const label of ["SOCIOS", "NO SOCIOS", "VENTAS", "% DE CIERRE", "NÚMERO DE TOURS"]) assert.ok(view.includes("<small>" + label + "</small>"), label);
  assert.match(view, /Recordatorio de follow up/);
  assert.match(view, /Abrir Smart Diary/);
  assert.match(view, /href="#diary"/);
});

test("ningún archivo del Home conserva «--:--» y las tarjetas viejas del Home (canal, follow-ups, Goal Sheet) siguen fuera", async () => {
  for (const f of ["Workspace.jsx", "GuestWorkspace.jsx", "ControlDashboard.jsx", "control-model.mjs"])
    assert.doesNotMatch(await source(f), /--:--/);
  const home = await source("Workspace.jsx");
  assert.doesNotMatch(home, /ChannelBoard|pilot-channel-card|pilot-followups|pilot-home-goalsheet/);
});

test("Socios y No socios salen del canal del Goal Sheet (partners = Socios, agency = No socios); sin canal no se suma", () => {
  const entries = [
    { date: "2026-12-02", tour_outcome: "qualified", sales_outcome: "sold", sales_volume: 4000, number_of_sales: 1, channel: "partners" },
    { date: "2026-12-03", tour_outcome: "qualified", sales_outcome: "not_sold", channel: "partners" },
    { date: "2026-12-04", tour_outcome: "qualified", sales_outcome: "not_sold", channel: "agency" },
    { date: "2026-12-05", tour_outcome: "qualified", sales_outcome: "not_sold" },
  ];
  const m = controlModel({ entries, goal: 0, today });
  assert.equal(m.text.partners, "2");
  assert.equal(m.text.nonPartners, "1");
  assert.equal(m.unassignedTours, 1);
  assert.equal(m.text.tours, "4");
});

test("el recordatorio de follow up toma el siguiente pendiente; si todos vencieron, el vencido más reciente", async () => {
  const { nextFollowUp } = await import("./control-model.mjs");
  const r = (d, note) => ({ id: d, follow_up_date: d, note });
  assert.equal(nextFollowUp([], today), null);
  assert.equal(nextFollowUp([r("2026-12-20", "b"), r("2026-12-16", "a"), r("2026-12-10", "viejo")], today).note, "a");
  assert.equal(nextFollowUp([r("2026-12-20"), r("2026-12-16")], today).pending, 2);
  const late = nextFollowUp([r("2026-12-01", "x"), r("2026-12-05", "y")], today);
  assert.equal(late.note, "y");
  assert.equal(late.overdue, true);
});

test("el amarillo es acento secundario solo en el tablero Centro de control; el verde sigue siendo principal", async () => {
  const css = await source("control.css");
  assert.match(css, /--cc-y:#f6d27a/);
  assert.match(css, /html\[data-theme="light"\] \.cc\{[^}]*--cc-y:#7a4e00/);
  assert.match(css, /\.cc-big\{[^}]*color:var\(--cc-num\)/);
  const view = await source("ControlDashboard.jsx");
  // El amarillo claro queda para el título «MI GOAL» (Roger, 15-dic-2026).
  assert.match(css, /--cc-yl:#ffe7a3/);
  assert.match(css, /\.cc-hero-top h2\{[^}]*color:var\(--cc-yl\)/);
});

import { goalPace, paceStatus, daysInMonth, PACE_LABELS } from "./control-model.mjs";

test("el ritmo de meta del mes es meta × día / días del mes, con límites de mes", () => {
  assert.equal(daysInMonth("2026-12-15"), 31);
  assert.equal(daysInMonth("2027-02-10"), 28);
  assert.equal(daysInMonth("2028-02-10"), 29);
  assert.equal(goalPace(31000, "month", "2026-12-01"), 1000);
  assert.equal(goalPace(31000, "month", "2026-12-15"), 15000);
  assert.equal(goalPace(31000, "month", "2026-12-31"), 31000);
  assert.equal(goalPace(28000, "month", "2027-02-28"), 28000);
  assert.equal(goalPace(29000, "month", "2028-02-29"), 29000);
  assert.equal(goalPace(0, "month", "2026-12-15"), 0);
});

test("Semana y Hoy reparten la meta mensual por igual entre los días del mes", () => {
  // 15-dic-2026 es martes: 2 días de semana transcurridos.
  assert.equal(goalPace(31000, "today", "2026-12-15"), 1000);
  assert.equal(goalPace(31000, "week", "2026-12-15"), 2000);
  // 14-dic-2026 es lunes: 1 día.
  assert.equal(goalPace(31000, "week", "2026-12-14"), 1000);
  // 20-dic-2026 es domingo: 7 días.
  assert.equal(goalPace(31000, "week", "2026-12-20"), 7000);
});

test("umbrales del semáforo: rojo <80%, amarillo 80–99%, verde ≥100%; sin datos rojo; sin meta verde neutro", () => {
  assert.equal(paceStatus({ hasData: false, goalDefined: true, actual: 0, pace: 100 }).state, "empty");
  assert.equal(paceStatus({ hasData: true, goalDefined: false, actual: 500, pace: 0 }).state, "neutral");
  assert.equal(paceStatus({ hasData: true, goalDefined: true, actual: 79.9, pace: 100 }).state, "red");
  assert.equal(paceStatus({ hasData: true, goalDefined: true, actual: 80, pace: 100 }).state, "yellow");
  assert.equal(paceStatus({ hasData: true, goalDefined: true, actual: 99.9, pace: 100 }).state, "yellow");
  assert.equal(paceStatus({ hasData: true, goalDefined: true, actual: 100, pace: 100 }).state, "green");
  assert.equal(paceStatus({ hasData: true, goalDefined: true, actual: 150, pace: 100 }).state, "green");
  assert.deepEqual({ ...PACE_LABELS }, { empty: "EN ESPERA DE DATOS", red: "BAJO META", yellow: "CERCA DE LA META", green: "EN META", neutral: "SIN META DEFINIDA" });
});

test("el modelo del tablero calcula el semáforo con los registros del Goal Sheet", () => {
  const today = "2026-12-15"; // ritmo del mes: 60000 × 15/31 ≈ 29032
  const sale = (date, vol) => ({ date, tour_outcome: "qualified", sales_outcome: "sold", sales_volume: vol, number_of_sales: 1 });
  assert.equal(controlModel({ visitor: true, today }).paceState, "empty");
  assert.equal(controlModel({ entries: [], goal: 60000, today }).paceLabel, "EN ESPERA DE DATOS");
  assert.equal(controlModel({ entries: [sale("2026-12-03", 10000)], goal: 60000, today }).paceState, "red");
  assert.equal(controlModel({ entries: [sale("2026-12-03", 26000)], goal: 60000, today }).paceState, "yellow");
  assert.equal(controlModel({ entries: [sale("2026-12-03", 30000)], goal: 60000, today }).paceLabel, "EN META");
  assert.equal(controlModel({ entries: [sale("2026-12-03", 30000)], goal: 0, today }).paceState, "neutral");
  // Registros solo de meses anteriores cuentan como sin datos del mes.
  assert.equal(controlModel({ entries: [sale("2026-11-03", 90000)], goal: 60000, today }).paceState, "empty");
});

test("los gadgets se quitaron por completo: sin panel, modelo, estilos, pruebas ni clave de orden", async () => {
  const { access } = await import("node:fs/promises");
  for (const f of ["GadgetPanel.jsx", "gadgets-model.mjs", "gadgets.css", "gadgets.test.mjs"])
    await assert.rejects(access(new URL("./" + f, import.meta.url)));
  for (const f of ["ControlDashboard.jsx", "Workspace.jsx", "GuestWorkspace.jsx", "control.css"])
    assert.doesNotMatch(await source(f), /gadget|Acomodar/i);
});

test("Home v3: debajo de «Mis métricas» van Smart Diary (tarjeta), recordatorio de follow up y Recomendaciones del AI Coach", async () => {
  const view = await source("ControlDashboard.jsx");
  const iMetrics = view.indexOf('aria-label="Mis métricas"');
  const iDiary = view.indexOf('aria-label="Smart Diary"');
  const iFollow = view.indexOf('aria-label="Recordatorio de follow up"');
  const iCoach = view.indexOf("{coachCard}");
  assert.ok(iMetrics > 0 && iMetrics < iDiary && iDiary < iFollow && iFollow < iCoach);
  assert.match(view, /<h3>Smart Diary<\/h3>/);
  assert.match(view, /Abrir Smart Diary/);
  const home = await source("Workspace.jsx");
  assert.match(home, /Recomendaciones del AI Coach/);
  assert.match(home, /smart_agent_insight/);
  assert.match(home, /Continuar entrenamiento/);
  const guest = await source("GuestWorkspace.jsx");
  assert.match(guest, /Recomendaciones del AI Coach/);
  assert.match(guest, /Hablar con el AI Coach/);
  assert.doesNotMatch(guest, /smart_agent_insight/);
  assert.match(guest, /import \{[^}]*ArrowRight[^}]*\} from "lucide-react"/);
});
