import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { guideSteps } from "./guide-model.mjs";

const source = (name) => readFile(new URL("./" + name, import.meta.url), "utf8");

test("paso 1: la Guía de inicio y Smart Calculadoras ya no mencionan «Goal Sheet»", async () => {
  const [guide, model, calc] = await Promise.all([source("Guide.jsx"), source("guide-model.mjs"), source("Calculators.jsx")]);
  for (const [name, text] of [["Guide.jsx", guide], ["guide-model.mjs", model], ["Calculators.jsx", calc]])
    assert.doesNotMatch(text, /goal sheet/i, name + " todavía menciona Goal Sheet");
  assert.match(guide, /Registra tours y ventas en Smart Diary: la app calcula tu cierre, tu VPG y el avance de tu meta\./);
  assert.match(guide, /AI Coach disponible cuando quieras: practica objeciones y escenarios antes de tu siguiente tour\./);
  assert.doesNotMatch(guide, /después de cada Goal Sheet|recomendaci[oó]n autom/i);
  assert.match(calc, /Nada de esto se guarda en Smart Diary\./);
  assert.match(calc, /Cálculos exploratorios\. No se guardan en Smart Diary\./);
  const step = guideSteps({ roles: ["sales_rep"] }).find((s) => s.id === "goalsheet");
  assert.equal(step.title, "Registra tus tours en Smart Diary");
  assert.equal(step.to, "#diary");
  assert.equal(step.cta, "Registrar");
});

test("paso 1: la tarjeta «Recomendaciones del AI Coach» del Home está oculta con bandera reversible", async () => {
  const [home, guest, app] = await Promise.all([source("Workspace.jsx"), source("GuestWorkspace.jsx"), source("App.jsx")]);
  assert.match(home, /export const HOME_COACH_CARD_ENABLED = false;/);
  assert.match(home, /coachCard=\{HOME_COACH_CARD_ENABLED \? <Card className="pilot-home-coach">/);
  assert.match(guest, /coachCard=\{HOME_COACH_CARD_ENABLED \? <Card/);
  // La pestaña «AI Coach» y la pantalla #coach siguen.
  assert.match(app, /\["coach", "AI Coach", Bot\]/);
  assert.match(app, /case "coach":/);
});
