import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Home, Route, Bot, LayoutGrid, User, Sun, Moon, Target, ArrowRight } from "lucide-react";
import { InstallButton } from "./Install";
import { GoalSheet, CatchUp } from "./Goalsheet.jsx";
import { createGuestGoalsheetApi, readGuestEntries, guestBannerBody, GUEST_GOALSHEET_COPY } from "./guest-goalsheet-model.mjs";

const nav = [
  ["home", "Home", Home],
  ["roadmap", "Roadmap", Route],
  ["coach", "AI Coach", Bot],
  ["vault", "Bóveda", LayoutGrid],
  ["profile", "Perfil", User],
];

const SECTION_NAMES = {
  home: "Mis métricas",
  roadmap: "el Roadmap",
  lesson: "las lecciones",
  courses: "los cursos",
  course: "los cursos",
  coach: "el AI Coach",
  roleplay: "Roleplay",
  feedback: "tu feedback",
  vault: "la Bóveda",
  profile: "tu Perfil",
  agenda: "la Agenda",
  diary: "Smart Diary",
  notebook: "Smart Notebook",
  resources: "la biblioteca de recursos",
  resource: "la biblioteca de recursos",
  calculators: "las calculadoras",
};

/** Aviso discreto, no bloqueante, solo en modo invitado. */
export function GuestGoalsheetBanner({ onRegister, onLogin, tourCount = 0 }) {
  return (
    <aside className="gs-guest-banner" data-testid="guest-goalsheet-banner" aria-label="Goal Sheet sin cuenta">
      <span className="gs-guest-banner-icon" aria-hidden="true"><Target size={18} /></span>
      <div className="gs-guest-banner-text">
        <strong>{GUEST_GOALSHEET_COPY.bannerTitle}</strong>
        <p>{guestBannerBody()}</p>
        {tourCount > 0 && <small data-testid="guest-goalsheet-count">{tourCount} {tourCount === 1 ? "tour guardado" : "tours guardados"} en este navegador</small>}
      </div>
      <div className="gs-guest-banner-actions">
        <button type="button" className="button" data-testid="guest-goalsheet-register" onClick={onRegister}>{GUEST_GOALSHEET_COPY.bannerRegister}</button>
        <button type="button" className="text-button" data-testid="guest-goalsheet-login" onClick={onLogin}>{GUEST_GOALSHEET_COPY.bannerLogin}</button>
      </div>
    </aside>
  );
}

/** Sección que pide cuenta: se ofrece crear cuenta o iniciar sesión, sin perder el Goal Sheet. */
function GuestAccountGate({ route, onRegister, onLogin }) {
  const page = String(route || "home").split("/")[0];
  const name = SECTION_NAMES[page] || "esta sección";
  return (
    <section className="gs-guest-gate" data-testid="guest-account-gate">
      <span className="gs-guest-banner-icon" aria-hidden="true"><User size={22} /></span>
      <h1>{GUEST_GOALSHEET_COPY.gateTitle}</h1>
      <p>Para abrir {name} necesitas una cuenta gratis (correo y WhatsApp). {GUEST_GOALSHEET_COPY.gateBody}</p>
      <div className="gs-guest-gate-actions">
        <button type="button" className="button" data-testid="guest-gate-register" onClick={onRegister}>{GUEST_GOALSHEET_COPY.bannerRegister} <ArrowRight size={16} /></button>
        <button type="button" className="button secondary" data-testid="guest-gate-login" onClick={onLogin}>Iniciar sesión</button>
      </div>
      <a className="inline-link" href="#goalsheet" data-testid="guest-gate-back">{GUEST_GOALSHEET_COPY.gateBack}</a>
    </section>
  );
}

export default function GuestGoalsheet({ route, theme, toggleTheme, onRegister, onLogin }) {
  const [page, id, recordId] = String(route || "goalsheet").split("/");
  const api = useMemo(() => createGuestGoalsheetApi(localStorage), []);
  const [entries, setEntries] = useState(() => readGuestEntries(localStorage));
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => setRevision((n) => n + 1), []);
  useEffect(() => {
    setEntries(readGuestEntries(localStorage));
  }, [revision, route]);
  useEffect(() => {
    const sync = () => setEntries(readGuestEntries(localStorage));
    addEventListener("storage", sync);
    return () => removeEventListener("storage", sync);
  }, []);
  const data = { entries };
  const banner = <GuestGoalsheetBanner tourCount={entries.length} onRegister={() => onRegister("goalsheet")} onLogin={() => onLogin("goalsheet")} />;
  const props = { api, data, refresh, revision, guest: true, guestBanner: banner, lockOf: () => false };
  const content =
    page !== "goalsheet" ? (
      <GuestAccountGate route={route} onRegister={() => onRegister(route || "home")} onLogin={() => onLogin(route || "home")} />
    ) : id === "ponerse-al-dia" ? (
      <CatchUp {...props} />
    ) : (
      <GoalSheet key={(id || "today") + "/" + (recordId || "")} {...props} initialDate={id} recordId={recordId} />
    );
  return (
    <div className="app-shell app-shell--guest-goalsheet" data-guest-goalsheet="true">
      <aside className="sidebar">
        <a className="brand" href="#goalsheet">
          <span className="brand-mark">sa</span>
          <span>
            Sales Academy<small>TOP PRODUCER EDITION</small>
          </span>
        </a>
        <p className="nav-caption">SIN CUENTA</p>
        <nav>
          <a className={page === "goalsheet" ? "active" : ""} href="#goalsheet">
            <Target size={20} />
            Goal Sheet
          </a>
          {nav.map(([key, label, Icon]) => (
            <a key={key} href={"#" + key}>
              <Icon size={20} />
              {label}
            </a>
          ))}
        </nav>
      </aside>
      <main className="main">
        <header className="topbar">
          <a className="brand mobile-brand" href="#goalsheet">
            <span className="brand-mark">SA</span><span>Sales Academy<small className="pilot-brand-subtitle">Edición Top Producer</small></span>
          </a>
          <span className="top-label">GOAL SHEET · SIN CUENTA</span>
          <div className="top-actions"><InstallButton /></div>
          <button aria-label="Cambiar tema" onClick={toggleTheme}>
            {theme === "dark" ? <Sun size={20} /> : <Moon size={20} />}
          </button>
        </header>
        <div className="content">{content}</div>
        <footer className="app-footer">
          Sales Academy <span>by AgenticOS</span>
        </footer>
      </main>
      <nav className="bottom-nav" aria-label="Navegación principal">
        <a className={page === "goalsheet" ? "active" : ""} href="#goalsheet">
          <Target size={20} />
          <span>Goal Sheet</span>
        </a>
        {nav.filter(([key]) => key !== "vault").map(([key, label, Icon]) => (
          <a key={key} className={page === key ? "active" : ""} href={"#" + key}>
            <Icon size={20} />
            <span>{label}</span>
          </a>
        ))}
      </nav>
    </div>
  );
}
