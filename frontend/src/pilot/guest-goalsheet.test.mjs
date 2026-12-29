import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  GUEST_GOALSHEET_KEY, GUEST_GOALSHEET_COPY, isGoalsheetRoute, initialGuestGoalsheet, guestGoalsheetNeedsAccount,
  readGuestGoalsheetMode, rememberGuestGoalsheetMode, readGuestEntries, hasGuestGoalsheetData, createGuestGoalsheetApi,
  guestCreate, guestUpdate, guestDelete, saveGuestDraft, readGuestDraft, clearGuestDraft, draftHasContent, formIsPristine, migrateGuestGoalsheet,
} from "./guest-goalsheet-model.mjs";
import { blankTour } from "./goalsheet-model.mjs";

const source = (name) => readFile(new URL("./" + name, import.meta.url), "utf8");
function memory() {
  const data = new Map();
  return { getItem: (k) => (data.has(k) ? data.get(k) : null), setItem: (k, v) => data.set(k, String(v)), removeItem: (k) => data.delete(k), raw: data };
}
const TODAY = "2026-12-17";
const tour = (extra = {}) => ({ date: TODAY, tour_outcome: "qualified", sales_outcome: "no_sale", sales_volume: 0, notes: "", ...extra });

test("entrada sin registro: #goalsheet directo o pestaña ya en modo invitado, nunca con sesión ni en el acceso", () => {
  assert.equal(isGoalsheetRoute("#goalsheet"), true);
  assert.equal(isGoalsheetRoute("#goalsheet/2026-12-01/nuevo"), true);
  assert.equal(isGoalsheetRoute("#goalsheet/ponerse-al-dia"), true);
  assert.equal(isGoalsheetRoute("#goalsheets"), false);
  assert.equal(isGoalsheetRoute("#home"), false);
  assert.equal(initialGuestGoalsheet({ token: "", hash: "#goalsheet", stored: false }), true);
  assert.equal(initialGuestGoalsheet({ token: "", hash: "#home", stored: true }), true);
  assert.equal(initialGuestGoalsheet({ token: "", hash: "#home", stored: false }), false);
  assert.equal(initialGuestGoalsheet({ token: "", hash: "#access/register", stored: true }), false);
  assert.equal(initialGuestGoalsheet({ token: "abc", hash: "#goalsheet", stored: true }), false);
  const store = memory();
  assert.equal(readGuestGoalsheetMode(store), false);
  rememberGuestGoalsheetMode(store, true);
  assert.equal(readGuestGoalsheetMode(store), true);
  rememberGuestGoalsheetMode(store, false);
  assert.equal(readGuestGoalsheetMode(store), false);
});

test("otras secciones piden cuenta; el Goal Sheet no", () => {
  for (const r of ["home", "coach", "profile", "roleplay", "diary", "agenda", "notebook", "vault", "roadmap"]) assert.equal(guestGoalsheetNeedsAccount(r), true, r);
  assert.equal(guestGoalsheetNeedsAccount("goalsheet"), false);
  assert.equal(guestGoalsheetNeedsAccount("goalsheet/ponerse-al-dia"), false);
});

test("invitado: captura, edita y borra tours en localStorage y sobreviven a recargar", async () => {
  const store = memory();
  const api = createGuestGoalsheetApi(store, () => TODAY);
  const a = (await api("/api/goalsheet", { method: "POST", body: JSON.stringify(tour({ sales_outcome: "sold", sales_volume: 12500, notes: "Familia Pérez" })) })).entry;
  assert.match(a.id, /^guest_/);
  assert.equal(a.sales_volume, 12500);
  await api("/api/goalsheet", { method: "POST", body: JSON.stringify(tour({ tour_outcome: "not_qualified" })) });
  assert.ok(store.getItem(GUEST_GOALSHEET_KEY));
  // «Recargar»: otra instancia de la api sobre el mismo almacenamiento
  const reloaded = createGuestGoalsheetApi(store, () => TODAY);
  const history = (await reloaded("/api/goalsheet/history")).entries;
  assert.equal(history.length, 2);
  assert.equal(history.find((e) => e.id === a.id).notes, "Familia Pérez");
  assert.equal(hasGuestGoalsheetData(store), true);
  const edited = (await reloaded("/api/goalsheet/" + a.id, { method: "PATCH", body: JSON.stringify(tour({ sales_outcome: "sold", sales_volume: 9000, notes: "Editado" })) })).entry;
  assert.equal(edited.sales_volume, 9000);
  assert.equal(readGuestEntries(store).find((e) => e.id === a.id).notes, "Editado");
  await reloaded("/api/goalsheet/" + a.id, { method: "DELETE" });
  assert.equal(readGuestEntries(store).length, 1);
});

test("invitado: reintento con el mismo request_id no duplica; fechas futuras y Sin tour con otros tours se rechazan", () => {
  const store = memory();
  const one = guestCreate(store, tour({ request_id: "req-123456" }), TODAY);
  const again = guestCreate(store, tour({ request_id: "req-123456" }), TODAY);
  assert.equal(one.id, again.id);
  assert.equal(readGuestEntries(store).length, 1);
  assert.throws(() => guestCreate(store, tour({ date: "2026-12-30" }), TODAY), /futura/);
  assert.throws(() => guestCreate(store, tour({ tour_outcome: "no_tour" }), TODAY), /Sin tour/);
  assert.throws(() => guestUpdate(store, "guest_nope", tour(), TODAY), /ya no existe/);
  assert.throws(() => guestDelete(store, "guest_nope"), /ya no existe/);
});

test("invitado: «Ponerte al día» agrega varios tours y las rutas con cuenta responden 401 sin tocar la red", async () => {
  const store = memory();
  const api = createGuestGoalsheetApi(store, () => TODAY);
  const out = await api("/api/goalsheet/batch", { method: "POST", body: JSON.stringify({ entries: [tour(), tour({ date: "2026-12-16" })] }) });
  assert.equal(out.entries.length, 2);
  for (const path of ["/api/me/coach-credits", "/api/dashboard/rep", "/api/profile"]) {
    await assert.rejects(() => api(path), (e) => e.status === 401);
  }
});

test("borrador del invitado: se guarda, se recupera y se limpia; un formulario en blanco no cuenta", () => {
  const store = memory();
  const blank = blankTour(TODAY);
  assert.equal(formIsPristine(blank, [], blank), true);
  const form = { ...blank, notes: "Escribí algo" };
  assert.equal(formIsPristine(form, [], blank), false);
  saveGuestDraft(store, { form, followDate: "", followNote: "" });
  assert.equal(draftHasContent(readGuestDraft(store)), true);
  clearGuestDraft(store);
  assert.equal(readGuestDraft(store), null);
  assert.equal(draftHasContent({ form: blank }), false);
});

test("al crear cuenta o iniciar sesión, los tours locales suben a la cuenta sin pisar lo existente", async () => {
  const store = memory();
  guestCreate(store, tour({ sales_outcome: "sold", sales_volume: 5000, notes: "A", request_id: "req-aaaaaa" }), TODAY);
  guestCreate(store, tour({ date: "2026-12-16", notes: "B", request_id: "req-bbbbbb" }), TODAY);
  guestCreate(store, tour({ date: "2026-12-15", notes: "C", request_id: "req-cccccc" }), TODAY);
  const calls = [];
  // La cuenta ya tenía el tour B (igual) y el 15 marcado como «Sin tour».
  const server = [
    { id: "s1", date: "2026-12-16", tour_outcome: "qualified", sales_outcome: "no_sale", sales_volume: 0, notes: "B" },
    { id: "s2", date: "2026-12-15", tour_outcome: "no_tour", sales_outcome: "no_sale", sales_volume: 0, notes: "" },
  ];
  const api = async (path, options = {}) => {
    calls.push([options.method || "GET", path]);
    if (path === "/api/goalsheet/history") return { entries: server };
    if (path === "/api/goalsheet" && options.method === "POST") {
      const body = JSON.parse(options.body);
      assert.match(body.request_id, /^guest-/);
      const entry = { ...body, id: "s" + (server.length + 1) };
      server.push(entry);
      return { entry };
    }
    throw new Error("ruta inesperada " + path);
  };
  const result = await migrateGuestGoalsheet(api, store);
  assert.deepEqual({ uploaded: result.uploaded, duplicates: result.duplicates, kept: result.kept }, { uploaded: 1, duplicates: 1, kept: 1 });
  assert.ok(!calls.some(([m]) => m === "PATCH" || m === "DELETE"), "nunca modifica ni borra datos de la cuenta");
  assert.equal(server.filter((e) => e.notes === "B").length, 1);
  assert.equal(server.find((e) => e.notes === "A").sales_volume, 5000);
  // Lo subido o duplicado se quita del navegador; el conflicto (día «Sin tour») se conserva.
  assert.deepEqual(readGuestEntries(store).map((e) => e.notes), ["C"]);
});

test("la migración conserva todo si falla la red o el servidor", async () => {
  const store = memory();
  guestCreate(store, tour({ request_id: "req-dddddd" }), TODAY);
  await migrateGuestGoalsheet(async () => { throw Object.assign(new Error("red"), {}); }, store);
  assert.equal(readGuestEntries(store).length, 1);
  const api = async (path) => {
    if (path === "/api/goalsheet/history") return { entries: [] };
    throw Object.assign(new Error("caído"), { status: 503 });
  };
  const result = await migrateGuestGoalsheet(api, store);
  assert.equal(result.uploaded, 0);
  assert.equal(readGuestEntries(store).length, 1);
  assert.equal((await migrateGuestGoalsheet(async () => ({ entries: [] }), memory())).total, 0);
});

test("cableado: portada, acceso, login y registro ofrecen el Goal Sheet sin cuenta; aviso discreto y compuerta sin perder datos", async () => {
  const [app, home, auth, access, guest, gs] = await Promise.all(["App.jsx", "PublicHome.jsx", "Auth.jsx", "Access.jsx", "GuestGoalsheet.jsx", "Goalsheet.jsx"].map(source));
  assert.match(home, /cover-guest-goalsheet/);
  assert.match(home, /onGuestGoalsheet/);
  assert.match(auth, /login-guest-goalsheet/);
  assert.match(access, /register-guest-goalsheet/);
  assert.match(app, /<GuestGoalsheet/);
  assert.match(app, /migrateGuestGoalsheet\(api, localStorage\)/);
  // El invitado usa su propia api local: no se le pasa el api con sesión.
  assert.match(guest, /createGuestGoalsheetApi\(localStorage\)/);
  assert.match(guest, /guest-goalsheet-banner/);
  assert.match(guest, /guest-account-gate/);
  assert.match(guest, /href="#goalsheet"/);
  assert.match(gs, /guest \? guestBanner/);
  assert.match(GUEST_GOALSHEET_COPY.bannerBody, /correo y WhatsApp/);
  assert.match(GUEST_GOALSHEET_COPY.bannerBody, /Mis métricas/);
  assert.match(GUEST_GOALSHEET_COPY.bannerBody, /20 mensajes gratis/);
  assert.match(GUEST_GOALSHEET_COPY.gateBody, /sigue guardado/);
});
