import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_SIGNUP_ROLE,
  SIGNUP_ROLE_KEY,
  SIGNUP_ROLES,
  normalizeSignupRole,
  readSignupRole,
  rememberSignupRole,
  signupRoleInfo,
} from "./signup-role-model.mjs";

function memory() {
  const data = new Map();
  return { getItem: (key) => (data.has(key) ? data.get(key) : null), setItem: (key, value) => data.set(key, String(value)) };
}

test("el perfil de registro ofrece representante y gerente o coach, sin administración", () => {
  assert.deepEqual(SIGNUP_ROLES.map((item) => item.id), ["sales_rep", "manager"]);
  assert.equal(DEFAULT_SIGNUP_ROLE, "sales_rep");
  assert.equal(signupRoleInfo("manager").short, "Gerente o coach");
  assert.equal(signupRoleInfo("sales_rep").short, "Representante");
});

test("el perfil se guarda como preferencia local y un valor raro vuelve a representante", () => {
  const store = memory();
  assert.equal(readSignupRole(store), "sales_rep");
  assert.equal(rememberSignupRole(store, "manager"), "manager");
  assert.equal(store.getItem(SIGNUP_ROLE_KEY), "manager");
  assert.equal(readSignupRole(store), "manager");
  assert.equal(rememberSignupRole(store, "admin"), "sales_rep");
  assert.equal(normalizeSignupRole("owner"), "sales_rep");
  assert.equal(readSignupRole(null), "sales_rep");
  assert.equal(rememberSignupRole(null, "manager"), "manager");
});

test("el perfil nunca viaja al backend: ni el registro ni Google lo envían", async () => {
  const { readFile } = await import("node:fs/promises");
  const access = await readFile(new URL("./Access.jsx", import.meta.url), "utf8");
  const body = access.match(/api\("\/api\/auth\/register"[\s\S]*?\}\),\n\s*\}\);/)[0];
  assert.doesNotMatch(body, /role/i);
  const google = await readFile(new URL("./google-model.mjs", import.meta.url), "utf8");
  assert.doesNotMatch(google.match(/export function googleLoginBody[\s\S]*?\n\}/)[0], /role/i);
});
