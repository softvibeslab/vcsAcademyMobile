import React, { useEffect, useRef, useState } from "react";
import { api } from "./api.mjs";
import { useApp, useT } from "./ui.jsx";

// Google Identity Services must be loaded from Google; self-hosting is not supported.
const GIS_SRC = "https://accounts.google.com/gsi/client";
let gisPromise = null;

function loadGis() {
  if (window.google?.accounts?.id) return Promise.resolve(window.google);
  if (!gisPromise)
    gisPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = GIS_SRC;
      script.async = true;
      script.defer = true;
      script.onload = () =>
        window.google?.accounts?.id
          ? resolve(window.google)
          : reject(Object.assign(new Error("google_unavailable"), { code: "google_unavailable" }));
      script.onerror = () => {
        gisPromise = null;
        script.remove();
        reject(Object.assign(new Error("google_unavailable"), { code: "google_unavailable" }));
      };
      document.head.appendChild(script);
    });
  return gisPromise;
}

/**
 * "Continue with Google" for the private pilot. Renders nothing unless the server
 * publishes a client ID (GOOGLE_CLIENT_ID). Each attempt uses a fresh single-use nonce.
 */
export default function GoogleButton({ onSession, onError, onStart }) {
  const { locale } = useApp(),
    t = useT(),
    box = useRef(null),
    [clientId, setClientId] = useState(null),
    [attempt, setAttempt] = useState(0),
    [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    api("/api/auth/config")
      .then((data) => live && setClientId(data.googleClientId || null))
      .catch(() => live && setClientId(null));
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    if (!clientId) return undefined;
    let live = true;
    (async () => {
      try {
        const [google, { nonce }] = await Promise.all([
          loadGis(),
          api("/api/auth/google/nonce"),
        ]);
        if (!live || !box.current) return;
        google.accounts.id.initialize({
          client_id: clientId,
          nonce,
          auto_select: false,
          cancel_on_tap_outside: true,
          callback: async ({ credential }) => {
            if (!live) return;
            setBusy(true);
            onStart?.();
            try {
              const data = await api("/api/auth/google", {
                method: "POST",
                body: { credential, nonce },
              });
              onSession(data);
            } catch (error) {
              onError?.(error);
              if (live) setAttempt((n) => n + 1); // the nonce was spent; prepare a new one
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
          text: "continue_with",
          logo_alignment: "center",
          locale: locale === "es" ? "es-419" : "en",
          width: Math.min(400, Math.max(200, box.current.offsetWidth || 320)),
        });
      } catch (error) {
        if (live) onError?.(error);
      }
    })();
    return () => {
      live = false;
    };
  }, [clientId, locale, attempt]);

  if (!clientId) return null;
  return (
    <div className="v-google" aria-busy={busy}>
      <div className="v-google-divider">
        <span>{t("or", "o")}</span>
      </div>
      <div ref={box} className="v-google-button" />
      <p className="v-google-note">
        {t(
          "Use the Google account with the email your academy registered.",
          "Usa la cuenta de Google con el correo que registró tu academia.",
        )}
      </p>
    </div>
  );
}
