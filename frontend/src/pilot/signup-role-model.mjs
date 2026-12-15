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
