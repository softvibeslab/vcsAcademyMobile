// Aviso de «modo vista»: sin licencia activa se ve todo, pero capturar datos pide licencia.
import React from "react";
import { Lock } from "lucide-react";
import { licenseCopy, licenseLang } from "./license-model.mjs";

function copy() {
  return licenseCopy(licenseLang(typeof sessionStorage === "undefined" ? null : sessionStorage));
}

export function LicenseBanner({ onActivate, compact = false }) {
  const t = copy();
  return (
    <section className={"pilot-license-banner" + (compact ? " compact" : "")} role="note" aria-label={t.title}>
      <span className="pilot-license-icon" aria-hidden="true">
        <Lock size={18} />
      </span>
      <div>
        <strong>{t.title}</strong>
        <p>{compact ? t.short : t.body}</p>
      </div>
      {onActivate && (
        <button type="button" className="button" onClick={onActivate}>
          {t.cta}
        </button>
      )}
    </section>
  );
}
