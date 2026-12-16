import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  SIM_EXAMPLE_GOAL, SIM_MAX_PERCENT, angleFromPoint, percentFromAngle, angleFromPercent, handlePoint,
  resolveCrossing, clampSim, simulate, simulationGoal, readDialTried, rememberDialTried, DIAL_TRIED_KEY,
} from "./ring-sim-model.mjs";

const source = (name) => readFile(new URL("./" + name, import.meta.url), "utf8");
const today = "2026-12-15"; // ritmo de $60,000 ≈ $29,032

test("ángulo del puntero: horario desde arriba", () => {
  assert.equal(Math.round(angleFromPoint(0, 0, 0, -10)), 0);
  assert.equal(Math.round(angleFromPoint(0, 0, 10, 0)), 90);
  assert.equal(Math.round(angleFromPoint(0, 0, 0, 10)), 180);
  assert.equal(Math.round(angleFromPoint(0, 0, -10, 0)), 270);
});

test("ángulo → porcentaje: una vuelta = 120%, con límites 0–120", () => {
  assert.equal(SIM_MAX_PERCENT, 120);
  assert.equal(percentFromAngle(0), 0);
  assert.equal(percentFromAngle(90), 30);
  assert.equal(percentFromAngle(150), 50);
  assert.equal(percentFromAngle(270), 90);
  assert.equal(percentFromAngle(330), 110);
  assert.equal(percentFromAngle(360), 0);
  assert.equal(percentFromAngle(-30), 110);
  assert.equal(clampSim(-5), 0);
  assert.equal(clampSim(150), 120);
  assert.equal(angleFromPercent(60), 180);
  const top = handlePoint(0);
  assert.ok(Math.abs(top.x - 52) < 1e-9 && Math.abs(top.y - 8) < 1e-9);
});

test("al cruzar el origen el aro se queda en el extremo más cercano", () => {
  assert.equal(resolveCrossing(5, 115), 0);
  assert.equal(resolveCrossing(115, 5), 120);
  assert.equal(resolveCrossing(40, 45), 45);
});

test("valores simulados por porcentaje del ritmo y color del semáforo", () => {
  assert.equal(SIM_EXAMPLE_GOAL, 60000);
  assert.equal(simulationGoal(0), 60000);
  assert.equal(simulationGoal(45000), 45000);
  const pace = (60000 * 15) / 31;
  const s50 = simulate(50, { today });
  assert.equal(s50.actual, Math.round(pace * 0.5));
  assert.equal(s50.state, "red");
  assert.equal(s50.label, "BAJO META");
  const s90 = simulate(90, { today });
  assert.equal(s90.actual, Math.round(pace * 0.9));
  assert.equal(s90.state, "yellow");
  assert.equal(s90.label, "CERCA DE LA META");
  const s110 = simulate(110, { today });
  assert.equal(s110.actual, Math.round(pace * 1.1));
  assert.equal(s110.state, "green");
  assert.equal(s110.label, "EN META");
  assert.equal(simulate(80, { today }).state, "yellow");
  assert.equal(simulate(100, { today }).state, "green");
  assert.equal(simulate(200, { today }).percent, 120);
  assert.match(s50.text.actual, /^\$/);
  assert.equal(simulate(50, { goal: 31000, today }).actual, 7500);
});

test("solo se recuerda en localStorage que el usuario ya probó el aro", () => {
  const data = new Map();
  const store = { getItem: (k) => (data.has(k) ? data.get(k) : null), setItem: (k, v) => data.set(k, String(v)) };
  assert.equal(readDialTried(store), false);
  rememberDialTried(store);
  assert.equal(readDialTried(store), true);
  assert.deepEqual([...data.keys()], [DIAL_TRIED_KEY]);
});

test("el aro solo es interactivo sin datos reales y la simulación no llama a la API", async () => {
  const view = await source("ControlDashboard.jsx");
  assert.match(view, /const noData = !model\.hasMonthData;/);
  assert.match(view, /role: "slider"/);
  assert.match(view, /Mueve el aro para ver cómo funciona/);
  assert.match(view, /SIMULACIÓN/);
  assert.match(view, /Volver a ceros/);
  assert.doesNotMatch(view, /fetch\(|api\(/);
  const css = await source("control.css");
  assert.match(css, /\.cc-dial-live\{touch-action:none/);
});
