import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = (name) => readFile(new URL("./" + name, import.meta.url), "utf8");

test("sin Smart Notebook: fuera de navegación, Bóveda, Smart Diary y textos visibles; #notebook redirige a #diary", async () => {
  const [app, learning, tourVisits, guest, guestGs, access] = await Promise.all([
    source("App.jsx"),
    source("Learning.jsx"),
    source("TourVisits.jsx"),
    source("GuestWorkspace.jsx"),
    source("GuestGoalsheet.jsx"),
    source("Access.jsx"),
  ]);

  // #notebook y #notebook/... redirigen limpio a #diary (igual que #goalsheet).
  assert.ok(app.includes('route === "notebook" || route.startsWith("notebook/")'));
  assert.match(app, /route\.startsWith\("notebook\/"\)\) \{ history\.replaceState\(null, "", location\.pathname \+ location\.search \+ "#diary"\); setRoute\("diary"\); return; \}/);

  // Ya no hay pantalla Notebook ni componente <Notebook>.
  assert.doesNotMatch(app, /case "notebook"/);
  assert.doesNotMatch(app, /<Notebook\b/);
  assert.doesNotMatch(app, /function:notebook/);
  assert.doesNotMatch(app, /renderLegacyNotes/);
  assert.doesNotMatch(learning, /export function Notebook/);
  assert.doesNotMatch(learning, /href="#notebook"/);
  assert.doesNotMatch(learning, /Smart Notebook/);
  assert.doesNotMatch(learning, /Abrir Notebook/);

  // Smart Diary sin pestaña de notas heredadas («Notas anteriores»).
  assert.doesNotMatch(tourVisits, /Notas anteriores/);
  assert.doesNotMatch(tourVisits, /renderLegacyNotes/);
  assert.doesNotMatch(tourVisits, /tour-diary-tabs/);
  assert.match(tourVisits, /Historial|tour-diary-list/);

  // Navegación inferior/lateral: sin Notebook.
  const navBlocks = [...app.matchAll(/const nav = \[([\s\S]*?)\];/g), ...guest.matchAll(/const nav = \[([\s\S]*?)\];/g)].map((m) => m[1]);
  assert.ok(navBlocks.length >= 2);
  for (const nav of navBlocks) assert.doesNotMatch(nav, /notebook/i);

  // Visitante y Goal Sheet invitado: sin título «Smart Notebook».
  assert.doesNotMatch(guest, /notebook/i);
  assert.doesNotMatch(guestGs, /Smart Notebook/);

  // Texto de licencia sin «notas».
  assert.doesNotMatch(access, /Agenda, notas/);
});
