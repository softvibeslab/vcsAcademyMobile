import test from "node:test";
import assert from "node:assert/strict";
import { loanPayment } from "./calculators-model.mjs";
import {
  COVER_COPY,
  DEMO_GOAL,
  DEMO_LOAN,
  addExampleSale,
  addExampleTour,
  copyKeyPaths,
  coverAuthEntry,
  coverCopy,
  goalSnapshot,
  previewLoan,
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
  assert.deepEqual(coverAuthEntry("practice", store), { view: "register", destination: "coach" });
  assert.equal(store.getItem("sa.pilot.practiceIntent"), "coach");
  assert.deepEqual(coverAuthEntry("login", store), { view: "login", destination: "home" });
  assert.equal(takePracticeIntent(store), "coach");
  assert.equal(takePracticeIntent(store), null);
  rememberPracticeIntent(null);
  assert.equal(takePracticeIntent(null), null);
});

test("la calculadora de la portada usa la misma fórmula que el préstamo real", () => {
  const preview = previewLoan(DEMO_LOAN);
  const real = loanPayment(DEMO_LOAN.price, DEMO_LOAN.down, DEMO_LOAN.rate, DEMO_LOAN.months, DEMO_LOAN.closing);
  assert.deepEqual(preview, real);
  assert.equal(preview.downPayment, 3600);
  assert.equal(preview.closingCost, 495);
  assert.equal(preview.dueAtSigning, 4095);
  assert.equal(preview.principal, 14400);
  assert.equal(preview.monthly, real.monthly);
  assert.equal(previewLoan({ ...DEMO_LOAN, price: 0 }), null);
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

test("el goal sheet de ejemplo suma una venta o un tour sin tocar el resto", () => {
  const start = goalSnapshot(DEMO_GOAL);
  assert.equal(start.percent, 68);
  assert.equal(start.commission, 2040);
  assert.equal(start.closing, 32);
  assert.equal(start.vpg, 1789);
  const sold = addExampleSale(DEMO_GOAL, 18000);
  assert.equal(sold.volume, 52000);
  assert.equal(sold.sales, 7);
  assert.equal(sold.tours, 19);
  assert.equal(goalSnapshot(sold).percent, 100);
  const toured = addExampleTour(DEMO_GOAL);
  assert.equal(toured.tours, 20);
  assert.equal(toured.sales, DEMO_GOAL.sales);
  assert.equal(goalSnapshot({ ...DEMO_GOAL, tours: 0, sales: 0, volume: 0 }).closing, 0);
});

test("el demo vive en una vista aparte (#demo) y la portada no lo incluye", async () => {
  const { isPublicDemoRoute, showPublicCover, PUBLIC_DEMO_ROUTE } = await import("./public-home-model.mjs");
  assert.equal(PUBLIC_DEMO_ROUTE, "demo");
  assert.equal(isPublicDemoRoute("demo"), true);
  assert.equal(isPublicDemoRoute("/demo"), true);
  assert.equal(isPublicDemoRoute("ejemplo"), true);
  assert.equal(isPublicDemoRoute("home"), false);
  assert.equal(isPublicDemoRoute(""), false);
  assert.equal(isPublicDemoRoute("access/register"), false);
  // #demo sigue mostrando la portada pública (sin sesión), pero en su vista de demo.
  assert.equal(showPublicCover({ token: "", route: "demo", guest: false }), true);
});

test("los beneficios del hero conservan los títulos de 26adee6 y el copy nuevo existe en ES y EN", () => {
  assert.deepEqual(COVER_COPY.es.features.map((item) => item.title), ["Coach de ventas con IA", "Presentación ganadora", "Recursos y mucho más"]);
  assert.deepEqual(COVER_COPY.en.features.map((item) => item.title), ["AI Sales Coach", "Winning Roadmap", "Resources and much more"]);
  for (const lang of ["es", "en"]) {
    for (const key of ["heroStatus", "back", "backLabel", "scroll", "eyebrow", "demoTitle", "ctaEm"]) {
      assert.equal(typeof COVER_COPY[lang][key], "string", lang + "." + key);
      assert.ok(COVER_COPY[lang][key].length > 0);
    }
  }
  for (const lang of ["es", "en"]) {
    for (const key of ["example", "bannerTitle", "bannerBody", "footDemo"]) assert.equal(COVER_COPY[lang][key], undefined, lang + "." + key);
    assert.doesNotMatch(JSON.stringify(COVER_COPY[lang]), /ejemplo|sample|example/i, lang + " sin textos de ejemplo");
  }
  assert.equal(COVER_COPY.es.ctaBefore, "Crea tu cuenta y");
  assert.equal(COVER_COPY.en.ctaBefore, "Create your account and");
});
