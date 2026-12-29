import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  controlModel,
  readMonthlyGoal,
  saveMonthlyGoal,
  savePendingGoal,
  readPendingGoal,
  claimPendingGoal,
} from "./control-model.mjs";

const source = (name) => readFile(new URL("./" + name, import.meta.url), "utf8");

function memoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

test("meta mensual: onboarding guarda meta pendiente, se reclama al crear sesión y se edita desde Smart Diary", () => {
  const store = memoryStorage();
  const today = "2026-12-25";
  assert.equal(readMonthlyGoal("u1", store, today), 0);

  savePendingGoal(50000, store, today);
  assert.equal(readPendingGoal(store, today), 50000);
  // Incluso antes de reclamar, readMonthlyGoal usa la meta pendiente del mes actual.
  assert.equal(readMonthlyGoal("u1", store, today), 50000);

  assert.equal(claimPendingGoal("u1", store, today), 50000);
  assert.equal(readPendingGoal(store, today), 0);
  assert.equal(readMonthlyGoal("u1", store, today), 50000);

  // Editar meta desde Smart Diary actualiza de inmediato.
  saveMonthlyGoal("u1", 80000, store, today);
  assert.equal(readMonthlyGoal("u1", store, today), 80000);
  assert.throws(() => saveMonthlyGoal("u1", 0, store, today));
});

test("Home calcula métricas y avance contra meta directo desde registros de Smart Diary (Venta y No venta)", () => {
  const today = "2026-12-25";
  const entries = [
    {
      id: "v1",
      source: "tour_visit",
      date: today,
      tour_outcome: "qualified",
      sales_outcome: "sold",
      number_of_sales: 1,
      sales_volume: 25000,
      channel: "partners",
    },
    {
      id: "v2",
      source: "tour_visit",
      date: today,
      tour_outcome: "close_today",
      sales_outcome: "no_sale",
      number_of_sales: 0,
      sales_volume: 0,
      channel: null,
    },
  ];

  const m50 = controlModel({ entries, goal: 50000, period: "month", today });
  assert.equal(m50.salesCount, 1);
  assert.equal(m50.monthVolume, 25000);
  assert.equal(m50.qualifiedTours, 2);
  assert.equal(m50.partnerTours, 1);
  assert.equal(m50.closingPercent, 50);
  assert.equal(m50.vpg, 12500);
  assert.equal(m50.percent, 50);
  assert.equal(m50.text.progress, "50%");

  // Al editar la meta a $100,000 USD el avance se recalcula al instante a 25%.
  const m100 = controlModel({ entries, goal: 100000, period: "month", today });
  assert.equal(m100.percent, 25);
  assert.equal(m100.text.progress, "25%");
});

test("unificación: Goal Sheet sale de navegación/Bóveda (#goalsheet redirige a #diary), onboarding pide meta y Smart Diary incluye Editar meta", async () => {
  const [app, learning, onboarding, tourVisits, controlDash, workspace] = await Promise.all([
    source("App.jsx"),
    source("Learning.jsx"),
    source("Onboarding.jsx"),
    source("TourVisits.jsx"),
    source("ControlDashboard.jsx"),
    source("Workspace.jsx"),
  ]);

  // #goalsheet redirige a #diary y no renderiza <GoalSheet>.
  assert.ok(app.includes('route === "goalsheet" || route.startsWith("goalsheet/")'));
  assert.doesNotMatch(app, /<GoalSheet/);
  assert.ok(app.includes("claimPendingGoal(me.user.id)"));

  // Bóveda ya no tiene tarjeta de Smart Goal Sheet; muestra Smart Diary.
  assert.doesNotMatch(learning, /Smart Goal Sheet/);
  assert.match(learning, /'Abrir Smart Diary','diary'/);

  // Onboarding incluye paso 'goal' para meta mensual.
  assert.match(onboarding, /view==='goal'/);
  assert.match(onboarding, /Define tu meta del mes/);
  assert.match(onboarding, /Guardar meta y continuar/);
  assert.match(onboarding, /Omitir por ahora/);

  // Smart Diary incluye botón «Editar meta» y diálogo MonthlyGoalDialog.
  assert.match(tourVisits, /export function MonthlyGoalDialog/);
  assert.match(tourVisits, /Editar meta/);

  // Home y ControlDashboard señalan Smart Diary como fuente.
  assert.match(controlDash, /Se llenan con tu Smart Diary/);
  assert.match(workspace, /resultados del Smart Diary/);
  assert.doesNotMatch(controlDash, /href="#goalsheet"/);
});

test("meta mensual: sin montos sugeridos ni cifra prellenada; la persona elige su número (Roger, 25-dic-2026)", async () => {
  const [onboarding, tourVisits, control] = await Promise.all([
    source("Onboarding.jsx"),
    source("TourVisits.jsx"),
    source("control-model.mjs"),
  ]);
  for (const src of [onboarding, tourVisits, control]) {
    assert.doesNotMatch(src, /GOAL_PRESETS|DEFAULT_MONTHLY_GOAL|goal-presets|goal-chip|Metas sugeridas/);
  }
  // Onboarding: campo vacío por defecto (solo reaparece si la persona ya escribió su meta) y placeholder neutro.
  assert.ok(onboarding.includes('readPendingGoal() > 0 ? String(readPendingGoal()) : ""'));
  assert.ok(onboarding.includes('placeholder="Escribe tu meta en USD"'));
  assert.doesNotMatch(onboarding, /placeholder="\d/);
  // «Omitir por ahora» no guarda ningún número.
  assert.ok(onboarding.includes("const skipGoal = () => { setGoalError(''); savePendingGoal(0); finishOnboarding(); };"));
  // Diálogo «Editar meta» en Smart Diary: sin chips; vacío si aún no hay meta.
  assert.ok(tourVisits.includes('currentGoal > 0 ? String(currentGoal) : ""'));
  assert.ok(tourVisits.includes('placeholder="Escribe tu meta en USD"'));

  const store = memoryStorage();
  const today = "2026-12-25";
  savePendingGoal(0, store, today); // omitir
  assert.equal(readPendingGoal(store, today), 0);
  assert.equal(claimPendingGoal("u9", store, today), 0);
  assert.equal(readMonthlyGoal("u9", store, today), 0);
});
