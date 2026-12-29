import test from "node:test";
import assert from "node:assert/strict";
import { googleErrorMessage, googleLoginBody } from "./google-model.mjs";

test("mensajes de error del acceso con Google", () => {
  assert.equal(googleErrorMessage(null), null);
  assert.equal(googleErrorMessage({ code: "google_unavailable" }), null);
  assert.match(googleErrorMessage({ code: "privacy_consent_required" }), /aviso de privacidad/);
  assert.match(googleErrorMessage({ code: "access_not_available" }), /correo y contraseña/);
  assert.equal(googleErrorMessage({ message: "Sin conexión" }), "Sin conexión");
  assert.match(googleErrorMessage({}), /No pudimos confirmar/);
});

test("el consentimiento se manda solo si es true", () => {
  assert.deepEqual(JSON.parse(googleLoginBody("c", "n", true)), { credential: "c", nonce: "n", accept_privacy: true });
  assert.equal(JSON.parse(googleLoginBody("c", "n", "yes")).accept_privacy, false);
  assert.equal(JSON.parse(googleLoginBody("c", "n")).accept_privacy, false);
});
