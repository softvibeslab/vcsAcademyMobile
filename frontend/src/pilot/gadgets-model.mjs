// Panel de gadgets del Home (Roger, 15-dic-2026): sustituye al embudo de ventas.
// Un gadget por función real de la app; el usuario los acomoda y algunos se abren según el nivel de acceso.
// Lógica pura (se prueba con node --test). El servidor sigue decidiendo el acceso real a cada pantalla.
import { itemAccess } from "./access-model.mjs";

export const TIERS = Object.freeze(["visitante", "gratis", "premium", "staff"]);
const RANK = { visitante: 0, publico: 0, gratis: 1, premium: 2, staff: 3 };
const STAFF_ROLES = ["admin", "manager", "to_manager", "trainer", "coach"];

/**
 * Gadgets = funciones que existen hoy en la app (navegación, Bóveda y rutas de App.jsx).
 * requires: nivel mínimo propuesto. catalog: elemento del catálogo del servidor cuyo nivel manda si existe.
 * staffOnly: solo aparece para staff con ese permiso.
 */
export const GADGETS = Object.freeze([
  { id: "goalsheet", title: "Smart Goal Sheet", href: "#goalsheet", icon: "Target", requires: "gratis", catalog: "function:goalsheet" },
  { id: "agenda", title: "Agenda", href: "#agenda", icon: "CalendarDays", requires: "gratis" },
  { id: "coach", title: "AI Coach", href: "#coach", icon: "Bot", requires: "publico", catalog: "function:coach" },
  { id: "roleplay", title: "Roleplay", href: "#roleplay", icon: "Drama", requires: "premium" },
  { id: "roadmap", title: "Roadmap", href: "#roadmap", icon: "Route", requires: "publico" },
  { id: "courses", title: "Cursos", href: "#courses", icon: "GraduationCap", requires: "publico" },
  { id: "diary", title: "Smart Diary", href: "#diary", icon: "MessageSquareText", requires: "gratis" },
  { id: "notebook", title: "Smart Notebook", href: "#notebook", icon: "NotebookPen", requires: "gratis", catalog: "function:notebook" },
  { id: "calculators", title: "Calculadoras", href: "#calculators", icon: "Calculator", requires: "publico", catalog: "function:calculators" },
  { id: "pitchbook", title: "Pitch book", href: "#resources/guides", icon: "BookOpen", requires: "gratis" },
  { id: "scripts", title: "Guiones", href: "#resources/scripts", icon: "ScrollText", requires: "gratis" },
  { id: "audio", title: "Audio vault", href: "#resources/audio", icon: "Headphones", requires: "gratis" },
  { id: "feedback", title: "Evaluaciones", href: "#feedback", icon: "ClipboardCheck", requires: "gratis" },
  { id: "vault", title: "Bóveda", href: "#vault", icon: "LayoutGrid", requires: "publico" },
  { id: "team", title: "Equipo", href: "#team", icon: "Users", requires: "staff", staffOnly: "manage" },
  { id: "admin", title: "Administración", href: "#admin", icon: "ShieldCheck", requires: "staff", staffOnly: "admin" },
  { id: "cms", title: "CMS de cursos", href: "#cms", icon: "Library", requires: "staff", staffOnly: "cms" },
]);

export const DEFAULT_ORDER = Object.freeze(GADGETS.map((g) => g.id));

/** Nivel de acceso de quien mira: visitante, gratis, premium o staff (misma regla que el servidor). */
export function tierOf(user, { visitor = false } = {}) {
  if (visitor || !user) return "visitante";
  if (TIERS.includes(user.tier)) return user.tier;
  const roles = user.roles || [];
  if (roles.some((r) => STAFF_ROLES.includes(r))) return "staff";
  if (user.plan === "premium") {
    const today = new Date().toISOString().slice(0, 10);
    if (!user.plan_expires_at || String(user.plan_expires_at).slice(0, 10) >= today) return "premium";
  }
  return "gratis";
}

/** ¿Qué gadgets ve esta persona? Los de staff solo si tiene ese permiso. */
export function visibleGadgets(user, { visitor = false, canManage = false, cmsEdit = false } = {}) {
  const roles = user?.roles || [];
  return GADGETS.filter((g) => {
    if (!g.staffOnly) return true;
    if (visitor || !user) return false;
    if (g.staffOnly === "manage") return Boolean(canManage);
    if (g.staffOnly === "admin") return roles.includes("admin");
    if (g.staffOnly === "cms") return Boolean(cmsEdit);
    return false;
  });
}

/**
 * Estado de acceso de un gadget: { locked, level } con level = nivel que lo abre.
 * Usa el catálogo del servidor cuando el gadget tiene elemento; si no, el nivel propuesto.
 */
export function gadgetAccess(gadget, tier, catalog) {
  let level = gadget.requires;
  if (gadget.catalog && catalog?.items) {
    const decision = itemAccess(catalog, gadget.catalog);
    if (decision.kind === "hidden") return { locked: tier !== "staff", level: "premium", hidden: true };
    if (decision.kind === "plan") return { locked: true, level: decision.level || level };
    const item = catalog.items.find((i) => i.id === gadget.catalog);
    if (item?.level) level = item.level;
    return { locked: false, level };
  }
  if (tier === "staff") return { locked: false, level };
  return { locked: RANK[tier] < RANK[level], level };
}

/** Etiqueta del candado. */
export function lockLabel(level, tier) {
  if (level === "premium") return "Premium";
  if (tier === "visitante") return "Crea tu cuenta gratis";
  return "Gratis";
}

export const ORDER_PREFIX = "sa.pilot.gadgets.order.";
export function orderKey(userId) {
  return ORDER_PREFIX + (userId || "visitor");
}

/** Orden guardado, completado con los gadgets nuevos y sin los que ya no existen o no se ven. */
export function normalizeOrder(saved, ids) {
  const wanted = new Set(ids);
  const out = [];
  for (const id of Array.isArray(saved) ? saved : []) if (wanted.has(id) && !out.includes(id)) out.push(id);
  for (const id of ids) if (!out.includes(id)) out.push(id);
  return out;
}

export function readOrder(storage, userId, ids) {
  let saved = null;
  try {
    saved = JSON.parse(storage?.getItem(orderKey(userId)) || "null");
  } catch {
    saved = null;
  }
  return normalizeOrder(saved, ids);
}

export function saveOrder(storage, userId, order) {
  try {
    storage?.setItem(orderKey(userId), JSON.stringify(order));
  } catch {
    // Sin almacenamiento: el orden dura mientras la página esté abierta.
  }
  return order;
}

export function resetOrder(storage, userId, ids) {
  try {
    storage?.removeItem(orderKey(userId));
  } catch {}
  return normalizeOrder(null, ids);
}

/** Mueve un gadget a otra posición (arrastrar) o un lugar arriba/abajo (flechas). */
export function moveItem(order, from, to) {
  if (from < 0 || from >= order.length) return order;
  const target = Math.max(0, Math.min(order.length - 1, to));
  if (target === from) return order;
  const next = order.slice();
  const [item] = next.splice(from, 1);
  next.splice(target, 0, item);
  return next;
}
