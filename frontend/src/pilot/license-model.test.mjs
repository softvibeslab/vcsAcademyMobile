import test from "node:test";
import assert from "node:assert/strict";
import { hasActiveLicense, isLocked, licenseCopy, licenseLang, LICENSE_LOCKS, LICENSE_PURCHASE_URL, purchaseUrl } from "./license-model.mjs";

test("tier del servidor manda", () => {
  assert.equal(hasActiveLicense({ tier: "gratis" }), false);
  assert.equal(hasActiveLicense({ tier: "premium" }), true);
  assert.equal(hasActiveLicense({ tier: "staff" }), true);
  assert.equal(hasActiveLicense(null), false);
});

test("sin tier: rol de staff o premium vigente", () => {
  assert.equal(hasActiveLicense({ roles: ["manager"], plan: "gratis" }), true);
  assert.equal(hasActiveLicense({ roles: ["sales_rep"], plan: "premium", plan_expires_at: null }), true);
  assert.equal(hasActiveLicense({ roles: ["sales_rep"], plan: "premium", plan_expires_at: "2026-12-14" }, "2026-12-15"), false);
  assert.equal(hasActiveLicense({ roles: ["sales_rep"], plan: "premium", plan_expires_at: "2026-12-15" }, "2026-12-15"), true);
  assert.equal(hasActiveLicense({ roles: ["sales_rep"], plan: "gratis" }), false);
});

test("bloqueos por función", () => {
  assert.equal(isLocked({ tier: "gratis" }, "goalsheet"), true);
  assert.equal(isLocked({ tier: "premium" }, "goalsheet"), false);
  assert.equal(isLocked({ tier: "gratis" }, "calculators"), false);
  assert.equal(isLocked({ tier: "gratis" }, "coach"), false);
  assert.equal(isLocked({ tier: "gratis" }, "roleplay"), true);
  assert.equal(isLocked({ tier: "gratis" }, "coach", { ...LICENSE_LOCKS, coach: true }), true);
});

test("URL de compra", () => {
  assert.equal(LICENSE_PURCHASE_URL, "");
  assert.equal(purchaseUrl(), "");
  assert.equal(purchaseUrl("https://pagos.example.com/licencia"), "https://pagos.example.com/licencia");
  assert.equal(purchaseUrl("http://pagos.example.com"), "");
  assert.equal(purchaseUrl("javascript:alert(1)"), "");
  assert.equal(purchaseUrl("no es url"), "");
});

test("textos ES y EN", () => {
  assert.equal(licenseCopy("es").cta, "Activar licencia");
  assert.equal(licenseCopy("en").cta, "Activate license");
  assert.equal(licenseCopy("fr").cta, "Activar licencia");
  assert.equal(licenseLang({ getItem: () => "en" }), "en");
  assert.equal(licenseLang({ getItem: () => { throw new Error("x"); } }), "es");
  assert.equal(licenseLang(null), "es");
});
