// Paso «Completa tus datos»: se muestra después del primer acceso (Google, contraseña o cuentas existentes)
// cuando todavía no tenemos el WhatsApp de la persona. El plan gratis (metas y métricas) se da a cambio de
// correo + WhatsApp y de aceptar el aviso de privacidad (Roger, 16-dic-2026).
import React, { useState } from "react";
import { Sparkles, ArrowRight } from "lucide-react";
import { Button, useAction, ActionStatus } from "./ui";
import WhatsappField from "./WhatsappField";
import { AVISO_PRIVACIDAD_URL, DEFAULT_COUNTRY_CODE, validateWhatsapp, leadPayload, saveLeadLocal, syncLeadContact } from "./lead-model.mjs";

export default function LeadContact({ api, user, onDone, onLogout }) {
  const [countryCode, setCountryCode] = useState(DEFAULT_COUNTRY_CODE),
    [whatsapp, setWhatsapp] = useState(""),
    [whatsappError, setWhatsappError] = useState(""),
    [consent, setConsent] = useState(false);
  const action = useAction();
  return (
    <div className="auth-page pilot-lead-page">
      <div className="auth-top">
        <span className="brand"><span className="brand-mark">sa</span>Sales Academy</span>
      </div>
      <div className="auth-layout">
        <section className="auth-story">
          <span className="chip">GRATIS</span>
          <h1>
            Tus metas y tus
            <br />
            métricas,
            <br />
            <em>bajo control.</em>
          </h1>
          <p>Completa tus datos y empieza a medir tu avance hoy.</p>
        </section>
        <section className="auth-card pilot-lead-card">
          <span className="icon-badge"><Sparkles /></span>
          <h2>Completa tus datos</h2>
          <p>
            Hola{user?.display_name ? ", " + user.display_name.split(" ")[0] : ""}. Para darte gratis tus metas y el control de tus métricas,
            déjanos tu WhatsApp.
          </p>
          {user?.email && <p className="pilot-lead-email">Correo: <strong>{user.email}</strong></p>}
          <form
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              const check = validateWhatsapp(countryCode, whatsapp);
              setWhatsappError(check.ok ? "" : check.error);
              action.run(async () => {
                if (!check.ok) throw Error(check.error);
                if (!consent) throw Error("Acepta el aviso de privacidad para continuar.");
                const lead = leadPayload({ whatsapp: check, consent, source: "primer_acceso" });
                const result = await syncLeadContact(api, lead);
                saveLeadLocal(localStorage, user.id, { ...lead, synced: result.synced });
                onDone({ ...lead, synced: result.synced });
              }, "");
            }}
          >
            <WhatsappField countryCode={countryCode} onCountryCode={setCountryCode} value={whatsapp} onChange={(v) => { setWhatsapp(v); if (whatsappError) setWhatsappError(""); }} error={whatsappError} />
            <label className="pilot-consent">
              <input type="checkbox" required checked={consent} onChange={(e) => setConsent(e.target.checked)} />
              <span>Acepto el <a href={AVISO_PRIVACIDAD_URL} target="_blank" rel="noopener">aviso de privacidad</a> y que Sales Academy use mi nombre, correo y WhatsApp para darme acceso a mis metas y métricas y dar seguimiento.</span>
            </label>
            <ActionStatus action={action} />
            <Button disabled={action.busy || !consent}>
              {action.busy ? "Guardando…" : "Continuar"} <ArrowRight size={17} />
            </Button>
          </form>
          {onLogout && (
            <button type="button" className="text-button" onClick={onLogout}>
              Cerrar sesión
            </button>
          )}
        </section>
      </div>
    </div>
  );
}
