import {CoachIllustration} from "./Onboarding";
import React, { useEffect, useState } from "react";
import { Home, Route, Bot, LayoutGrid, User, Sun, Moon, X, ArrowRight } from "lucide-react";
import { Roadmap, Vault } from "./Learning";
import { CourseContent } from "./CourseReader";
import { CourseCatalog, CoursePage } from "./Courses";
import { LevelTag } from "./Access";
import { itemAccess } from "./access-model.mjs";
import { InstallButton } from "./Install";
import { Calculators } from "./Workspace";
import { VISITOR_CTA, VISITOR_TOP_CTA, VISITOR_COPY } from "./visitor-model.mjs";
import { ControlDashboard } from "./ControlDashboard";
import { ProfileHero, ProfileSection, ProfileRow, PreferencesSection, HelpSection, Sparkles, Target, RotateCcw, LogIn } from "./ProfileParts";
import { controlModel } from "./control-model.mjs";
import {
  Header,
  ErrorBox,
  Loading,
  Card,
  Button,
  Field,
  Back,
  useAction,
  ActionStatus,
} from "./ui";
const nav = [
  ["home", "Home", Home],
  ["roadmap", "Roadmap", Route],
  ["coach", "AI Coach", Bot],
  ["vault", "Bóveda", LayoutGrid],
  ["profile", "Perfil", User],
];

/** Botón del CTA del visitante (constante VISITOR_CTA en visitor-model.mjs). */
function VisitorCta({ onSignIn, secondary = false, destination }) {
  return (
    <Button secondary={secondary} onClick={() => onSignIn(destination)}>
      {VISITOR_CTA.label}
    </Button>
  );
}

/** Botón suelto arriba (sin caja explicativa): «Regístrate» -> destino de VISITOR_TOP_CTA. */
function VisitorBanner({ onSignIn }) {
  return (
    <div className="pilot-viewmode-cta pilot-visitor-top-cta">
      <button type="button" className="button" onClick={() => onSignIn()}>
        {VISITOR_TOP_CTA.label}
      </button>
    </div>
  );
}

/** Sección que necesita cuenta: estado bloqueado de modo vista con el CTA del visitante. */
function VisitorLocked({ level = "gratis", onSignIn, back = "vault", backLabel = "Bóveda", title }) {
  const license = level === "premium";
  return (
    <>
      {back && <Back to={back}>{backLabel}</Back>}
      <VisitorBanner onSignIn={onSignIn} />
      <Card className="pilot-locked-panel">
        <LevelTag level={level} allowed={false} />
        {title && <p className="fine-print">{title}</p>}
        <h2>{license ? VISITOR_COPY.lockedLicenseTitle : VISITOR_COPY.lockedAccountTitle}</h2>
        <p>{license ? VISITOR_COPY.lockedLicenseBody : VISITOR_COPY.lockedAccountBody}</p>
        <VisitorCta onSignIn={onSignIn} />
      </Card>
    </>
  );
}

/** Hoja inferior cuando el visitante toca un paso bloqueado del Roadmap. */
function VisitorSheet({ level, onClose, onSignIn }) {
  const license = level === "premium";
  return (
    <div className="pilot-sheet-backdrop" role="presentation" onClick={onClose}>
      <section className="pilot-sheet" role="dialog" aria-modal="true" aria-labelledby="visitor-sheet-title" onClick={(e) => e.stopPropagation()}>
        <button className="pilot-sheet-close" aria-label="Cerrar" onClick={onClose}><X size={20} /></button>
        <LevelTag level={level} allowed={false} />
        <h2 id="visitor-sheet-title">{license ? VISITOR_COPY.lockedLicenseTitle : VISITOR_COPY.lockedAccountTitle}</h2>
        <p>{license ? VISITOR_COPY.lockedLicenseBody : VISITOR_COPY.lockedAccountBody}</p>
        <VisitorCta onSignIn={onSignIn} />
      </section>
    </div>
  );
}

/** AI Coach del visitante: usa el chat público (/api/smart-agent/public-chat), sin guardar nada. */
function GuestCoach({ api, onSignIn, roleplay = false, destination = "roleplay" }) {
  const [message, setMessage] = useState(""),
    [messages, setMessages] = useState([]);
  const action = useAction();
  if (roleplay)
    return <VisitorLocked level="premium" onSignIn={() => onSignIn(destination)} back="coach" backLabel="AI Coach" title="Roleplay" />;
  return (
    <>
      <Header
        eyebrow="AI SALES COACH · VISITANTE"
        title="Entrena para tu próxima conversación."
        subtitle="Conversa con el coach. Tu conversación no se guarda y se borra al salir de esta pantalla."
      />
      <Card>
        <div className="pilot-coach-intro"><CoachIllustration intro/><div><h2>Tu AI Sales Coach</h2><p>Vamos a preparar tu próxima conversación.</p></div></div><div className="pilot-coach-prompts">{["Preparar presentación","Practicar objeción","Revisar pitch"].map(text=><button key={text} onClick={()=>setMessage(text)}>{text}</button>)}</div>
        <div className="messages" aria-live="polite">
          {!messages.length && (
            <p>¿Qué parte de tu presentación te gustaría mejorar?</p>
          )}
          {messages.map((m, i) => (
            <div key={i} className={"message " + m.role}>
              <small>{m.role === "user" ? "TÚ" : "COACH"}</small>
              <p>{m.text}</p>
            </div>
          ))}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const text = message.trim();
            if (text)
              action.run(async () => {
                const result = await api("/api/smart-agent/public-chat", {
                  method: "POST",
                  body: JSON.stringify({
                    message: text,
                    mode: "general_coach",
                  }),
                });
                setMessages((m) => [
                  ...m,
                  { role: "user", text },
                  { role: "assistant", text: result.response },
                ]);
                setMessage("");
              }, "");
          }}
        >
          <Field label="Tu mensaje">
            <textarea
              required
              value={message}
              onChange={(e) => setMessage(e.target.value)}
            />
          </Field>
          <Button disabled={action.busy || !message.trim()}>
            Enviar mensaje
          </Button>
          <ActionStatus action={action} />
        </form>
      </Card>
      <Card>
        <h2>Roleplay</h2>
        <p className="notice">El roleplay con evaluación se abre con tu cuenta y licencia activa.</p>
        <VisitorCta onSignIn={() => onSignIn("roleplay")} secondary />
      </Card>
    </>
  );
}
/** Lección pública con contenido real del servidor (nivel Público). */
function GuestLesson({ api, id, onLocked, onSignIn }) {
  const [state, setState] = useState({ busy: true });
  useEffect(() => {
    let live = true;
    setState({ busy: true });
    api("/api/public/blueprint/steps/" + encodeURIComponent(id))
      .then((d) => live && setState({ step: d.step }))
      .catch((e) => live && setState({ requires: e.code === "requires_plan" ? e.requires : null, error: e.status === 404 ? "Esta lección ya no está disponible." : e.message || "No pudimos cargar la lección." }));
    return () => {
      live = false;
    };
  }, [api, id]);
  if (state.busy) return <Card><p>Cargando…</p></Card>;
  if (state.requires) return <VisitorLocked level={state.requires} onSignIn={onSignIn} back="roadmap" backLabel="Roadmap" />;
  if (!state.step) return <ErrorBox error={state.error} />;
  const data = state.step;
  return (
    <>
      <Back to={data.course_id ? "course/" + data.course_id : "roadmap"}>{data.course_title || "Roadmap"}</Back>
      <Header eyebrow={"PASO " + data.step_number + " · PÚBLICO"} title={data.title} subtitle={data.description} />
      <Card>
        <CourseContent step={data} api={api} />
      </Card>
      <VisitorBanner onSignIn={() => onSignIn("lesson/" + id)} />
      <p className="fine-print">Para marcar la lección como completada y guardar tu avance, {VISITOR_CTA.label.toLowerCase()}.</p>
    </>
  );
}

/** Home del visitante: el tablero «Mi desempeño» necesita cuenta; se muestra su estructura vacía. */
function VisitorHome({ onSignIn }) {
  const model = controlModel({ visitor: true });
  return (
    <div className="pilot-home-page">
      <Header title="Mi desempeño" subtitle="Tu actividad y resultados del Goal Sheet" />
      <VisitorBanner onSignIn={() => onSignIn("home")} />
      <ControlDashboard model={model} followUpCta={<button type="button" className="cc-fu-add" onClick={() => onSignIn("goalsheet")}>Inicia sesión para agregar follow ups</button>} coachCard={<Card className="pilot-home-coach"><div className="section-heading"><div><h2>Recomendaciones del AI Coach</h2><p>A partir de tu práctica y reflexión</p></div><span className="pilot-tag">AI COACH</span></div><div className="pilot-coach-flow">Tu feedback en Smart Diary → AI Sales Coach → Siguiente práctica</div><section className="pilot-coach-recommendation"><h3>Prepara tu próxima conversación</h3><p>Comparte una objeción o una situación de tu última presentación para practicar con el coach.</p><a className="button secondary" href="#coach">Hablar con el AI Coach <ArrowRight size={16}/></a></section><a className="pilot-vault-link" href="#roadmap">Ver el Roadmap de 11 pasos <ArrowRight size={16}/></a></Card>} />
    </div>
  );
}

export default function GuestWorkspace({
  route,
  api,
  onAccess,
  onRegister = onAccess,
  onRestart,
  onExit,
  theme,
  toggleTheme,
  visitorCta = VISITOR_CTA,
}) {
  const [page, id] = route.split("/");
  const group =
    ["lesson", "courses", "course"].includes(page)
      ? "roadmap"
      : [
            "resources",
            "resource",
            "calculators",
            "goalsheet",
            "notebook",
            "diary",
            "agenda",
          ].includes(page)
        ? "vault"
        : page === "roleplay"
          ? "coach"
          : page;
  // CTA del visitante: por ahora «Iniciar sesión» -> #access/login, conservando a dónde volver.
  const signIn = (target = route) => onAccess(target || "home");
  const [catalog, setCatalog] = useState(null),
    [catalogSteps, setCatalogSteps] = useState(null),
    [sheet, setSheet] = useState(null),
    [catalogBusy, setCatalogBusy] = useState(true),
    [catalogError, setCatalogError] = useState(""),
    [catalogRetry, setCatalogRetry] = useState(0);
  useEffect(() => {
    let live = true;
    setCatalogBusy(true);
    setCatalogError("");
    api("/api/public/catalog")
      .then((d) => {
        if (!live) return;
        setCatalog(d);
        setCatalogSteps(d.steps || null);
      })
      .catch((e) => live && setCatalogError(e.message))
      .finally(() => live && setCatalogBusy(false));
    return () => {
      live = false;
    };
  }, [api, catalogRetry]);
  // El servidor decide los módulos y sus niveles; ya no hay vista previa local.
  const steps = catalogSteps || [];
  const locked = (level) => setSheet(level || "gratis");
  // La hoja de un paso bloqueado se cierra al cambiar de pantalla.
  useEffect(() => {
    setSheet(null);
  }, [route]);
  let content;
  if (page === "roadmap")
    content = catalogBusy ? (
      <Loading />
    ) : catalogError ? (
      <ErrorBox error={catalogError} retry={() => setCatalogRetry((n) => n + 1)} />
    ) : (
      <Roadmap data={{ steps }} onLocked={locked} lockedLabel={() => VISITOR_CTA.label} />
    );
  else if (page === "courses") content = <CourseCatalog api={api} />;
  else if (page === "course") content = <CoursePage api={api} id={id} onLocked={locked} lockedLabel={() => VISITOR_CTA.label} />;
  else if (page === "vault") content = <Vault />;
  else if (page === "coach" || page === "roleplay")
    content = <GuestCoach api={api} onSignIn={signIn} roleplay={page === "roleplay"} destination={route} />;
  else if (page === "calculators") {
    const decision = itemAccess(catalog, "function:calculators");
    content = catalogBusy ? <Loading /> : decision.kind === "plan" ? <VisitorLocked level={decision.level} onSignIn={signIn} />
      : decision.kind === "hidden" ? <ErrorBox error="Este módulo no está disponible." />
      : <><Back to="vault">Bóveda</Back><Calculators /></>;
  }
  else if (page === "lesson") {
    content = <GuestLesson key={id} api={api} id={id} onLocked={locked} onSignIn={signIn} />;
  } else if (page === "home") content = <VisitorHome onSignIn={signIn} />;
  else if (page === "profile")
    content = (
      <div className="pf pf-visitor">
        <ProfileHero name="Visitante" role="Sin cuenta" tier="visitante" visitor />
        <section className="pf-invite" aria-label="Crea tu cuenta">
          <span className="pf-invite-tag"><Sparkles size={12} aria-hidden="true" /> TU ACADEMIA TE ESPERA</span>
          <h2>Crea tu cuenta y empieza a vender con método</h2>
          <p>Guarda tu progreso en el Roadmap de 11 pasos, registra tus tours y ventas, y deja que el AI Coach te acompañe.</p>
          <ul className="pf-invite-list">
            <li><Route size={14} aria-hidden="true" /> Roadmap de 11 módulos</li>
            <li><Target size={14} aria-hidden="true" /> Meta del mes y métricas</li>
            <li><Bot size={14} aria-hidden="true" /> AI Coach</li>
          </ul>
          <button type="button" className="button pf-invite-cta" onClick={() => signIn("profile")}>
            {VISITOR_TOP_CTA.label} <ArrowRight size={16} aria-hidden="true" />
          </button>
          <button type="button" className="pf-invite-login" onClick={() => signIn("profile")}>
            ¿Ya tienes cuenta? <b>{VISITOR_CTA.label}</b>
          </button>
        </section>
        <section className="pf-stats" aria-label="Tu progreso">
          <div className="pf-stat"><small>ROADMAP</small><b className="pf-zero">0<i> / 11</i></b><span>módulos</span></div>
          <div className="pf-stat"><small>META DEL MES</small><b className="pf-zero">$00</b><span>sin definir</span></div>
          <div className="pf-stat"><small>% DE CIERRE</small><b className="pf-zero">00%</b><span>del mes</span></div>
        </section>
        <PreferencesSection />
        <HelpSection />
        <ProfileSection title="Explorar" icon={RotateCcw}>
          <ProfileRow icon={RotateCcw} label="Volver a la presentación" onClick={onRestart} />
          <ProfileRow icon={LogIn} label="Salir a la portada" onClick={onExit} />
        </ProfileSection>
      </div>
    );
  else if (page === "resources" || page === "resource")
    content = <VisitorLocked level="gratis" onSignIn={signIn} title="Biblioteca de recursos" />;
  else if (["goalsheet", "notebook", "diary", "agenda"].includes(page))
    content = <VisitorLocked level="gratis" onSignIn={signIn} title={{ goalsheet: "Smart Goal Sheet", notebook: "Smart Notebook", diary: "Smart Diary", agenda: "Agenda de seguimientos" }[page]} />;
  else
    content = <VisitorLocked level="gratis" onSignIn={signIn} back="home" backLabel="Home" />;
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="#home">
          <span className="brand-mark">sa</span>Sales Academy
        </a>
        <p className="nav-caption">EXPLORAR</p>
        <nav>
          {nav.map(([key, label, Icon]) => (
            <a
              key={key}
              className={group === key ? "active" : ""}
              href={"#" + key}
            >
              <Icon size={20} />
              {label}
            </a>
          ))}
        </nav>
      </aside>
      <main className="main">
        <header className="topbar">
          <a className="brand mobile-brand" href="#home">
            <span className="brand-mark">SA</span><span>Sales Academy<small className="pilot-brand-subtitle">Edición Top Producer</small></span>
          </a>
          <span className="top-label">MODO VISTA · VISITANTE</span>
          <div className="top-actions"><InstallButton /></div>
          <button aria-label="Cambiar tema" onClick={toggleTheme}>
            {theme === "dark" ? <Sun size={20} /> : <Moon size={20} />}
          </button>
        </header>
        <div className="content">
          {page !== "home" && page !== "profile" && page !== "lesson" && !["goalsheet", "notebook", "diary", "agenda", "resources", "resource", "roleplay"].includes(page) && (
            <VisitorBanner onSignIn={() => signIn()} />
          )}
          {content}
        </div>
        {sheet && (
          <VisitorSheet
            level={sheet}
            onClose={() => setSheet(null)}
            onSignIn={(d) => {
              setSheet(null);
              signIn(d);
            }}
          />
        )}
        <footer className="app-footer">
          Sales Academy <span>by AgenticOS</span>
        </footer>
      </main>
      <nav className="bottom-nav" aria-label="Navegación principal">
        {nav.map(([key, label, Icon]) => (
          <a
            key={key}
            className={group === key ? "active" : ""}
            href={"#" + key}
          >
            <Icon size={20} />
            <span>{label}</span>
          </a>
        ))}
      </nav>
    </div>
  );
}
