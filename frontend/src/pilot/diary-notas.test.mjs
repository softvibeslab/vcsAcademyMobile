import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { diaryNoteCard, diaryNoteDay, diaryVolumeLabel, diaryIsSale, diarySaleList } from "./tour-model.mjs";

const source = (name) => readFile(new URL("./" + name, import.meta.url), "utf8");

test("smart diary tipo notas: día legible en español y volumen en USD", () => {
  assert.equal(diaryNoteDay("2026-12-25"), "25 dic 2026");
  assert.equal(diaryNoteDay("2026-01-03"), "3 ene 2026");
  assert.equal(diaryNoteDay(""), "");
  assert.equal(diaryVolumeLabel(25000), "$25,000 USD");
  assert.equal(diaryVolumeLabel(18750.5), "$18,750.50 USD");
  assert.equal(diaryVolumeLabel(18750.55), "$18,750.55 USD");
  assert.equal(diaryVolumeLabel(42000), "$42,000 USD");
  assert.equal(diaryVolumeLabel(null), "");
});

test("smart diary tipo notas · Venta: volumen protagonista, datos clave y vista previa de notas", () => {
  const card = diaryNoteCard(
    { id: "a", title: "Venta", status: "completed", event_date: "2026-12-25" },
    { sold: true, diary_answers: { form: "bifurcado", tour_type: "sin_tour", volume_usd: 25000, down_payment_pct: 20, channel: "agency", manager: "Laura", rep_name: "Ana", follow_up_date: "2026-12-30", notes: "Cerró con el plan de pagos a 12 meses.\nPidió llamada de bienvenida." } },
  );
  assert.equal(card.kind, "sale");
  assert.equal(card.pill, "Venta");
  assert.equal(card.day, "25 dic 2026");
  assert.equal(card.headline, "$25,000 USD");
  assert.equal(card.volume, true);
  assert.deepEqual(card.chips, ["20% enganche", "Agencia", "Rep Ana", "Manager Laura", "Follow-up 30 dic 2026"]);
  assert.match(card.preview, /plan de pagos/);
});

test("smart diary tipo notas · No venta: tipo de tour, motivo y vista previa de «por qué» o notas", () => {
  const card = diaryNoteCard(
    { id: "b", title: "No venta", status: "completed", event_date: "2026-12-24" },
    { sold: false, no_sale_reason: "desconfianza", seller_why: "No confiaban en la marca todavía.", diary_answers: { form: "bifurcado", tour_type: "CT" } },
  );
  assert.equal(card.kind, "nosale");
  assert.equal(card.pill, "No venta");
  assert.equal(card.tourType, "CT");
  assert.equal(card.day, "24 dic 2026");
  assert.equal(card.headline, "Motivo: Desconfianza");
  assert.equal(card.preview, "No confiaban en la marca todavía.");

  const onlyNotes = diaryNoteCard({ title: "No venta", event_date: "2026-12-20" }, { sold: false, no_sale_reason: "uso", seller_why: "", diary_answers: { tour_type: "NQ", notes: "Volver a llamar en enero." } });
  assert.equal(onlyNotes.preview, "Volver a llamar en enero.");
  assert.equal(onlyNotes.tourType, "NQ");

  const noReason = diaryNoteCard({ title: "No venta", event_date: "2026-12-20" }, { sold: false, diary_answers: {} });
  assert.equal(noReason.headline, "No venta");
});

test("smart diary tipo notas: sin detalle usa el resumen (Venta / No venta) sin inventar datos", () => {
  const sale = diaryNoteCard({ title: "Venta", event_date: "2026-12-25" });
  assert.equal(sale.kind, "sale");
  assert.equal(sale.headline, "Venta");
  assert.equal(sale.pending, true);
  const no = diaryNoteCard({ title: "No venta", event_date: "2026-12-25" });
  assert.equal(no.kind, "nosale");
  const other = diaryNoteCard({ title: "Visita con familia López", event_date: "2026-12-25" });
  assert.equal(other.kind, "unknown");
  assert.equal(other.headline, "Visita con familia López");
});

test("smart diary tipo notas: la lista ya no muestra «12:00 · Ver registro» ni el formato viejo", async () => {
  const jsx = await source("TourVisits.jsx");
  const css = await source("tour-visits.css");
  assert.doesNotMatch(jsx, /Ver registro"/);
  assert.doesNotMatch(jsx, /tour-diary-list">\{completed\.map\(visit => <a key/);
  assert.match(jsx, /<DiaryNoteCard key=\{visit\.id\}/);
  assert.match(jsx, /\/api\/tour-visits\/\$\{id\}/);
  assert.match(jsx, /tour-diary-preview/);
  assert.match(jsx, /selected=\{visit\.id === visitId\}/);
  assert.match(css, /-webkit-line-clamp: 2/);
  assert.match(css, /\.tour-diary-note\.is-sale::before \{ background: #10b981; \}/);
  // El detalle abierto conserva sus acciones.
  for (const action of ["Continuar con el Coach", "Editar visita", "Eliminar visita"]) assert.ok(jsx.includes(action), action);
});

test("smart diary solo ventas: la lista muestra únicamente ventas y excluye las no ventas", () => {
  const visits = [
    { id: "s1", title: "Venta", status: "completed", event_date: "2026-12-25" },
    { id: "n1", title: "No venta", status: "completed", event_date: "2026-12-24" },
    { id: "s2", title: "Venta", status: "completed", event_date: "2026-12-23" },
    { id: "n2", title: "No venta", status: "completed", event_date: "2026-12-22" },
    { id: "n3", title: "No venta", status: "completed", event_date: "2026-12-21" },
    { id: "s3", title: "Venta", status: "completed", event_date: "2026-12-20" },
    { id: "x1", title: "López", status: "completed", event_date: "2026-12-19" },
    { id: "x2", title: "García", status: "completed", event_date: "2026-12-18" },
    { id: "p1", title: "Venta", status: "scheduled", event_date: "2026-12-26" },
  ];
  // Sin detalles: el título del resumen ya distingue; un título ambiguo espera al detalle (no parpadea).
  assert.deepEqual(diarySaleList(visits, {}).map(v => v.id), ["s1", "s2", "s3"]);
  // Con detalles: manda «sold».
  const details = { x1: { sold: true }, x2: { sold: false }, s1: { sold: true }, n1: { sold: false } };
  assert.deepEqual(diarySaleList(visits, details).map(v => v.id), ["s1", "s2", "s3", "x1"]);
  assert.equal(diaryIsSale({ title: "López" }), null);
  assert.equal(diaryIsSale({ title: "López" }, { sold: false }), false);
  assert.equal(diaryIsSale({ title: "No venta" }, { sold: true }), true);
  assert.deepEqual(diarySaleList(visits.filter(v => v.title === "No venta"), {}), []);
});

test("smart diary solo ventas: la pantalla usa la lista de ventas, estado vacío claro y no abre una no venta recién guardada", async () => {
  const jsx = await source("TourVisits.jsx");
  assert.match(jsx, /sales\.map\(visit => <DiaryNoteCard/);
  assert.doesNotMatch(jsx, /completed\.map\(visit => <DiaryNoteCard/);
  assert.match(jsx, /Aún no tienes ventas registradas/);
  assert.match(jsx, /visit\.sold === false\) \{ setSavedNotice/);
  assert.match(jsx, /visitId && openedSale === true && <TourVisitDetail/);
  // El formulario conserva «No venta».
  assert.match(jsx, /\["no", "No venta"\]/);
});

test("smart diary solo ventas: montos con centavos en la tarjeta llevan 2 decimales", () => {
  const card = diaryNoteCard({ title: "Venta", event_date: "2026-12-23" }, { sold: true, diary_answers: { form: "bifurcado", volume_usd: 18750.5 } });
  assert.equal(card.headline, "$18,750.50 USD");
});
