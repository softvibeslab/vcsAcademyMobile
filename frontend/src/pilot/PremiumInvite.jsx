// Invitación visible a lo Premium dentro de la zona gratis (metas y métricas). Roger, 16-dic-2026.
import React from "react";
import { Lock, Sparkles } from "lucide-react";
import { hasActiveLicense, LICENSE_GATES_ENABLED } from "./license-model.mjs";

const ITEMS = [
  ["Academia", "Lecciones y método completo", "#roadmap"],
  ["Roleplay", "Practica conversaciones con IA", "#roleplay"],
  ["Smart Diary", "Feedback de cada tour", "#diary"],
  ["Agenda", "Seguimientos organizados", "#agenda"],
];

export default function PremiumInvite({ user, onLicense }) {
  if (!LICENSE_GATES_ENABLED || !user || hasActiveLicense(user)) return null;
  return (
    <section className="pilot-premium-invite" aria-label="Contenido Premium">
      <div className="pilot-premium-invite-head">
        <span className="pilot-premium-badge"><Sparkles size={13} aria-hidden="true" /> PREMIUM</span>
        <h3>Lleva tus ventas al siguiente nivel</h3>
        <p>Tus metas y métricas son gratis. Con la licencia abres todo el entrenamiento.</p>
      </div>
      <ul>
        {ITEMS.map(([title, text, href]) => (
          <li key={title}>
            <a href={href}><Lock size={13} aria-hidden="true" /><span><strong>{title}</strong><small>{text}</small></span></a>
          </li>
        ))}
      </ul>
      <button type="button" className="button" onClick={onLicense}>Activar licencia</button>
    </section>
  );
}
