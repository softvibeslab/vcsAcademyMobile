import React, { useEffect, useState } from "react";
import {
  Sun, Moon, Download, Compass, Target, BookOpen, ShieldCheck, Users, KeyRound, LogOut,
  FileText, Lock, Sparkles, RotateCcw, LogIn, ChevronRight,
} from "lucide-react";
import { InstallButton } from "./Install";
import { tierLabel } from "./access-model.mjs";
import { tierOf } from "./license-tier.mjs";
import "./profile-v2.css";

export function initialsOf(name) {
  const parts = String(name || "").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

/** Insignia de nivel de acceso: Visitante, Gratis, Premium o Staff. */
export function TierBadge({ tier }) {
  return <span className={"pf-tier pf-tier-" + tier}>{tier === "premium" && <Sparkles size={11} aria-hidden="true" />}{tierLabel(tier)}</span>;
}

/** Encabezado con avatar, nombre, rol/edición y nivel. */
export function ProfileHero({ name, email, role, tier, visitor = false }) {
  return (
    <section className="pf-hero" aria-label="Tu perfil">
      <span className={"pf-avatar" + (visitor ? " visitor" : "")} aria-hidden="true">{visitor ? "?" : initialsOf(name)}</span>
      <div className="pf-hero-copy">
        <h1>{visitor ? "Visitante" : name}</h1>
        {email && <p className="pf-email">{email}</p>}
        <div className="pf-hero-tags">
          <TierBadge tier={tier} />
          {role && <span className="pf-role">{role}</span>}
          <span className="pf-edition">Edición Top Producer</span>
        </div>
      </div>
    </section>
  );
}

export function ProfileSection({ title, icon: Icon, children, className = "" }) {
  return (
    <section className={"pf-section " + className}>
      <h2 className="pf-section-title">{Icon && <Icon size={14} aria-hidden="true" />}{title}</h2>
      <div className="pf-group">{children}</div>
    </section>
  );
}

export function ProfileRow({ icon: Icon, label, hint, href, onClick, right, danger = false, external = false }) {
  const inner = (
    <>
      {Icon && <span className="pf-row-icon"><Icon size={17} aria-hidden="true" /></span>}
      <span className="pf-row-copy"><strong>{label}</strong>{hint && <small>{hint}</small>}</span>
      {right !== undefined ? <span className="pf-row-right">{right}</span> : <ChevronRight size={16} className="pf-row-chev" aria-hidden="true" />}
    </>
  );
  const cls = "pf-row" + (danger ? " danger" : "");
  if (href) return <a className={cls} href={href} {...(external ? { target: "_blank", rel: "noopener" } : {})}>{inner}</a>;
  if (onClick) return <button type="button" className={cls} onClick={onClick}>{inner}</button>;
  return <div className={cls + " static"}>{inner}</div>;
}

/** Preferencias: tema claro/oscuro (misma clave que el botón de arriba) e instalar la app (si el navegador lo permite). */
export function PreferencesSection() {
  const [theme, setTheme] = useState(() => document.documentElement.dataset.theme || "dark");
  useEffect(() => {
    const root = document.documentElement;
    const obs = new MutationObserver(() => setTheme(root.dataset.theme || "dark"));
    obs.observe(root, { attributes: true, attributeFilter: ["data-theme"] });
    return () => obs.disconnect();
  }, []);
  // Usa el mismo botón de tema de la barra superior, para que el estado de la app quede sincronizado.
  const toggle = () => {
    const top = document.querySelector('button[aria-label="Cambiar tema"]');
    if (top) return top.click();
    const next = theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem("sa.pilot.theme", next); } catch {}
    setTheme(next);
  };
  return (
    <ProfileSection title="Preferencias" icon={Sun}>
      <ProfileRow
        icon={theme === "dark" ? Moon : Sun}
        label="Tema"
        hint={theme === "dark" ? "Oscuro" : "Claro"}
        onClick={toggle}
        right={<span className="pf-switch" role="switch" aria-checked={theme === "light"} aria-label="Tema claro"><i /></span>}
      />
      <div className="pf-row static pf-install"><span className="pf-row-icon"><Download size={17} aria-hidden="true" /></span><span className="pf-row-copy"><strong>Instalar app</strong><small>Agrégala a tu pantalla de inicio</small></span><span className="pf-row-right"><InstallButton compact /></span></div>
    </ProfileSection>
  );
}

export function HelpSection({ onGuide }) {
  return (
    <ProfileSection title="Ayuda" icon={Compass}>
      {onGuide && <ProfileRow icon={Compass} label="Guía de inicio" hint="Casos de uso, metas y primeros pasos" onClick={onGuide} />}
      <ProfileRow icon={BookOpen} label="Roadmap" hint="Tu ruta de 11 módulos" href="#roadmap" />
      <ProfileRow icon={FileText} label="Aviso de privacidad" href="/privacidad/" external />
      <ProfileRow icon={FileText} label="Términos" href="/terminos/" external />
    </ProfileSection>
  );
}

export { ChevronRight, KeyRound, LogOut, ShieldCheck, Users, Target, Lock, RotateCcw, LogIn, Sparkles };
