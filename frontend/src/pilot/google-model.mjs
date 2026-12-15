// Mensajes del acceso con Google (sin React, para probar con node --test).
const MESSAGES = {
  google_token_invalid: "No pudimos confirmar el acceso con Google. Inténtalo de nuevo.",
  access_not_available: "Esta cuenta no puede entrar con Google. Usa tu correo y contraseña.",
  privacy_consent_required: "Acepta el aviso de privacidad para crear tu cuenta con Google.",
  login_rate_limited: "Demasiados intentos. Espera unos minutos.",
  google_login_disabled: "El acceso con Google no está habilitado.",
};

/** Mensaje en español para un error del acceso con Google; null si no hay que mostrar nada. */
export function googleErrorMessage(error) {
  if (!error) return null;
  // Si el script de Google no carga, el botón simplemente no aparece: queda el acceso con correo.
  if (error.code === "google_unavailable") return null;
  return MESSAGES[error.code] || error.message || MESSAGES.google_token_invalid;
}

/** Cuerpo de POST /api/auth/google. El consentimiento solo cuenta si la cuenta es nueva. */
export function googleLoginBody(credential, nonce, acceptPrivacy) {
  return JSON.stringify({ credential, nonce, accept_privacy: acceptPrivacy === true });
}
