// Modo vista (sin licencia activa): antes era un aviso con candado, «Modo vista» y texto.
// Roger pidió (15-dic-2026) dejar SOLO el botón «Activar licencia», compacto y arriba, en todos los lugares
// donde aparecía el aviso. La acción es la misma (onActivate).
import React from "react";
import { licenseCopy, licenseLang, LICENSE_GATES_ENABLED } from "./license-model.mjs";

function copy() {
  return licenseCopy(licenseLang(typeof sessionStorage === "undefined" ? null : sessionStorage));
}

export function LicenseBanner({ onActivate, compact = false }) {
  const t = copy();
  if (!LICENSE_GATES_ENABLED || !onActivate) return null;
  return (
    <div className={"pilot-viewmode-cta" + (compact ? " compact" : "")}>
      <button type="button" className="button" onClick={onActivate}>
        {t.cta}
      </button>
    </div>
  );
}
