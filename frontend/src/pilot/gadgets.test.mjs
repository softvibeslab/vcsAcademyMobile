import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { GADGETS, tierOf, visibleGadgets, gadgetAccess, lockLabel, readOrder, saveOrder, resetOrder, moveItem, normalizeOrder, orderKey } from "./gadgets-model.mjs";

const source = (name) => readFile(new URL("./" + name, import.meta.url), "utf8");
const mem = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
const OPENS = { visitante: ["publico"], gratis: ["publico", "gratis"], premium: ["publico", "gratis", "premium"], staff: ["publico", "gratis", "premium"] };
const catalog = (tier) => ({ tier, items: [
  { id: "function:coach", level: "publico" }, { id: "function:calculators", level: "publico" },
  { id: "function:goalsheet", level: "gratis" }, { id: "function:notebook", level: "gratis" },
].map((i) => ({ ...i, allowed: OPENS[tier].includes(i.level) })) });
const g = (id) => GADGETS.find((x) => x.id === id);

test("el nivel de acceso sale de la cuenta igual que en el servidor", () => {
  assert.equal(tierOf(null, { visitor: true }), "visitante");
  assert.equal(tierOf({ tier: "premium" }), "premium");
  assert.equal(tierOf({ roles: ["rep"], plan: "gratis" }), "gratis");
  assert.equal(tierOf({ roles: ["rep"], plan: "premium" }), "premium");
  assert.equal(tierOf({ roles: ["admin"] }), "staff");
});

test("visitante ve todos los gadgets de usuario con candados; básicos desde gratis; Roleplay Premium; staff todo", () => {
  const ids = visibleGadgets(null, { visitor: true }).map((x) => x.id);
  assert.ok(ids.includes("goalsheet") && ids.includes("roleplay") && ids.includes("vault"));
  assert.ok(!ids.includes("team") && !ids.includes("admin") && !ids.includes("cms"));
  const lockedFor = (tier) => GADGETS.filter((x) => !x.staffOnly && gadgetAccess(x, tier, catalog(tier)).locked).map((x) => x.id);
  assert.deepEqual(lockedFor("visitante").sort(), ["agenda", "audio", "diary", "feedback", "goalsheet", "notebook", "pitchbook", "roleplay", "scripts"].sort());
  assert.deepEqual(lockedFor("gratis"), ["roleplay"]);
  assert.deepEqual(lockedFor("premium"), []);
  assert.deepEqual(lockedFor("staff"), []);
  assert.equal(lockLabel("premium", "visitante"), "Premium");
  assert.equal(lockLabel("gratis", "visitante"), "Crea tu cuenta gratis");
  assert.equal(gadgetAccess(g("coach"), "visitante", catalog("visitante")).locked, false);
});

test("los gadgets de staff solo aparecen con su permiso", () => {
  assert.deepEqual(visibleGadgets({ roles: ["admin"] }, { canManage: true, cmsEdit: true }).filter((x) => x.staffOnly).map((x) => x.id), ["team", "admin", "cms"]);
  assert.deepEqual(visibleGadgets({ roles: ["rep"] }).filter((x) => x.staffOnly), []);
});

test("el orden se guarda por usuario (o visitante), se completa con gadgets nuevos y se restablece", () => {
  const s = mem();
  const ids = ["a", "b", "c"];
  assert.deepEqual(readOrder(s, null, ids), ids);
  saveOrder(s, null, ["c", "a", "b"]);
  assert.deepEqual(readOrder(s, null, ids), ["c", "a", "b"]);
  assert.deepEqual(readOrder(s, "u1", ids), ids);
  assert.equal(orderKey(null), "sa.pilot.gadgets.order.visitor");
  assert.deepEqual(normalizeOrder(["c", "zz", "c"], ["a", "b", "c", "d"]), ["c", "a", "b", "d"]);
  assert.deepEqual(resetOrder(s, null, ids), ids);
  assert.deepEqual(moveItem(ids, 0, 2), ["b", "c", "a"]);
  assert.deepEqual(moveItem(ids, 2, 1), ["a", "c", "b"]);
  assert.deepEqual(moveItem(ids, 0, -1), ids);
});

test("el Home ya no tiene el embudo y muestra el panel de gadgets con Acomodar, flechas y Restablecer orden", async () => {
  const view = await source("ControlDashboard.jsx");
  assert.doesNotMatch(view, /cc-funnel|El embudo se llena/);
  const panel = await source("GadgetPanel.jsx");
  for (const re of [/Acomodar/, /Restablecer orden/, /ArrowUp/, /ArrowDown/, /LONG_PRESS_MS/]) assert.match(panel, re);
  assert.match(await source("GuestWorkspace.jsx"), /<GadgetPanel [^>]*visitor/);
  assert.match(await source("Workspace.jsx"), /<GadgetPanel /);
  const css = await source("gadgets.css");
  assert.match(css, /--gd-y:#f6d27a/); assert.match(css, /--gd-r:#ff4d5e/);
  assert.match(css, /--gd-y:#7a4e00/); assert.match(css, /--gd-r:#c81e3a/);
});
