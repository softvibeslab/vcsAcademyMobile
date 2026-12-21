import React, { useEffect, useState } from "react";
import {
  Sun, Moon, Download, Compass, Target, BookOpen, ShieldCheck, Users, KeyRound, LogOut,
  FileText, Lock, Sparkles, RotateCcw, LogIn, ChevronRight,
} from "lucide-react";
import { InstallButton } from "./Install";
import { tierLabel } from "./access-model.mjs";
import { tierOf } from "./license-tier.mjs";
import { LICENSE_GATES_ENABLED } from "./license-model.mjs";
import "./profile-v2.css";
import "./profile-credencial.css";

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

const TIER_CODE = { visitante: "VIS", gratis: "GRA", premium: "PRE", staff: "STF" };

function CredRing({ done, total, zero }) {
  const size = 78, stroke = 7, r = (size - stroke) / 2, c = 2 * Math.PI * r;
  const pct = total > 0 ? Math.min(1, done / total) : 0;
  return (
    <div className="pfc-ring" aria-hidden="true">
      <svg width={size} height={size} viewBox={"0 0 " + size + " " + size}>
        <circle cx={size / 2} cy={size / 2} r={r} className="pfc-ring-track" strokeWidth={stroke} fill="none" />
        {pct > 0 && <circle cx={size / 2} cy={size / 2} r={r} className="pfc-ring-fill" strokeWidth={stroke} fill="none" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - pct)} transform={"rotate(-90 " + size / 2 + " " + size / 2 + ")"} />}
      </svg>
      <div className="pfc-ring-in"><b className={zero ? "pfc-zero" : ""}>{done}<i> / {total}</i></b><small>ROADMAP</small></div>
    </div>
  );
}

/** Credencial «tarjeta de jugador» (propuesta 1 elegida por Roger, 15-dic-2026). */
export function ProfileCredential({ name, email, role, tier, visitor = false, completed = 0, totalSteps = 11 }) {
  const left = Math.max(0, totalSteps - completed);
  return (
    <section className={"pfc" + (visitor ? " pfc-visitor" : "") + " pfc-" + tier} aria-label="Tu perfil">
      <div className="pfc-top"><span className="pfc-sa"><b>SA</b> SALES ACADEMY · CREDENCIAL</span><span className="pfc-id">{visitor ? "VISITANTE" : tierLabel(tier).toUpperCase()}</span></div>
      <div className="pfc-body">
        <div className={"pfc-photo" + (visitor ? " v" : "")}>
          <div className="pfc-av" aria-hidden="true">{visitor ? "?" : initialsOf(name)}</div>
          <div className="pfc-lvl" aria-hidden="true">{TIER_CODE[tier] || "GRA"}</div>
        </div>
        <div className="pfc-who">
          <h1>{visitor ? "Visitante" : name}</h1>
          <p className="pfc-em">{visitor ? "Sin cuenta · explora la academia" : email}</p>
          <div className="pfc-badges">
            <span className={"pfc-bdg pfc-bdg-" + tier}>{tier === "premium" && <Sparkles size={11} aria-hidden="true" />}{tierLabel(tier)}</span>
            <span className="pfc-bdg pfc-ghost">{visitor ? "Sin cuenta" : role}</span>
            <span className="pfc-bdg pfc-ghost">Edición Top Producer</span>
          </div>
        </div>
      </div>
      <a className="pfc-road" href="#roadmap">
        <CredRing done={completed} total={totalSteps} zero={completed === 0} />
        <div className="pfc-rd">
          <div className="pfc-k">TU RUTA</div>
          <h3>Roadmap de {totalSteps} módulos</h3>
          <div className="pfc-steps" aria-hidden="true">{Array.from({ length: totalSteps }, (_, i) => <i key={i} className={i < completed ? "on" : ""} />)}</div>
          <p>{visitor ? "Crea tu cuenta para guardar tu avance" : completed > 0 ? completed + (completed === 1 ? " completado · " : " completados · ") + left + " por delante" : "Aún sin módulos completados · " + totalSteps + " por delante"}</p>
        </div>
      </a>
    </section>
  );
}

/** Marcador con Roadmap, Meta del mes y % de cierre (00 en rojo sin datos). */
export function ProfileScore({ completed = 0, totalSteps = 11, monthlyGoal = 0, closing = null, links = true }) {
  const items = [
    { k: "ROADMAP", href: "#roadmap", zero: !(completed > 0), v: <>{completed}<small> / {totalSteps}</small></>, s: "módulos" },
    { k: "META DEL MES", href: "#home", zero: !(monthlyGoal > 0), v: monthlyGoal > 0 ? (monthlyGoal >= 10000 ? "$" + (Math.round(monthlyGoal / 100) / 10).toLocaleString("en-US") + "k" : "$" + Math.round(monthlyGoal).toLocaleString("en-US")) : "$00", s: monthlyGoal > 0 ? (monthlyGoal >= 10000 ? "$" + Math.round(monthlyGoal).toLocaleString("en-US") + " USD" : "USD") : "sin definir" },
    { k: "% DE CIERRE", href: "#home", zero: closing === null, v: closing === null ? "00%" : Math.round(closing) + "%", s: "del mes" },
  ];
  return (
    <section className="pfc-score" aria-label="Tu progreso">
      {items.map((it) => {
        const inner = <><small>{it.k}</small><b className={it.zero ? "pfc-zero" : ""}>{it.v}</b><span>{it.s}</span></>;
        return links ? <a key={it.k} className={"pfc-s" + (it.zero ? " z" : "")} href={it.href}>{inner}</a> : <div key={it.k} className={"pfc-s" + (it.zero ? " z" : "")}>{inner}</div>;
      })}
    </section>
  );
}

/** Bloque de licencia con medalla (datos reales del catálogo). */
export function LicenseMedal({ tier, summary, expiresAt, onUnlock }) {
  const open = !LICENSE_GATES_ENABLED && tier === "gratis"; // licencia desactivada temporalmente
  const title = tier === "staff" ? "Acceso completo del equipo" : tier === "premium" ? "Licencia Premium activa" : open ? "Acceso abierto" : "Modo vista";
  return (
    <section className={"pfc-lic pfc-lic-" + tier} aria-label="Licencia">
      <div className="pfc-lic-row">
        <span className="pfc-medal" aria-hidden="true"><ShieldCheck size={22} /></span>
        <div className="pfc-lc">
          <small>LICENCIA · {tierLabel(tier).toUpperCase()}</small>
          <strong>{title}</strong>
          {summary && !open && <p>Tienes acceso a {summary.open} de {summary.total} módulos.</p>}
          {tier === "premium" && <p>{expiresAt ? "Premium vence el " + expiresAt + "." : "Premium sin vencimiento."}</p>}
          {tier === "gratis" && !open && <p>Puedes ver toda la app; para guardar tus datos activa tu licencia.</p>}
          {open && <p>Todo está abierto temporalmente para revisar los flujos completos.</p>}
        </div>
      </div>
      {tier === "gratis" && !open && <button type="button" className="button pfc-lic-cta" onClick={onUnlock}><Sparkles size={16} aria-hidden="true" /> Activar mi licencia</button>}
    </section>
  );
}
