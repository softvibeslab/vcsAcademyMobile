import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { SHOW_REGISTER_SCREEN, SKIP_AUTH_AFTER_PROFILE } from "./signup-role-model.mjs";
import { ACCOUNT_REQUIRED } from "./license-model.mjs";
import { HOME_GUIDE_CARD_ENABLED } from "./guide-model.mjs";
import { VISITOR_CTA, VISITOR_LANDING, readVisitor, rememberVisitor, initialVisitor } from "./visitor-model.mjs";

const source = (name) => readFile(new URL("./" + name, import.meta.url), "utf8");
function memory() {
  const data = new Map();
  return { getItem: (k) => (data.has(k) ? data.get(k) : null), setItem: (k, v) => data.set(k, String(v)), removeItem: (k) => data.delete(k) };
}

test("después del perfil se va al registro (lead magnet con correo y WhatsApp, 16-dic-2026)", async () => {
  // Con ACCOUNT_REQUIRED prendido: después del perfil va al registro. Apagado (21-dic-2026): entra directo a la app.
  assert.equal(SKIP_AUTH_AFTER_PROFILE, !ACCOUNT_REQUIRED);
  assert.equal(SHOW_REGISTER_SCREEN, ACCOUNT_REQUIRED);
  const onboarding = await source("Onboarding.jsx");
  assert.match(onboarding, /SKIP_AUTH_AFTER_PROFILE&&onVisitor\?onVisitor\(\)/);
  assert.equal(VISITOR_LANDING, "home");
});

test("el CTA del visitante es «Iniciar sesión» y lleva a #access/login", async () => {
  assert.deepEqual({ ...VISITOR_CTA }, { label: "Iniciar sesión", view: "login", hash: "#access/login" });
  const guest = await source("GuestWorkspace.jsx");
  assert.doesNotMatch(guest, /Crear cuenta gratis<\/Button>\s*\n\s*<\/Card>/);
  assert.doesNotMatch(guest, /Crear cuenta gratis|Crea tu cuenta gratis/);
  assert.match(guest, /\/api\/smart-agent\/public-chat/);
});

test("el modo visitante se recuerda en la pestaña y nunca aplica con sesión", () => {
  const store = memory();
  assert.equal(readVisitor(store), false);
  assert.equal(rememberVisitor(store, true), true);
  assert.equal(readVisitor(store), true);
  assert.equal(initialVisitor({ token: "", hash: "#home", stored: true }), true);
  assert.equal(initialVisitor({ token: "abc", hash: "#home", stored: true }), false);
  assert.equal(initialVisitor({ token: "", hash: "#access/login", stored: true }), false);
  assert.equal(initialVisitor({ token: "", hash: "#home", stored: false }), false);
  assert.equal(initialVisitor({ token: "", hash: "#courses", stored: false, coursesGuest: true }), true);
  assert.equal(initialVisitor({ token: "abc", hash: "#courses", stored: false, coursesGuest: true }), false);
  rememberVisitor(store, false);
  assert.equal(readVisitor(store), false);
  assert.equal(readVisitor(null), false);
});

test("la portada «Inicia sesión» sigue llevando al login", async () => {
  const model = await import("./public-home-model.mjs");
  assert.deepEqual(model.coverAuthEntry("login", memory()), { view: "login", destination: "home" });
});

test("el aviso de modo vista es solo un botón: «Regístrate» para el visitante y «Activar licencia» con cuenta sin licencia", async () => {
  const { VISITOR_TOP_CTA } = await import("./visitor-model.mjs");
  assert.deepEqual({ ...VISITOR_TOP_CTA }, { label: "Regístrate", view: "login", hash: "#access/login" });
  const guest = await source("GuestWorkspace.jsx");
  assert.match(guest, /VISITOR_TOP_CTA\.label/);
  assert.doesNotMatch(guest, /Modo vista · visitante<|guest-banner/);
  const license = await source("License.jsx");
  assert.doesNotMatch(license, /<Lock|t\.title|t\.body|t\.short/);
  assert.match(license, /\{t\.cta\}/);
});

test("el componente de la tarjeta «Comienza aquí» se conserva, pero el Home ya no la muestra (21-dic-2026)", async () => {
  const guide = await source("Guide.jsx");
  assert.match(guide, /: "Comienza aquí"\}/);
  assert.doesNotMatch(guide, /: "Tus primeros pasos"\}/);
  assert.equal(HOME_GUIDE_CARD_ENABLED, false);
  const app = await source("App.jsx");
  // La tarjeta solo se pinta con la bandera prendida; Perfil sigue abriendo la guía completa.
  assert.match(app, /\{HOME_GUIDE_CARD_ENABLED && <GuideCard /);
  assert.doesNotMatch(app, /\n\s*<GuideCard /);
  assert.match(app, /<GuideProfileCard /);
  assert.match(app, /<GuideSheet /);
});

test("Perfil no ofrece «Mostrar en Home» mientras la tarjeta esté quitada", async () => {
  const guide = await source("Guide.jsx");
  assert.match(guide, /HOME_GUIDE_CARD_ENABLED && guide\.hidden && <button/);
  assert.match(guide, /Ver la guía/);
});
