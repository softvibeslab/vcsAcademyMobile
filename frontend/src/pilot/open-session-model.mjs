// Entrada abierta SIN crear cuenta ni iniciar sesión (Roger, 21-dic-2026: «por ahora no solicitemos crear cuentas
// o requerir licencia»). Controlada por ACCOUNT_REQUIRED en license-model.mjs.
//
// El servidor exige sesión en casi todo (tablero, Goal Sheet, Smart Diary, Coach con historial, roleplay…): solo
// /api/smart-agent/public-chat y /api/public/* son anónimos. Para abrir TODA la app sin pedirle nada al usuario,
// el front abre en silencio una cuenta de invitado anónima (plan gratis, sin nombre, correo ni WhatsApp reales):
// correo aleatorio @invitado.salesacademy.invalid y contraseña aleatoria guardados SOLO en este navegador.
// Así el usuario sigue en el mismo espacio al volver; si el servidor no responde, se cae al modo visitante de siempre.
// Lógica pura (se prueba con node --test).

export const OPEN_ACCOUNT_KEY = "sa.pilot.openAccount.v1";
export const OPEN_ACCOUNT_DOMAIN = "invitado.salesacademy.invalid";
export const OPEN_ACCOUNT_NAME = "Invitado";

function randomHex(bytes, random) {
  const out = new Uint8Array(bytes);
  (random || ((a) => crypto.getRandomValues(a)))(out);
  return [...out].map((n) => n.toString(16).padStart(2, "0")).join("");
}

export function newOpenCredentials(random) {
  return { email: "invitado-" + randomHex(8, random) + "@" + OPEN_ACCOUNT_DOMAIN, password: randomHex(16, random) };
}

export function readOpenCredentials(storage) {
  try {
    const raw = JSON.parse(storage?.getItem(OPEN_ACCOUNT_KEY) || "null");
    return raw && typeof raw.email === "string" && typeof raw.password === "string" ? { email: raw.email, password: raw.password } : null;
  } catch {
    return null;
  }
}

export function saveOpenCredentials(storage, creds) {
  try {
    storage?.setItem(OPEN_ACCOUNT_KEY, JSON.stringify(creds));
    return true;
  } catch {
    return false;
  }
}

/** ¿Esta cuenta es una cuenta de invitado anónima abierta por el front? */
export function isOpenAccount(user) {
  return typeof user?.email === "string" && user.email.endsWith("@" + OPEN_ACCOUNT_DOMAIN);
}

/**
 * ¿Hay que abrir la sesión de invitado sola? Solo con ACCOUNT_REQUIRED apagado, sin sesión, fuera del acceso (#access),
 * del CMS y de la portada, y sin un intento fallido previo en esta pestaña.
 */
export function shouldAutoOpenSession({ accountRequired, token, route, cover, failed }) {
  if (accountRequired || token || failed || cover) return false;
  const page = String(route || "home").split("/")[0];
  return page !== "access" && page !== "cms";
}

/**
 * Abre (o recupera) la cuenta de invitado y devuelve el token de sesión. api(path, options) es la api sin sesión de la app
 * (devuelve data o lanza). Reutiliza la cuenta guardada; si el servidor ya no la reconoce, abre otra nueva.
 */
export async function openGuestSession(api, storage, random) {
  const saved = readOpenCredentials(storage);
  if (saved) {
    try {
      const data = await api("/api/auth/login", { method: "POST", body: JSON.stringify(saved) });
      if (data?.token) return { token: data.token, created: false };
    } catch (error) {
      // Sin red o servidor caído: no se abre otra cuenta; se reintenta después.
      if (!error?.status || error.status >= 500 || error.status === 429) throw error;
    }
  }
  const creds = newOpenCredentials(random);
  const data = await api("/api/auth/register", {
    method: "POST",
    body: JSON.stringify({ display_name: OPEN_ACCOUNT_NAME, email: creds.email, password: creds.password, accept_privacy: true }),
  });
  if (!data?.token) throw Object.assign(Error("El servidor no devolvió sesión."), { status: 502 });
  saveOpenCredentials(storage, creds);
  return { token: data.token, created: true };
}
