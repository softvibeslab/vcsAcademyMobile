import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { ACCOUNT_REQUIRED, LICENSE_GATES_ENABLED } from "./license-model.mjs";
import { SHOW_REGISTER_SCREEN, SKIP_AUTH_AFTER_PROFILE, resolveAccessView } from "./signup-role-model.mjs";
import { needsLeadContact } from "./lead-model.mjs";
import { initialGuestGoalsheet } from "./guest-goalsheet-model.mjs";
import {
  OPEN_ACCOUNT_KEY, OPEN_ACCOUNT_DOMAIN, newOpenCredentials, readOpenCredentials, isOpenAccount, shouldAutoOpenSession, openGuestSession,
} from "./open-session-model.mjs";

// Entrada abierta temporal (21-dic-2026). Para volver a pedir cuenta: ACCOUNT_REQUIRED = true y LICENSE_GATES_ENABLED = true en license-model.mjs.
const source = (name) => readFile(new URL("./" + name, import.meta.url), "utf8");
function memory() {
  const data = new Map();
  return { getItem: (k) => (data.has(k) ? data.get(k) : null), setItem: (k, v) => data.set(k, String(v)), removeItem: (k) => data.delete(k), data };
}
const fixedRandom = (seed = 1) => (arr) => { for (let i = 0; i < arr.length; i++) arr[i] = (seed * 31 + i * 7) % 256; return arr; };

test("las dos banderas están apagadas y viven juntas en license-model.mjs", async () => {
  assert.equal(ACCOUNT_REQUIRED, false);
  assert.equal(LICENSE_GATES_ENABLED, false);
  const model = await source("license-model.mjs");
  assert.match(model, /export const LICENSE_GATES_ENABLED = false;/);
  assert.match(model, /export const ACCOUNT_REQUIRED = false;/);
});

test("con ACCOUNT_REQUIRED apagado: perfil -> directo a la app, sin pantalla de registro", () => {
  assert.equal(SKIP_AUTH_AFTER_PROFILE, true);
  assert.equal(SHOW_REGISTER_SCREEN, false);
  assert.equal(resolveAccessView("register"), "login");
});

test("la lógica de registro sigue en el código y se vuelve a prender con la bandera (resolveAccessView con true)", async () => {
  assert.equal(resolveAccessView("register", true), "register");
  const access = await source("Access.jsx");
  assert.match(access, /export function RegisterForm/);
  assert.match(access, /Crea tu cuenta gratis/);
  const app = await source("App.jsx");
  assert.match(app, /ACCOUNT_REQUIRED && needsLeadContact/);
  assert.match(app, /onGuestGoalsheet=\{ACCOUNT_REQUIRED \? enterGuestGoalsheet : undefined\}/);
  assert.match(app, /ACCOUNT_REQUIRED && initialGuestGoalsheet/);
  // Con la bandera prendida, «Completa tus datos» y el Goal Sheet sin registro se comportan como antes.
  assert.equal(needsLeadContact({ id: "u1", tier: "gratis" }, null), true);
  assert.equal(initialGuestGoalsheet({ token: "", hash: "#goalsheet", stored: false }), true);
});

test("cuenta de invitado: correo aleatorio inválido en el mundo real, contraseña larga, distintas en cada alta", () => {
  const a = newOpenCredentials(fixedRandom(1));
  const b = newOpenCredentials(fixedRandom(2));
  assert.match(a.email, new RegExp("^invitado-[0-9a-f]{16}@" + OPEN_ACCOUNT_DOMAIN.replace(/\./g, "\\.") + "$"));
  assert.ok(a.password.length >= 8);
  assert.notEqual(a.email, b.email);
  assert.equal(isOpenAccount({ email: a.email }), true);
  assert.equal(isOpenAccount({ email: "ana@empresa.com" }), false);
  assert.equal(isOpenAccount(null), false);
});

test("entrada abierta: abre la sesión sin pedir nada, guarda la cuenta en este navegador y la reutiliza al volver", async () => {
  const store = memory();
  const calls = [];
  const api = async (path, options = {}) => {
    calls.push([path, JSON.parse(options.body || "{}")]);
    if (path === "/api/auth/register") return { token: "tok-1", user: { id: "u1" } };
    if (path === "/api/auth/login") return { token: "tok-2" };
    throw new Error("ruta inesperada " + path);
  };
  const first = await openGuestSession(api, store, fixedRandom(3));
  assert.deepEqual({ token: first.token, created: first.created }, { token: "tok-1", created: true });
  const [path, body] = calls[0];
  assert.equal(path, "/api/auth/register");
  assert.equal(body.display_name, "Invitado");
  assert.equal(body.accept_privacy, true);
  assert.ok(!("whatsapp" in body), "no se pide WhatsApp");
  assert.ok(readOpenCredentials(store));
  const second = await openGuestSession(api, store);
  assert.deepEqual({ token: second.token, created: second.created }, { token: "tok-2", created: false });
  assert.equal(calls.at(-1)[0], "/api/auth/login");
  assert.equal(calls.filter(([p]) => p === "/api/auth/register").length, 1, "no abre otra cuenta");
});

test("si el servidor ya no reconoce la cuenta guardada abre otra; si no hay red o hay límite no abre cuentas de más", async () => {
  const store = memory();
  store.setItem(OPEN_ACCOUNT_KEY, JSON.stringify({ email: "invitado-x@" + OPEN_ACCOUNT_DOMAIN, password: "vieja-clave-123" }));
  const reset = async (path) => {
    if (path === "/api/auth/login") throw Object.assign(new Error("credenciales"), { status: 401 });
    return { token: "nuevo" };
  };
  assert.equal((await openGuestSession(reset, store, fixedRandom(4))).created, true);
  assert.notEqual(readOpenCredentials(store).email, "invitado-x@" + OPEN_ACCOUNT_DOMAIN);
  let registers = 0;
  const down = async (path) => {
    if (path === "/api/auth/register") registers++;
    throw Object.assign(new Error("caído"), { status: 503 });
  };
  await assert.rejects(() => openGuestSession(down, memory(), fixedRandom(5)));
  const limited = memory();
  limited.setItem(OPEN_ACCOUNT_KEY, JSON.stringify({ email: "invitado-y@" + OPEN_ACCOUNT_DOMAIN, password: "otra-clave-123" }));
  await assert.rejects(() => openGuestSession(async () => { throw Object.assign(new Error("límite"), { status: 429 }); }, limited));
  assert.equal(registers, 1, "solo el intento de alta de la cuenta nueva");
});

test("entrada abierta automática: solo sin sesión, fuera de la portada, del acceso y del CMS, y una vez", () => {
  const base = { accountRequired: false, token: "", route: "goalsheet", cover: false, failed: false };
  assert.equal(shouldAutoOpenSession(base), true);
  assert.equal(shouldAutoOpenSession({ ...base, route: "coach" }), true);
  assert.equal(shouldAutoOpenSession({ ...base, token: "abc" }), false);
  assert.equal(shouldAutoOpenSession({ ...base, cover: true, route: "home" }), false);
  assert.equal(shouldAutoOpenSession({ ...base, route: "access/login" }), false);
  assert.equal(shouldAutoOpenSession({ ...base, route: "cms/curso" }), false);
  assert.equal(shouldAutoOpenSession({ ...base, failed: true }), false);
  assert.equal(shouldAutoOpenSession({ ...base, accountRequired: true }), false);
});

test("cableado: sin cuenta no hay tarjeta de «se abre con tu cuenta», botón de Goal Sheet sin registro ni banner; con sesión todo normal", async () => {
  const app = await source("App.jsx");
  assert.match(app, /openGuestSession\(api, localStorage\)/);
  assert.match(app, /if \(!ACCOUNT_REQUIRED\) \{\s*takePracticeIntent\(sessionStorage\);[^\n]*\n\s*startOpenSession\(VISITOR_LANDING\);/);
  assert.match(app, /data-testid="open-session-loading"/);
  // Si el servidor falla se cae al modo visitante de siempre (no truena).
  assert.match(app, /setOpenFailed\(true\);\s*rememberVisitor\(sessionStorage, true\);\s*setGuest\(true\)/);
  const onboarding = await source("Onboarding.jsx");
  assert.match(onboarding, /SKIP_AUTH_AFTER_PROFILE&&onVisitor\?onVisitor\(\)/);
});
