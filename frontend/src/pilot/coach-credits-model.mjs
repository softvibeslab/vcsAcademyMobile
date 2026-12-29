// AI Coach: créditos gratis de inicio y luego se venden (Roger, 16-dic-2026).
// Usuarios con licencia o del equipo (staff): ilimitado.
// Persistencia: el contador vive en localStorage por usuario (solo en este navegador) mientras el API
// no tenga un contador en el servidor. Si el API expone /api/me/coach-credits, se usa ese valor.
import { hasActiveLicense, LICENSE_GATES_ENABLED } from "./license-model.mjs";

/** Mensajes gratis que se regalan al empezar. Cambiar solo aquí. */
export const COACH_FREE_CREDITS = 20;

export const coachCreditsKey = (userId) => "sa.pilot.coachCredits." + userId;

// Con LICENSE_GATES_ENABLED = false el Coach es ilimitado para todos (no hay contador ni muro).
export function isUnlimitedCoach(user, enabled = LICENSE_GATES_ENABLED) {
  return !enabled || hasActiveLicense(user);
}

export function readUsed(storage, userId) {
  try {
    const n = Number.parseInt(storage?.getItem(coachCreditsKey(userId)) || "0", 10);
    return Number.isFinite(n) && n > 0 ? n : 0;
  } catch {
    return 0;
  }
}

export function writeUsed(storage, userId, used) {
  try {
    storage?.setItem(coachCreditsKey(userId), String(Math.max(0, used)));
  } catch {
    // Sin almacenamiento: el contador solo dura mientras la página esté abierta.
  }
}

/** Estado del contador. used = mensajes ya respondidos por el Coach. */
export function coachCreditsState(user, used, total = COACH_FREE_CREDITS, enabled = LICENSE_GATES_ENABLED) {
  if (!enabled) return { unlimited: true, hidden: true, total, used: 0, remaining: Infinity, exhausted: false, label: "" };
  if (isUnlimitedCoach(user, enabled)) return { unlimited: true, total, used: 0, remaining: Infinity, exhausted: false, label: "Mensajes ilimitados con tu licencia" };
  const safeUsed = Math.max(0, Math.min(total, Number(used) || 0));
  const remaining = Math.max(0, total - safeUsed);
  return {
    unlimited: false,
    total,
    used: safeUsed,
    remaining,
    exhausted: remaining === 0,
    label: remaining === 0 ? "Se acabaron tus mensajes gratis" : remaining === 1 ? "Te queda 1 mensaje gratis" : "Te quedan " + remaining + " mensajes gratis",
  };
}

/** Suma un mensaje usado (solo cuentas gratis). Devuelve el nuevo used. */
export function consumeCredit(storage, userId, user, enabled = LICENSE_GATES_ENABLED) {
  if (isUnlimitedCoach(user, enabled)) return readUsed(storage, userId);
  const next = readUsed(storage, userId) + 1;
  writeUsed(storage, userId, next);
  return next;
}

export const COACH_UPSELL_COPY = Object.freeze({
  title: "Usaste tus " + COACH_FREE_CREDITS + " mensajes gratis con el AI Coach",
  body: "Tus metas y tus métricas siguen siendo gratis. Para seguir conversando con el Coach, consigue más mensajes o activa tu licencia.",
  buy: "Comprar más",
  license: "Activar licencia",
});
