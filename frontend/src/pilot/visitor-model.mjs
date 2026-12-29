// Modo visitante de la versión B: se entra a la app sin cuenta después de elegir perfil.
// Lógica pura (se prueba con node --test). No hay sesión: solo se usan endpoints públicos.

/** Marca en sessionStorage de que esta pestaña entró como visitante (sobrevive a recargar). */
export const VISITOR_KEY = "sa.pilot.visitor";

/**
 * CTA del visitante cuando algo pide cuenta o licencia. Por ahora lleva a #access/login
 * (Roger dirá después a dónde). Cambiar solo aquí: etiqueta y destino.
 */
export const VISITOR_CTA = Object.freeze({ label: "Iniciar sesión", view: "login", hash: "#access/login" });

/**
 * Botón suelto arriba de las pantallas del visitante (sustituye al aviso «Modo vista · visitante»).
 * Roger pidió «Regístrate» (15-dic-2026). Por ahora lleva al mismo destino que VISITOR_CTA (#access/login,
 * donde «Continuar con Google» crea la cuenta). Cambiar aquí etiqueta y destino.
 */
export const VISITOR_TOP_CTA = Object.freeze({ label: "Regístrate", view: VISITOR_CTA.view, hash: VISITOR_CTA.hash });

/** A dónde llega el visitante después de «Continuar» en el perfil. */
export const VISITOR_LANDING = "home";

export const VISITOR_COPY = Object.freeze({
  bannerTitle: "Modo vista · visitante",
  bannerBody: "Estás explorando sin cuenta. Puedes ver el contenido público; para guardar datos o abrir lo demás, inicia sesión.",
  lockedAccountTitle: "Este contenido se abre con tu cuenta.",
  lockedAccountBody: "Inicia sesión para verlo. Si todavía no tienes cuenta, puedes entrar con Google.",
  lockedLicenseTitle: "Este contenido requiere licencia activa.",
  lockedLicenseBody: "Inicia sesión con tu cuenta y activa tu licencia para abrirlo.",
});

export function readVisitor(storage) {
  try {
    return storage?.getItem(VISITOR_KEY) === "1";
  } catch {
    return false;
  }
}

export function rememberVisitor(storage, on) {
  try {
    if (on) storage?.setItem(VISITOR_KEY, "1");
    else storage?.removeItem(VISITOR_KEY);
  } catch {
    // Sin almacenamiento: el modo visitante vive solo mientras la página esté abierta.
  }
  return Boolean(on);
}

/** ¿Arranca en modo visitante? Nunca si hay sesión guardada. */
export function initialVisitor({ token, hash, stored, coursesGuest }) {
  if (token) return false;
  if (coursesGuest) return true;
  return Boolean(stored) && !String(hash || "").startsWith("#access/");
}
