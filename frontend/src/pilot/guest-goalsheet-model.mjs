// Goal Sheet sin registro (Roger, 17-dic-2026: «Vamos a dejar que el usuario entre al goal sheet sin que tenga registro»).
// El visitante captura sus tours en este navegador (localStorage). Al crear cuenta o iniciar sesión,
// los tours se suben a su cuenta sin borrar ni pisar lo que la cuenta ya tenía en el servidor.
// Lógica pura (se prueba con node --test).

import { goalPayload, localDate } from "./model.mjs";
import { newRequestId } from "./goalsheet-model.mjs";
import { LICENSE_GATES_ENABLED } from "./license-model.mjs";

/** Texto del aviso: con la licencia desactivada no promete mensajes gratis (el Coach es libre). */
export function guestBannerBody(enabled = LICENSE_GATES_ENABLED) {
  return enabled ? GUEST_GOALSHEET_COPY.bannerBody : GUEST_GOALSHEET_COPY.bannerBodyOpen;
}

/** Tours y borrador del invitado en localStorage. */
export const GUEST_GOALSHEET_KEY = "sa.pilot.guestGoalsheet.v1";
/** Marca en sessionStorage: esta pestaña entró al Goal Sheet como invitado. */
export const GUEST_GOALSHEET_MODE_KEY = "sa.pilot.guestGoalsheetMode";
/** Ruta del Goal Sheet para invitados. */
export const GUEST_GOALSHEET_HASH = "#goalsheet";
export const DAILY_CAP = 30;

export const GUEST_GOALSHEET_COPY = Object.freeze({
  coverCta: "Probar el Goal Sheet sin registro",
  coverNote: "Gratis y sin cuenta. Se guarda en este navegador.",
  accessCta: "Usar el Goal Sheet sin registrarme",
  bannerTitle: "Estás usando el Goal Sheet sin cuenta",
  bannerBody: "Tus tours se guardan solo en este navegador. Crea tu cuenta gratis con tu correo y WhatsApp para guardarlos en la nube, ver Mis métricas y recibir 20 mensajes gratis del AI Coach.",
  bannerBodyOpen: "Tus tours se guardan solo en este navegador. Crea tu cuenta gratis con tu correo y WhatsApp para guardarlos en la nube, ver Mis métricas y usar el AI Coach.",
  bannerRegister: "Crear cuenta gratis",
  bannerLogin: "Ya tengo cuenta",
  savedLocal: "Tour guardado en este navegador.",
  gateTitle: "Esta sección se abre con tu cuenta",
  gateBody: "Lo que capturaste en el Goal Sheet sigue guardado en este navegador. Crea tu cuenta gratis y lo pasamos a tu cuenta.",
  gateBack: "Volver al Goal Sheet",
});

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** ¿Es una ruta del Goal Sheet (#goalsheet, #goalsheet/AAAA-MM-DD/…, #goalsheet/ponerse-al-dia)? */
export function isGoalsheetRoute(hashOrRoute) {
  const route = String(hashOrRoute || "").replace(/^#/, "");
  return /^goalsheet(?:\/|$)/.test(route);
}

function emptyState() {
  return { entries: [], draft: null, seq: 0 };
}

export function readGuestState(storage) {
  try {
    const raw = JSON.parse(storage?.getItem(GUEST_GOALSHEET_KEY) || "null");
    if (!raw || typeof raw !== "object") return emptyState();
    const entries = Array.isArray(raw.entries) ? raw.entries.filter((e) => e && typeof e.id === "string" && DATE_RE.test(e.date || "")) : [];
    return { entries, draft: raw.draft && typeof raw.draft === "object" ? raw.draft : null, seq: Number(raw.seq) || entries.length };
  } catch {
    return emptyState();
  }
}

export function writeGuestState(storage, state) {
  try {
    storage?.setItem(GUEST_GOALSHEET_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function readGuestEntries(storage) {
  return sortEntries(readGuestState(storage).entries);
}

export function hasGuestGoalsheetData(storage) {
  const state = readGuestState(storage);
  return state.entries.length > 0 || Boolean(state.draft && draftHasContent(state.draft));
}

export function sortEntries(entries) {
  return [...entries].sort((a, b) => (a.date === b.date ? (a.seq || 0) - (b.seq || 0) : a.date < b.date ? 1 : -1));
}

function fail(message, extra = {}) {
  return Object.assign(Error(message), extra);
}

function validDate(value, today) {
  if (typeof value !== "string" || !DATE_RE.test(value) || Number.isNaN(new Date(value + "T12:00:00").getTime())) throw fail("La fecha no es válida.");
  if (value > today) throw fail("No puedes registrar una fecha futura.");
  return value;
}

/** Normaliza un tour igual que el servidor (goalPayload valida fecha, volumen y ventas). */
export function normalizeGuestEntry(input, today = localDate()) {
  const payload = goalPayload({ ...input, id: null, request_id: null });
  validDate(payload.date, today);
  if (!["qualified", "close_today", "not_qualified", "no_tour"].includes(payload.tour_outcome)) throw fail("El tipo de tour no es válido.");
  delete payload.id;
  return payload;
}

function assertRoom(entries, date, outcome, ignoreId = null) {
  const rows = entries.filter((e) => e.date === date && e.id !== ignoreId);
  if (outcome === "no_tour" && rows.length) throw fail("Sin tour solo puede usarse cuando ese día no tiene otros tours.");
  const blocker = rows.find((e) => e.tour_outcome === "no_tour");
  if (blocker) throw fail("Este día está marcado como Sin tour. Quítalo para registrar un tour.", { code: "day_marked_no_tour", entry_id: blocker.id, status: 409 });
  if (rows.length >= DAILY_CAP) throw fail("Este día ya tiene 30 tours. Elimina uno para registrar otro.");
}

function nextSeq(state, date) {
  return state.entries.filter((e) => e.date === date).reduce((max, e) => Math.max(max, e.seq || 0), 0) + 1;
}

function newGuestId() {
  return "guest_" + newRequestId().replace(/[^A-Za-z0-9_-]/g, "").slice(0, 40);
}

/** Crea un tour del invitado. Mismo request_id = mismo tour (reintento seguro). */
export function guestCreate(storage, input, today = localDate()) {
  const state = readGuestState(storage);
  const data = normalizeGuestEntry(input, today);
  const requestId = typeof input?.request_id === "string" && input.request_id ? input.request_id : null;
  if (requestId) {
    const existing = state.entries.find((e) => e.request_id === requestId);
    if (existing) return existing;
  }
  assertRoom(state.entries, data.date, data.tour_outcome);
  const entry = { ...data, id: newGuestId(), seq: nextSeq(state, data.date), request_id: requestId || newRequestId(), updated_at: new Date().toISOString() };
  state.entries.push(entry);
  writeGuestState(storage, state);
  return entry;
}

export function guestUpdate(storage, id, input, today = localDate()) {
  const state = readGuestState(storage);
  const index = state.entries.findIndex((e) => e.id === id);
  if (index < 0) throw fail("Ese tour ya no existe en este navegador.", { status: 404 });
  const data = normalizeGuestEntry(input, today);
  const previous = state.entries[index];
  assertRoom(state.entries, data.date, data.tour_outcome, id);
  const entry = { ...previous, ...data, id, seq: previous.date === data.date ? previous.seq : nextSeq(state, data.date), updated_at: new Date().toISOString() };
  state.entries[index] = entry;
  writeGuestState(storage, state);
  return entry;
}

export function guestDelete(storage, id) {
  const state = readGuestState(storage);
  const found = state.entries.find((e) => e.id === id);
  if (!found) throw fail("Ese tour ya no existe en este navegador.", { status: 404 });
  state.entries = state.entries.filter((e) => e.id !== id);
  writeGuestState(storage, state);
  return found;
}

/** «Ponerte al día» del invitado: agrega varios tours. */
export function guestBatch(storage, entries, today = localDate()) {
  if (!Array.isArray(entries) || !entries.length) throw fail("Agrega al menos un tour.");
  const saved = [];
  for (const item of entries) saved.push(guestCreate(storage, item, today));
  return saved;
}

/**
 * API local con la misma forma que usa GoalSheet/CatchUp (devuelve { entry } / { entries }).
 * Solo atiende rutas del Goal Sheet; cualquier otra ruta falla sin tocar la red.
 */
export function createGuestGoalsheetApi(storage, today = () => localDate()) {
  return async (path, options = {}) => {
    const method = String(options.method || "GET").toUpperCase();
    const body = options.body ? JSON.parse(options.body) : {};
    const clean = String(path || "").split("?")[0];
    if (clean === "/api/goalsheet/history" && method === "GET") return { entries: readGuestEntries(storage) };
    if (clean === "/api/goalsheet" && method === "POST") return { entry: guestCreate(storage, body, today()) };
    if (clean === "/api/goalsheet/batch" && method === "POST") return { entries: guestBatch(storage, body.entries, today()) };
    const one = clean.match(/^\/api\/goalsheet\/([^/]+)$/);
    if (one && method === "PATCH") return { entry: guestUpdate(storage, decodeURIComponent(one[1]), body, today()) };
    if (one && method === "DELETE") return { entry: guestDelete(storage, decodeURIComponent(one[1])) };
    throw fail("Esta sección se abre con tu cuenta.", { status: 401 });
  };
}

// ——— Borrador: lo que el invitado escribió y todavía no guardó ———

const DRAFT_FIELDS = ["tour_outcome", "sales_outcome", "sales_volume", "channel", "manager_to_name", "no_sale_reason", "notes"];

export function draftHasContent(draft) {
  const form = draft?.form;
  if (!form) return false;
  return Boolean(
    (form.notes || "").trim() ||
      (form.no_sale_reason || "").trim() ||
      (form.manager_to_name || "").trim() ||
      form.channel ||
      form.sales_outcome === "sold" ||
      (draft.followNote || "").trim() ||
      (Array.isArray(form.follow_ups) && form.follow_ups.length),
  );
}

export function readGuestDraft(storage) {
  return readGuestState(storage).draft;
}

export function saveGuestDraft(storage, draft) {
  const state = readGuestState(storage);
  state.draft = draft;
  writeGuestState(storage, state);
}

export function clearGuestDraft(storage) {
  const state = readGuestState(storage);
  if (!state.draft) return;
  state.draft = null;
  writeGuestState(storage, state);
}

/** ¿El formulario es igual a su tour guardado (o está en blanco)? Entonces no hay borrador que conservar. */
export function formIsPristine(form, entries, blank) {
  const base = form?.id ? entries.find((e) => e.id === form.id) : null;
  const reference = base
    ? { ...blank, ...Object.fromEntries(DRAFT_FIELDS.map((k) => [k, base[k] ?? blank[k]])), sales_volume: base.sales_volume || 0 }
    : blank;
  return DRAFT_FIELDS.every((k) => String(form?.[k] ?? "") === String(reference?.[k] ?? "")) &&
    JSON.stringify(form?.follow_ups || []) === JSON.stringify(base?.follow_ups || []);
}

// ——— Modo invitado del Goal Sheet (sessionStorage) ———

export function readGuestGoalsheetMode(storage) {
  try {
    return storage?.getItem(GUEST_GOALSHEET_MODE_KEY) === "1";
  } catch {
    return false;
  }
}

export function rememberGuestGoalsheetMode(storage, on) {
  try {
    if (on) storage?.setItem(GUEST_GOALSHEET_MODE_KEY, "1");
    else storage?.removeItem(GUEST_GOALSHEET_MODE_KEY);
  } catch {}
  return Boolean(on);
}

/**
 * ¿Arranca en el Goal Sheet como invitado? Sin sesión y con #goalsheet… directo,
 * o si esta pestaña ya estaba en ese modo y no está en el acceso.
 */
export function initialGuestGoalsheet({ token, hash, stored }) {
  if (token) return false;
  if (isGoalsheetRoute(hash)) return true;
  return Boolean(stored) && !String(hash || "").startsWith("#access/");
}

/** Secciones que el invitado del Goal Sheet no puede abrir sin cuenta. */
export function guestGoalsheetNeedsAccount(route) {
  const page = String(route || "home").replace(/^#/, "").split("/")[0] || "home";
  return page !== "goalsheet" && page !== "access";
}

// ——— Migración al crear cuenta o iniciar sesión ———

function signature(entry) {
  return JSON.stringify([
    entry.date,
    entry.tour_outcome,
    entry.sales_outcome,
    Math.round(Number(entry.sales_volume || 0) * 100),
    entry.channel || null,
    entry.manager_to_name || null,
    entry.no_sale_reason || null,
    (entry.notes || "").trim(),
  ]);
}

function migrationRequestId(entry) {
  const base = String(entry.request_id || entry.id || newRequestId()).replace(/[^A-Za-z0-9_-]/g, "");
  return ("guest-" + base).slice(0, 80).padEnd(8, "0");
}

function serverPayload(entry) {
  return {
    date: entry.date,
    tour_outcome: entry.tour_outcome,
    sales_outcome: entry.sales_outcome,
    sales_volume: entry.sales_outcome === "sold" ? Number(entry.sales_volume || 0) : 0,
    number_of_sales: entry.sales_outcome === "sold" ? 1 : 0,
    channel: entry.channel === "agency" || entry.channel === "partners" ? entry.channel : null,
    manager_to_name: entry.manager_to_name || null,
    no_sale_reason: entry.sales_outcome === "sold" ? null : entry.no_sale_reason || null,
    notes: entry.notes || "",
    follow_ups: Array.isArray(entry.follow_ups) ? entry.follow_ups : [],
    request_id: migrationRequestId(entry),
  };
}

/**
 * Sube los tours del invitado a la cuenta. Seguro:
 * - nunca borra ni modifica tours del servidor;
 * - si la cuenta ya tiene un tour igual (misma fecha y datos), no lo duplica;
 * - respeta «Sin tour» y el tope de 30 por día del servidor (esos tours se quedan en el navegador);
 * - si falla la red o el servidor, el tour se queda en el navegador para el próximo intento.
 * api es el api autenticado de la app (devuelve data).
 */
export async function migrateGuestGoalsheet(api, storage) {
  const state = readGuestState(storage);
  const result = { uploaded: 0, duplicates: 0, kept: 0, total: state.entries.length };
  if (!state.entries.length) return result;
  let server;
  try {
    server = (await api("/api/goalsheet/history")).entries || [];
  } catch {
    result.kept = state.entries.length;
    return result;
  }
  const serverSigs = new Map();
  for (const e of server) serverSigs.set(signature(e), (serverSigs.get(signature(e)) || 0) + 1);
  const dayCount = (date) => server.filter((e) => e.date === date).length;
  const dayHasNoTour = (date) => server.some((e) => e.date === date && e.tour_outcome === "no_tour");
  const done = new Set();
  const ordered = [...state.entries].sort((a, b) => (a.date === b.date ? (a.seq || 0) - (b.seq || 0) : a.date < b.date ? -1 : 1));
  for (const entry of ordered) {
    const sig = signature(entry);
    if ((serverSigs.get(sig) || 0) > 0) {
      serverSigs.set(sig, serverSigs.get(sig) - 1);
      done.add(entry.id);
      result.duplicates += 1;
      continue;
    }
    const conflict = dayHasNoTour(entry.date) || (entry.tour_outcome === "no_tour" && dayCount(entry.date) > 0) || dayCount(entry.date) >= DAILY_CAP;
    if (conflict) {
      result.kept += 1;
      continue;
    }
    try {
      const saved = (await api("/api/goalsheet", { method: "POST", body: JSON.stringify(serverPayload(entry)) })).entry;
      if (saved) server.push(saved);
      done.add(entry.id);
      result.uploaded += 1;
    } catch (e) {
      result.kept += 1;
      if (!e?.status || e.status >= 500) break; // sin red o servidor caído: se reintenta después
    }
  }
  const fresh = readGuestState(storage);
  fresh.entries = fresh.entries.filter((e) => !done.has(e.id));
  writeGuestState(storage, fresh);
  return result;
}
