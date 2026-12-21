import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { SHOW_REGISTER_SCREEN, AFTER_PROFILE_VIEW, resolveAccessView } from "./signup-role-model.mjs";
import { ACCOUNT_REQUIRED } from "./license-model.mjs";

const source = (name) => readFile(new URL("./" + name, import.meta.url), "utf8");

test("la pantalla de registro vuelve a mostrarse como lead magnet (16-dic-2026)", () => {
  // Sigue la bandera ACCOUNT_REQUIRED (21-dic-2026): con ella prendida vuelve el registro; apagada, #access/register cae en el login.
  assert.equal(SHOW_REGISTER_SCREEN, ACCOUNT_REQUIRED);
  assert.equal(AFTER_PROFILE_VIEW, ACCOUNT_REQUIRED ? "register" : "login");
  assert.equal(resolveAccessView("register", true), "register");
  assert.equal(resolveAccessView("register", false), "login");
  assert.equal(resolveAccessView("register"), ACCOUNT_REQUIRED ? "register" : "login");
  assert.equal(resolveAccessView("login"), "login");
  assert.equal(resolveAccessView("intro"), "intro");
  assert.equal(resolveAccessView("profile"), "profile");
});

test("ningún botón lleva al registro mientras está oculto y #access/register se redirige", async () => {
  const onboarding = await source("Onboarding.jsx");
  assert.match(onboarding, /AFTER_PROFILE_VIEW==='login'\?loginFrom\('profile'\):setView\('register'\)/);
  assert.match(onboarding, /SHOW_REGISTER_SCREEN && <button className="text-button" onClick=\{\(\)=>setView\('register'\)\}>Crear cuenta gratis/);
  const auth = await source("Auth.jsx");
  assert.match(auth, /view === "login" && SHOW_REGISTER_SCREEN &&/);
  assert.match(auth, /history\.replaceState\(null, "", location\.pathname \+ location\.search \+ "#access\/login"\)/);
  assert.match(auth, /resolveAccessView\(view\)/);
  const app = await source("App.jsx");
  assert.match(app, /const view = resolveAccessView\("register"\)/);
  assert.doesNotMatch(app, /location\.hash = "access\/register"/);
});

test("el formulario de registro se conserva intacto para volver a ponerlo", async () => {
  const access = await source("Access.jsx");
  assert.match(access, /export function RegisterForm/);
  assert.match(access, /Crea tu cuenta gratis/);
  const auth = await source("Auth.jsx");
  assert.match(auth, /<RegisterForm/);
});

test("el inicio de sesión con Google conserva el aviso de privacidad", async () => {
  const auth = await source("Auth.jsx");
  const login = auth.slice(auth.indexOf('{view === "login" && (\n                <GoogleButton'));
  assert.match(login, /acceptPrivacy/);
  assert.match(login, /aceptas el <a href="\/privacidad\/">aviso de privacidad<\/a>/);
});
