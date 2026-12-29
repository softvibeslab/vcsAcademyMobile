import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { AVISO_PRIVACIDAD_URL, COUNTRY_CODES, DEFAULT_COUNTRY_CODE, validateWhatsapp, leadPayload, needsLeadContact, saveLeadLocal, readLeadLocal } from "./lead-model.mjs";
import { COACH_FREE_CREDITS, coachCreditsState as coachCreditsStateRaw, consumeCredit as consumeCreditRaw, readUsed, isUnlimitedCoach as isUnlimitedCoachRaw } from "./coach-credits-model.mjs";
import { LICENSE_LOCKS, isLocked as isLockedRaw } from "./license-model.mjs";

// El plan gratis se prueba con la bandera PRENDIDA (LICENSE_GATES_ENABLED = true); con la bandera apagada ver licencia-desactivada.test.mjs.
const isLocked = (user, feature, locks = LICENSE_LOCKS) => isLockedRaw(user, feature, locks, true);
const coachCreditsState = (user, used, total = COACH_FREE_CREDITS) => coachCreditsStateRaw(user, used, total, true);
const isUnlimitedCoach = (user) => isUnlimitedCoachRaw(user, true);
const consumeCredit = (storage, id, user) => consumeCreditRaw(storage, id, user, true);

const source = (name) => readFile(new URL("./" + name, import.meta.url), "utf8");
function memory() {
  const data = new Map();
  return { getItem: (k) => (data.has(k) ? data.get(k) : null), setItem: (k, v) => data.set(k, String(v)), removeItem: (k) => data.delete(k) };
}

test("plan gratis: metas, meta del mes y Goal Sheet sin licencia; Agenda, Smart Diary, Notebook y Roleplay siguen con licencia", () => {
  const free = { tier: "gratis" };
  for (const f of ["goalsheet", "goal", "coach"]) assert.equal(isLocked(free, f), false, f);
  for (const f of ["agenda", "diary", "notebook", "roleplay"]) assert.equal(isLocked(free, f), true, f);
  assert.equal(LICENSE_LOCKS.goalsheet, false);
});

test("WhatsApp: lada por defecto +52 y México con 10 dígitos", () => {
  assert.equal(DEFAULT_COUNTRY_CODE, "+52");
  assert.equal(COUNTRY_CODES[0].code, "+52");
  const ok = validateWhatsapp("+52", "998 123 4567");
  assert.equal(ok.ok, true);
  assert.equal(ok.e164, "+529981234567");
  assert.equal(validateWhatsapp("+52", "998123456").ok, false);
  assert.equal(validateWhatsapp("+52", "").ok, false);
  assert.equal(validateWhatsapp("+52", "+52 998 123 4567").e164, "+529981234567");
  assert.equal(validateWhatsapp("+52", "1 998 123 4567").e164, "+529981234567");
  assert.equal(validateWhatsapp("+1", "(305) 555-0100").e164, "+13055550100");
  assert.equal(validateWhatsapp("+57", "3001234").ok, false);
  assert.equal(validateWhatsapp("+999", "1234567890").ok, false);
});

test("payload del lead lleva WhatsApp E.164, lada, consentimiento y aviso", () => {
  const p = leadPayload({ whatsapp: validateWhatsapp("+52", "9981234567"), consent: true, source: "registro" });
  assert.deepEqual(p, { whatsapp: "+529981234567", whatsapp_country_code: "+52", accept_privacy: true, privacy_notice_url: AVISO_PRIVACIDAD_URL, lead_source: "registro" });
});

test("sin WhatsApp se pide el contacto antes de usar las herramientas gratis", () => {
  const store = memory();
  assert.equal(needsLeadContact({ id: "u1" }, null), true);
  assert.equal(needsLeadContact({ id: "u1", whatsapp: "+529981234567" }, null), false);
  saveLeadLocal(store, "u1", { whatsapp: "+529981234567", accept_privacy: true });
  assert.equal(needsLeadContact({ id: "u1" }, readLeadLocal(store, "u1")), false);
  assert.equal(needsLeadContact({ id: "u2" }, readLeadLocal(store, "u2")), true);
  assert.equal(needsLeadContact(null, null), false);
});

test("el registro pide nombre, correo, WhatsApp y la casilla obligatoria del aviso", async () => {
  const access = await source("Access.jsx");
  assert.match(access, /<WhatsappField/);
  assert.match(access, /type="checkbox" required/);
  assert.match(access, /AVISO_PRIVACIDAD_URL/);
  assert.match(access, /whatsapp: lead\.whatsapp/);
  const app = await source("App.jsx");
  assert.match(app, /<LeadContact/);
  assert.match(app, /needsLeadContact\(user/);
  assert.match(app, /<PremiumInvite/);
});

test("Coach: 20 mensajes gratis, contador visible y venta al agotarse; licencia y staff ilimitados", async () => {
  assert.equal(COACH_FREE_CREDITS, 20);
  const free = { id: "u1", tier: "gratis" };
  assert.equal(coachCreditsState(free, 0).label, "Te quedan 20 mensajes gratis");
  assert.equal(coachCreditsState(free, 19).label, "Te queda 1 mensaje gratis");
  assert.equal(coachCreditsState(free, 20).exhausted, true);
  assert.equal(coachCreditsState(free, 25).remaining, 0);
  assert.equal(isUnlimitedCoach({ tier: "premium" }), true);
  assert.equal(coachCreditsState({ tier: "premium" }, 50).exhausted, false);
  assert.equal(coachCreditsState({ roles: ["admin"] }, 50).unlimited, true);
  const store = memory();
  for (let i = 0; i < 20; i++) consumeCredit(store, "u1", free);
  assert.equal(readUsed(store, "u1"), 20);
  consumeCredit(store, "u2", { id: "u2", tier: "premium" });
  assert.equal(readUsed(store, "u2"), 0);
  assert.equal(readUsed(store, "otro"), 0);
  const coach = await source("Coach.jsx");
  assert.match(coach, /data-testid="coach-credits"/);
  assert.match(coach, /data-testid="coach-upsell"/);
  assert.match(coach, /COACH_UPSELL_COPY\.buy/);
  assert.match(coach, /chatExhausted && !retryTurn/);
});
