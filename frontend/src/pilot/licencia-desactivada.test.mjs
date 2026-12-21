import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { LICENSE_GATES_ENABLED, LICENSE_LOCKS, isLocked, showLicenseUi } from "./license-model.mjs";
import { coachCreditsState, consumeCredit, isUnlimitedCoach, readUsed, COACH_FREE_CREDITS } from "./coach-credits-model.mjs";
import { stepAction, premiumLockedCount } from "./access-model.mjs";
import { GUEST_GOALSHEET_COPY, guestBannerBody } from "./guest-goalsheet-model.mjs";

// Licencia desactivada temporalmente (21-dic-2026). Para volver a prenderla: LICENSE_GATES_ENABLED = true en license-model.mjs.
const source = (name) => readFile(new URL("./" + name, import.meta.url), "utf8");
function memory() {
  const data = new Map();
  return { getItem: (k) => (data.has(k) ? data.get(k) : null), setItem: (k, v) => data.set(k, String(v)), removeItem: (k) => data.delete(k) };
}
const free = { id: "u1", tier: "gratis" };

test("la bandera maestra está apagada y vive en license-model.mjs", async () => {
  assert.equal(LICENSE_GATES_ENABLED, false);
  assert.match(await source("license-model.mjs"), /export const LICENSE_GATES_ENABLED = false;/);
});

test("con la bandera apagada ninguna función se bloquea ni se muestra el modo vista, aunque la cuenta sea gratis o no exista", () => {
  for (const feature of Object.keys(LICENSE_LOCKS)) {
    assert.equal(isLocked(free, feature), false, feature);
    assert.equal(isLocked(null, feature), false, feature + " sin usuario");
  }
  for (const feature of ["agenda", "diary", "notebook", "roleplay"]) assert.equal(isLocked(free, feature), false, feature);
  assert.equal(showLicenseUi(free), false);
  assert.equal(showLicenseUi(null), false);
});

test("la lógica sigue intacta: con la bandera prendida vuelven los bloqueos", () => {
  for (const feature of ["agenda", "diary", "notebook", "roleplay"]) assert.equal(isLocked(free, feature, LICENSE_LOCKS, true), true, feature);
  for (const feature of ["goalsheet", "goal", "coach"]) assert.equal(isLocked(free, feature, LICENSE_LOCKS, true), false, feature);
  assert.equal(isLocked({ tier: "premium" }, "roleplay", LICENSE_LOCKS, true), false);
  assert.equal(showLicenseUi(free, true), true);
  assert.equal(showLicenseUi({ tier: "premium" }, true), false);
});

test("Coach libre: sin contador, sin muro y sin consumir créditos con la bandera apagada; con la prendida vuelve el límite", () => {
  const state = coachCreditsState(free, 25, COACH_FREE_CREDITS);
  assert.equal(state.unlimited, true);
  assert.equal(state.hidden, true);
  assert.equal(state.exhausted, false);
  assert.equal(state.label, "");
  assert.equal(isUnlimitedCoach(free), true);
  const store = memory();
  for (let i = 0; i < 25; i++) consumeCredit(store, "u1", free);
  assert.equal(readUsed(store, "u1"), 0);
  const on = coachCreditsState(free, 20, COACH_FREE_CREDITS, true);
  assert.equal(on.exhausted, true);
  assert.equal(isUnlimitedCoach(free, true), false);
});

test("lecciones y pasos Premium del servidor se muestran abiertos para cuentas registradas; los «gratis» siguen pidiendo cuenta", () => {
  const steps = [
    { allowed: false, lock: "plan", level: "premium" },
    { allowed: false, lock: "plan", level: "premium" },
    { allowed: false, lock: "plan", level: "gratis" },
  ];
  assert.equal(stepAction(steps[0], true).kind, "open");
  assert.equal(stepAction(steps[2], true).kind, "plan");
  assert.equal(premiumLockedCount(steps, true), 0);
  // Visitante sin cuenta y bandera prendida: igual que antes.
  assert.equal(stepAction(steps[0]).kind, "plan");
  assert.equal(premiumLockedCount(steps), 2);
});

test("el aviso del invitado ya no promete mensajes gratis con la bandera apagada, pero sí Mis métricas, el Coach y correo + WhatsApp", () => {
  const open = guestBannerBody(false);
  assert.doesNotMatch(open, /20 mensajes|gratis del AI Coach/);
  assert.match(open, /correo y WhatsApp/);
  assert.match(open, /Mis métricas/);
  assert.match(open, /AI Coach/);
  assert.equal(guestBannerBody(true), GUEST_GOALSHEET_COPY.bannerBody);
  assert.match(GUEST_GOALSHEET_COPY.bannerBody, /20 mensajes gratis/);
  assert.equal(guestBannerBody(), open); // valor por defecto = bandera actual (apagada)
});

test("cableado: avisos, tarjeta PREMIUM, muro del Coach, hoja de activación y panel de bloqueo respetan la bandera", async () => {
  const [banner, invite, coach, app, learning, profile, access] = await Promise.all(["License.jsx", "PremiumInvite.jsx", "Coach.jsx", "App.jsx", "Learning.jsx", "ProfileParts.jsx", "Access.jsx"].map(source));
  assert.match(access, /!LICENSE_GATES_ENABLED && level === "premium"\) return null/);
  assert.match(banner, /!LICENSE_GATES_ENABLED \|\| !onActivate/);
  assert.match(invite, /!LICENSE_GATES_ENABLED/);
  assert.match(coach, /!creditsFinal\.hidden/);
  assert.match(coach, /LICENSE_GATES_ENABLED && item\.allowed === false/);
  assert.match(app, /viewOnly: LICENSE_GATES_ENABLED/);
  assert.match(app, /goalsheetLocked: LICENSE_GATES_ENABLED/);
  assert.match(app, /if \(!LICENSE_GATES_ENABLED\) return;/);
  assert.match(learning, /server-still-locked/);
  assert.match(profile, /Todo está abierto temporalmente/);
  // El panel neutral no trae botón de activación.
  const panel = learning.slice(learning.indexOf("server-still-locked"), learning.indexOf("server-still-locked") + 500);
  assert.doesNotMatch(panel, /Activar licencia|<Button/);
});
