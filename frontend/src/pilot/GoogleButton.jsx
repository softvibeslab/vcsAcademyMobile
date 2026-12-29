// «Continuar con Google» para Sales Academy V1. Mismo flujo que el piloto A:
// el servidor publica el Client ID (GOOGLE_CLIENT_ID), cada intento usa un nonce
// de un solo uso y el servidor entrega el mismo token Bearer que la contraseña.
// Sin Client ID no se pinta nada.
import React, { useEffect, useRef, useState } from "react";
import { ErrorBox } from "./ui";
import { googleErrorMessage, googleLoginBody } from "./google-model.mjs";

// Google Identity Services se carga desde Google; no se puede autoalojar.
const GIS_SRC = "https://accounts.google.com/gsi/client";
let gisPromise = null;

function loadGis() {
  if (window.google?.accounts?.id) return Promise.resolve(window.google);
  if (!gisPromise)
    gisPromise = new Promise((resolve, reject) => {
      const unavailable = () => Object.assign(Error("google_unavailable"), { code: "google_unavailable" });
      const script = document.createElement("script");
      script.src = GIS_SRC;
      script.async = true;
      script.defer = true;
      script.onload = () => (window.google?.accounts?.id ? resolve(window.google) : reject(unavailable()));
      script.onerror = () => {
        gisPromise = null;
        script.remove();
        reject(unavailable());
      };
      document.head.appendChild(script);
    });
  return gisPromise;
}

/**
 * @param api          cliente de App (lanza Error con `code` y `status`).
 * @param onSession    recibe { token, user, created } al entrar.
 * @param acceptPrivacy consentimiento para crear cuenta nueva si el correo no existe.
 * @param text         "continue_with" (acceso) o "signup_with" (registro).
 */
export default function GoogleButton({ api, onSession, acceptPrivacy = false, text = "continue_with", note }) {
  const box = useRef(null),
    consent = useRef(acceptPrivacy),
    [clientId, setClientId] = useState(null),
    [attempt, setAttempt] = useState(0),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(null);
  consent.current = acceptPrivacy;

  useEffect(() => {
    let live = true;
    api("/api/auth/config")
      .then((data) => live && setClientId(data.googleClientId || null))
      .catch(() => live && setClientId(null));
    return () => {
      live = false;
    };
  }, [api]);

  useEffect(() => {
    if (!clientId) return undefined;
    let live = true;
    (async () => {
      try {
        const [google, { nonce }] = await Promise.all([loadGis(), api("/api/auth/google/nonce")]);
        if (!live || !box.current) return;
        google.accounts.id.initialize({
          client_id: clientId,
          nonce,
          auto_select: false,
          cancel_on_tap_outside: true,
          callback: async ({ credential }) => {
            if (!live) return;
            setBusy(true);
            setError(null);
            try {
              const data = await api("/api/auth/google", { method: "POST", body: googleLoginBody(credential, nonce, consent.current) });
              onSession(data);
            } catch (e) {
              if (live) {
                setError(googleErrorMessage(e));
                setAttempt((n) => n + 1); // el nonce ya se gastó: se prepara otro
              }
            } finally {
              if (live) setBusy(false);
            }
          },
        });
        box.current.innerHTML = "";
        google.accounts.id.renderButton(box.current, {
          type: "standard",
          theme: "outline",
          size: "large",
          shape: "pill",
          text,
          logo_alignment: "center",
          locale: "es-419",
          width: Math.min(400, Math.max(200, box.current.offsetWidth || 320)),
        });
      } catch (e) {
        if (live) setError(googleErrorMessage(e));
      }
    })();
    return () => {
      live = false;
    };
  }, [api, clientId, attempt, text]);

  if (!clientId) return null;
  return (
    <div className="pilot-google" aria-busy={busy}>
      <div className="pilot-google-divider">
        <span>o</span>
      </div>
      <div ref={box} className="pilot-google-button" />
      {note && <p className="pilot-google-note">{note}</p>}
      <ErrorBox error={error} />
    </div>
  );
}
