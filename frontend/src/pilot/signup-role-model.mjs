import { ACCOUNT_REQUIRED } from "./license-model.mjs";
// Perfil que el visitante elige antes de registrarse (representante o gerente/coach).
// El backend (/api/auth/register y Google) no recibe rol: toda cuenta nueva nace como sales_rep.
// Por eso el perfil es solo una preferencia local (localStorage) que se muestra en el registro.
export const SIGNUP_ROLE_KEY = "sa.pilot.signupRole";

export const SIGNUP_ROLES = Object.freeze([
  Object.freeze({ id: "sales_rep", label: "Representante de ventas", short: "Representante", description: "Entrena y lleva tu método a cada conversación." }),
  Object.freeze({ id: "manager", label: "Gerente o coach", short: "Gerente o coach", description: "Acompaña y desarrolla a tu equipo." }),
]);

export const DEFAULT_SIGNUP_ROLE = "sales_rep";

export function normalizeSignupRole(value) {
  return SIGNUP_ROLES.some((item) => item.id === value) ? value : DEFAULT_SIGNUP_ROLE;
}

export function readSignupRole(storage) {
  try {
    return normalizeSignupRole(storage?.getItem(SIGNUP_ROLE_KEY));
  } catch {
    return DEFAULT_SIGNUP_ROLE;
  }
}

export function rememberSignupRole(storage, role) {
  const next = normalizeSignupRole(role);
  try {
    storage?.setItem(SIGNUP_ROLE_KEY, next);
  } catch {
    // Sin almacenamiento (modo privado): el perfil vive solo en memoria.
  }
  return next;
}

export function signupRoleInfo(role) {
  return SIGNUP_ROLES.find((item) => item.id === normalizeSignupRole(role));
}

// Pantalla «Crea tu cuenta gratis» (#access/register). Roger pidió quitarla POR AHORA
// (15-dic-2026) y dirá después dónde ponerla: el componente RegisterForm se conserva intacto.
// Con false, después del perfil se va a #access/login (que ya entra o crea la cuenta con Google),
// ningún botón lleva al registro y quien abra #access/register directo cae en #access/login.
// Para volver a mostrarla basta con poner true.
// 16-dic-2026: vuelve a mostrarse como lead magnet (registro con correo + WhatsApp).
// 21-dic-2026: sigue la bandera ACCOUNT_REQUIRED (license-model.mjs): apagada = no se pide cuenta.
export const SHOW_REGISTER_SCREEN = ACCOUNT_REQUIRED;

/** Vista que sigue después de elegir perfil. */
export const AFTER_PROFILE_VIEW = SHOW_REGISTER_SCREEN ? "register" : "login";

/** Vista de acceso pedida (hash, entrada desde invitado…): el registro oculto se convierte en inicio de sesión. */
export function resolveAccessView(view, showRegister = SHOW_REGISTER_SCREEN) {
  return view === "register" && !showRegister ? "login" : view;
}

// Después del perfil, ni crear cuenta ni iniciar sesión (Roger, 15-dic-2026: «vamos a quitar la 4a
// y la 4b por ahora, más tarde la acomodo»). Con true, «Continuar» en el perfil entra directo a la app
// como VISITANTE (sin sesión), en modo vista. La pantalla #access/login sigue existiendo fuera del
// flujo principal (enlace «Inicia sesión» de la portada y CTA del visitante).
// 16-dic-2026: el lead magnet pide correo y WhatsApp, así que después del perfil se va al registro.
// 21-dic-2026: con ACCOUNT_REQUIRED apagado, «Continuar» en el perfil entra directo a la app (sesión de invitado abierta por el front).
export const SKIP_AUTH_AFTER_PROFILE = !ACCOUNT_REQUIRED;
