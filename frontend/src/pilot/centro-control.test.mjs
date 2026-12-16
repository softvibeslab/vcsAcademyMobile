import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { DASH_PLACEHOLDER, metricText, controlModel, monthHeatmap } from "./control-model.mjs";

const source = (name) => readFile(new URL("./" + name, import.meta.url), "utf8");
const today = "2026-12-15";

test("sin datos todas las métricas del Home muestran el marcador --:-- y ningún cero", () => {
  assert.equal(DASH_PLACEHOLDER, "--:--");
  for (const model of [controlModel({ visitor: true, today }), controlModel({ entries: [], goal: 0, today })]) {
    assert.deepEqual(model.text, {
      actual: "$--:--",
      goal: "$--:--",
      progress: "--:--%",
      tours: "--:--",
      sales: "--:--",
      closing: "--:--%",
      vpg: "$--:--",
      records: "--:--",
    });
    for (const v of Object.values(model.text)) assert.doesNotMatch(v, /0/);
  }
  assert.equal(metricText(5, { hasData: false }), "--:--");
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
  assert.equal(z.text.goal, "$--:--");
  assert.equal(z.text.progress, "--:--%");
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
  assert.match(guest, /<ControlDashboard model=\{controlModel\(\{ visitor: true \}\)} \/>/);
  assert.match(guest, /<VisitorBanner onSignIn=\{\(\) => onSignIn\("home"\)\} \/>/);
  assert.match(guest, /Empieza a explorar/);
  assert.doesNotMatch(guest, /pilot-goal-summary|pilot-home-metrics/);
  const home = await source("Workspace.jsx");
  assert.match(home, /<ControlDashboard model=\{model\}/);
  assert.doesNotMatch(home, /pilot-goal-summary|pilot-home-metrics/);
  const view = await source("ControlDashboard.jsx");
  assert.match(view, /MI GOAL/);
  assert.match(view, /Embudo de ventas/);
  assert.match(view, /Actividad del mes/);
});
