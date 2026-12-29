import test from "node:test";
import assert from "node:assert/strict";
import * as publicHome from "./public-home-model.mjs";
import {
  COVER_COPY,
  copyKeyPaths,
  coverAuthEntry,
  coverCopy,
  isLegacyDemoRoute,
  readCoverLang,
  rememberCoverLang,
  rememberPracticeIntent,
  showPublicCover,
  takePracticeIntent,
} from "./public-home-model.mjs";

function memory() {
  const data = new Map();
  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key),
  };
}

test("la portada solo aparece sin sesión y fuera del acceso", () => {
  assert.equal(showPublicCover({ token: "", route: "home", guest: false }), true);
  assert.equal(showPublicCover({ token: "", route: "", guest: false }), true);
  assert.equal(showPublicCover({ token: "abc", route: "home", guest: false }), false);
  assert.equal(showPublicCover({ token: "", route: "coach", guest: true }), false);
  assert.equal(showPublicCover({ token: "", route: "access/login", guest: false }), false);
  assert.equal(showPublicCover({ token: "", route: "access/register", guest: false }), false);
  assert.equal(showPublicCover({ token: "", route: "cms", guest: false }), false);
  assert.equal(showPublicCover({ token: "", route: "cms/curso-1", guest: false }), false);
});

test("practicar deja la intención y el login no la borra hasta consumirla", () => {
  const store = memory();
  assert.deepEqual(coverAuthEntry("practice", store), { view: "intro", destination: "coach" });
  assert.equal(store.getItem("sa.pilot.practiceIntent"), "coach");
  assert.deepEqual(coverAuthEntry("login", store), { view: "login", destination: "home" });
  assert.equal(takePracticeIntent(store), "coach");
  assert.equal(takePracticeIntent(store), null);
  rememberPracticeIntent(null);
  assert.equal(takePracticeIntent(null), null);
});

test("español e inglés tienen las mismas llaves y los títulos que pidió Roger", () => {
  assert.deepEqual(copyKeyPaths(COVER_COPY.es), copyKeyPaths(COVER_COPY.en));
  assert.deepEqual(COVER_COPY.es.features.map((item) => item.title), [
    "Coach de ventas con IA",
    "Presentación ganadora",
    "Recursos y mucho más",
  ]);
  assert.deepEqual(COVER_COPY.en.features.map((item) => item.title), [
    "AI Sales Coach",
    "Winning Roadmap",
    "Resources and much more",
  ]);
  assert.match(COVER_COPY.es.features[1].line, /presentación ganadora/i);
  assert.equal(COVER_COPY.es.robotLabel.length > 0, true);
  assert.notEqual(COVER_COPY.es.robotLabel, COVER_COPY.en.robotLabel);
  assert.equal(coverCopy("es"), COVER_COPY.es);
  assert.equal(coverCopy("xx"), COVER_COPY.es);
  assert.equal(coverCopy("en"), COVER_COPY.en);
});

test("el selector guarda ES o EN en la sesión y descarta otro valor", () => {
  const store = memory();
  assert.equal(readCoverLang(store), "es");
  assert.equal(rememberCoverLang(store, "en"), "en");
  assert.equal(store.getItem("sa.pilot.coverLang"), "en");
  assert.equal(readCoverLang(store), "en");
  assert.equal(rememberCoverLang(store, "fr"), "es");
  assert.equal(readCoverLang(store), "es");
  assert.equal(readCoverLang(null), "es");
  assert.equal(rememberCoverLang(null, "en"), "en");
});

test("la demo pública ya no existe: #demo y #ejemplo solo caen en la portada", () => {
  for (const name of ["DEMO_GOAL", "DEMO_LOAN", "DEMO_PANEL", "LOAN_TERMS", "previewLoan", "goalSnapshot", "addExampleSale", "addExampleTour", "isPublicDemoRoute", "PUBLIC_DEMO_ROUTE"]) {
    assert.equal(publicHome[name], undefined, name);
  }
  assert.equal(isLegacyDemoRoute("demo"), true);
  assert.equal(isLegacyDemoRoute("/demo"), true);
  assert.equal(isLegacyDemoRoute("ejemplo"), true);
  assert.equal(isLegacyDemoRoute("home"), false);
  assert.equal(isLegacyDemoRoute(""), false);
  assert.equal(isLegacyDemoRoute("access/register"), false);
  // Sin sesión, esas rutas muestran la portada pública.
  assert.equal(showPublicCover({ token: "", route: "demo", guest: false }), true);
  assert.equal(showPublicCover({ token: "", route: "ejemplo", guest: false }), true);
});

test("los beneficios del hero conservan los títulos de 26adee6 y el copy nuevo existe en ES y EN", () => {
  assert.deepEqual(COVER_COPY.es.features.map((item) => item.title), ["Coach de ventas con IA", "Presentación ganadora", "Recursos y mucho más"]);
  assert.deepEqual(COVER_COPY.en.features.map((item) => item.title), ["AI Sales Coach", "Winning Roadmap", "Resources and much more"]);
  for (const lang of ["es", "en"]) {
    for (const key of ["heroStatus", "practice", "have", "signIn"]) {
      assert.equal(typeof COVER_COPY[lang][key], "string", lang + "." + key);
      assert.ok(COVER_COPY[lang][key].length > 0);
    }
  }
  for (const lang of ["es", "en"]) {
    for (const key of ["example", "bannerTitle", "bannerBody", "footDemo", "scroll", "demoTitle", "demoLead", "seller", "kpis", "chat", "privacyBefore", "privacyLink", "privacyAfter", "googleOn", "googleOff"]) assert.equal(COVER_COPY[lang][key], undefined, lang + "." + key);
    assert.doesNotMatch(JSON.stringify(COVER_COPY[lang]), /ejemplo|sample|example|demo|demostraci/i, lang + " sin textos de demo ni de ejemplo");
  }
  for (const lang of ["es", "en"]) {
    for (const key of ["ctaBefore", "ctaEm", "ctaLead", "perks"]) assert.equal(COVER_COPY[lang][key], undefined, lang + "." + key);
  }
});

async function source(name) {
  const { readFile } = await import("node:fs/promises");
  return readFile(new URL("./" + name, import.meta.url), "utf8");
}

test("el CTA «Empezar a practicar» lleva al registro y la portada no conserva código de demo", async () => {
  const home = await source("PublicHome.jsx");
  assert.doesNotMatch(home, /openDemo|public-demo|isPublicDemoRoute|PUBLIC_DEMO_ROUTE|copy\.example|copy\.banner|Vendedor Demo/);
  // La portada ya no trae Google ni aviso de privacidad: eso vive solo en el registro y el login.
  assert.doesNotMatch(home, /GoogleButton|pilot-consent|acceptPrivacy|onGoogleSession|copy\.privacy|copy\.google/);
  // Un solo CTA principal arriba; la portada ya no trae la sección final de registro.
  assert.equal((home.match(/onEnter\("practice"\)/g) || []).length, 1);
  assert.doesNotMatch(home, /public-cta|public-perks|copy\.cta|copy\.perks|id="registro"/);
  assert.match(home, /onEnter\("login"\)/);
  assert.deepEqual(coverAuthEntry("practice", memory()), { view: "intro", destination: "coach" });
});

test("el acceso no ofrece cuentas de demostración ni textos de entorno demo al público", async () => {
  const auth = await source("Auth.jsx");
  assert.doesNotMatch(auth, /demo-users|demo-options|Explorar con una cuenta de demostración|entorno de demostración/);
  assert.doesNotMatch(auth, /Explorar como representante|Probar sin cuenta|Prueba sin cuenta|Conversar con el coach|onGuest(?!Goalsheet)|public-chat/);
  const onboarding = await source("Onboarding.jsx");
  assert.doesNotMatch(onboarding, /onGuest|Continuar al módulo|Prueba sin cuenta|Explorar como representante|view==='start'/);
  assert.match(onboarding, /view==='intro'/);
  assert.match(onboarding, /view==='profile'/);
  assert.match(onboarding, /SIGNUP_ROLES/);
  assert.match(onboarding, /AgentCore/);
  assert.doesNotMatch(onboarding, /<video/);
  assert.match(onboarding, /CoachFullBody/);
  assert.match(onboarding, /robot-coach-full\.webp/);
  assert.match(onboarding, /setView\('register'\)/);
  const model = await source("public-home-model.mjs");
  assert.doesNotMatch(model, /Vendedor Demo|Demo Seller|DEMO_/);
});

