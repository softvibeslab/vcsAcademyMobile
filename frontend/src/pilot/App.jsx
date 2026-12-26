import React, { useCallback, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Home,
  Route,
  Bot,
  LayoutGrid,
  User,
  Users,
  ShieldCheck,
  LogOut,
  Sun,
  Moon,
  CalendarDays,
  ChevronRight,
  BookOpen,
} from "lucide-react";
import Auth from "./Auth";
import PublicHome from "./PublicHome";
import GuestWorkspace from "./GuestWorkspace";
import { UnlockSheet } from "./Access";
import { InstallButton } from "./Install";
import { GuideSheet, GuideCard, GuideProfileCard } from "./Guide";
import { guideKey, emptyGuide, shouldAutoOpen, markGuide, routeEvent, HOME_GUIDE_CARD_ENABLED } from "./guide-model.mjs";
import { planError, itemAccess } from "./access-model.mjs";
import { hasActiveLicense, isLocked, purchaseUrl, LICENSE_GATES_ENABLED, ACCOUNT_REQUIRED } from "./license-model.mjs";
import { openGuestSession, shouldAutoOpenSession } from "./open-session-model.mjs";
import { LicenseBanner } from "./License";
import { Header, Loading, ErrorBox, Button } from "./ui";
import { canManage, localDate, roleLabel } from "./model.mjs";
import { claimPendingGoal } from "./control-model.mjs";
import { followupOriginDate } from "./smart-agenda-model.mjs";
import { HomeView, GoalSheet, CatchUp, Agenda, Profile, Calculators } from "./Workspace";
import {
  Roadmap,
  Lesson,
  Vault,
  Resources,
  ResourceDetail,
  Notebook,
  LockedPanel,
} from "./Learning";
import { Coach, Feedback } from "./Coach";
import { CourseCatalog, CoursePage } from "./Courses";
import CourseCms from "./CourseCms";
import { cmsPermissions } from "./course-model.mjs";
import { showPublicCover, coverAuthEntry, takePracticeIntent } from "./public-home-model.mjs";
import { resolveAccessView } from "./signup-role-model.mjs";
import { readVisitor, rememberVisitor, initialVisitor, VISITOR_CTA, VISITOR_LANDING } from "./visitor-model.mjs";
import { TourDiary } from "./TourVisits";
import LeadContact from "./LeadContact";
import GuestGoalsheet from "./GuestGoalsheet";
import {
  initialGuestGoalsheet,
  isGoalsheetRoute,
  migrateGuestGoalsheet,
  readGuestGoalsheetMode,
  rememberGuestGoalsheetMode,
  GUEST_GOALSHEET_HASH,
} from "./guest-goalsheet-model.mjs";
import PremiumInvite from "./PremiumInvite";
import { needsLeadContact, readLeadLocal } from "./lead-model.mjs";
import { Team, Admin } from "./Management";
import "./styles.css";
import "./fonts.css";
import "./training-design.css";
import "./access.css";
import "./guide.css";
import "./coach.css";
const SESSION = "sa.pilot.session",
  BASE = (import.meta.env.VITE_PILOT_API_BASE_URL || "").replace(/\/$/, "");
const nav = [
  ["home", "Home", Home],
  ["roadmap", "Roadmap", Route],
  ["coach", "AI Coach", Bot],
  ["vault", "Bóveda", LayoutGrid],
  ["profile", "Perfil", User],
];
function App() {
  const [token, setToken] = useState(() => localStorage.getItem(SESSION) || ""),
    [theme, setTheme] = useState(
      () => localStorage.getItem("sa.pilot.theme") || "dark",
    ),
    [user, setUser] = useState(null),
    [data, setData] = useState(null),
    [loading, setLoading] = useState(false),
    [error, setError] = useState(""),
    [revision, setRevision] = useState(0),
    [route, setRoute] = useState(() => location.hash.slice(1) || "home");
  const [unlock, setUnlock] = useState(null);
  // Goal Sheet sin registro (17-dic-2026): visitante sin sesión que usa el Goal Sheet en este navegador.
  const [gsGuest, setGsGuest] = useState(() =>
    ACCOUNT_REQUIRED && initialGuestGoalsheet({
      token: localStorage.getItem(SESSION) || "",
      hash: location.hash,
      stored: readGuestGoalsheetMode(sessionStorage),
    }),
  );
  const migratedFor = useRef("");
  const openBusy = useRef(false);
  const [opening, setOpening] = useState(false);
  const [openFailed, setOpenFailed] = useState(false);
  const [leadTick, setLeadTick] = useState(0);
  const [followupDate, setFollowupDate] = useState(null);
  useEffect(() => {
    if (route === "goalsheet" || route.startsWith("goalsheet/")) { history.replaceState(null, "", location.pathname + location.search + "#diary"); setRoute("diary"); return; }
    setFollowupDate(null);
  }, [route]);
  useEffect(() => { setFollowupDate(null); }, [user?.id]);
  const [guide, setGuideState] = useState(null),
    [guideOpen, setGuideOpen] = useState(false);
  // #courses y #course/:id se pueden abrir sin cuenta (modo invitado);
  // #cms lleva directo al acceso y vuelve al CMS después de iniciar sesión.
  const [guest, setGuest] = useState(() =>
    initialVisitor({
      token: localStorage.getItem(SESSION) || "",
      hash: location.hash,
      stored: readVisitor(sessionStorage),
      coursesGuest: /^#(?:courses|course\/[a-zA-Z0-9_-]+)$/.test(location.hash),
    }),
  ),
    [authEntry, setAuthEntry] = useState(() =>
      /^#cms(?:\/[a-zA-Z0-9_-]+)?$/.test(location.hash)
        ? { view: "login", destination: location.hash.slice(1) }
        : { view: "welcome", destination: "home" },
    );
  const currentToken = useRef(token);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("sa.pilot.theme", theme);
  }, [theme]);
  useEffect(() => {
    const change = () => {
      setRoute(location.hash.slice(1) || "home");
      if (ACCOUNT_REQUIRED && !currentToken.current && isGoalsheetRoute(location.hash)) {
        rememberGuestGoalsheetMode(sessionStorage, true);
        setGsGuest(true);
      }
      if (location.hash.startsWith("#access/")) setGuest(false);
      // Visitante que fue al acceso y vuelve (p. ej. «Volver» desde el login): sigue como visitante.
      else if (!currentToken.current && readVisitor(sessionStorage)) setGuest(true);
      window.scrollTo(0, 0);
    };
    addEventListener("hashchange", change);
    return () => removeEventListener("hashchange", change);
  }, []);
  const clear = useCallback(() => {
    currentToken.current = "";
    setGsGuest(false);
    rememberGuestGoalsheetMode(sessionStorage, false);
    localStorage.removeItem(SESSION);
    setToken("");
    setGuest(false);
    rememberVisitor(sessionStorage, false);
    setAuthEntry({ view: "welcome", destination: "home" });
    setUser(null);
    setData(null);
    setError("");
  }, []);
  const api = useCallback(
    async (path, options = {}) => {
      let response;
      const { responseType, ...request } = options;
      try {
        response = await fetch(BASE + path, {
          ...request,
          headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: "Bearer " + token } : {}),
            ...request.headers,
          },
        });
      } catch {
        throw Error(
          "No pudimos conectar con la academia. Comprueba la conexión e inténtalo de nuevo.",
        );
      }
      if (currentToken.current !== token)
        throw Error("La sesión cambió. Vuelve a abrir esta pantalla.");
      // Descargas (PDF de lecciones): se devuelve el archivo tal cual.
      if (response.ok && responseType === "blob") return response.blob();
      let payload;
      try {
        payload = await response.json();
      } catch {
        throw Error("El servicio no respondió correctamente.");
      }
      if (currentToken.current !== token)
        throw Error("La sesión cambió. Vuelve a abrir esta pantalla.");
      if (!response.ok) {
        if (response.status === 401 && token) clear();
        const detail = payload.detail;
        if (detail && typeof detail === "object" && !Array.isArray(detail))
          throw Object.assign(Error(detail.message || "No tienes acceso a esto."), detail, { status: response.status });
        throw Object.assign(Error(
          Array.isArray(detail)
            ? detail.map((x) => x.msg).join(". ")
            : detail ||
                payload.message ||
                "No fue posible completar la acción.",
        ), { status: response.status });
      }
      return payload.data || {};
    },
    [token, clear],
  );
  const refresh = () => setRevision((n) => n + 1);
  // Guía de inicio: estado por cuenta en este dispositivo (FTD guia-de-inicio).
  const setGuide = useCallback(
    (next) => {
      if (!user) return;
      setGuideState(next);
      try {
        localStorage.setItem(guideKey(user.id), JSON.stringify(next));
      } catch {}
    },
    [user],
  );
  useEffect(() => {
    if (!user) return setGuideState(null);
    try {
      setGuideState({ ...emptyGuide(), ...JSON.parse(localStorage.getItem(guideKey(user.id)) || "{}") });
    } catch {
      setGuideState(emptyGuide());
    }
  }, [user?.id]);
  useEffect(() => {
    if (!guide || !data) return;
    if (shouldAutoOpen(guide, route.split("/")[0])) {
      setGuide({ ...guide, seen: true });
      setGuideOpen(true);
      return;
    }
    const marked = markGuide(guide, routeEvent(route));
    if (marked !== guide) setGuide(marked);
  }, [guide, data, route, setGuide]);
  useEffect(() => {
    if (!token) return;
    let live = true;
    setLoading(true);
    setError("");
    (async () => {
      try {
        const me = await api("/api/mobile/me");
        // Un módulo bloqueado por plan no tumba la carga: devuelve vacío y la UI muestra el candado.
        // También 404: el admin pudo ocultar el módulo.
        const soft = (p, fallback) => api(p).catch((e) => (planError(e) || e.status === 404 ? fallback : Promise.reject(e)));
        const [
          dashboard,
          blueprint,
          history,
          resources,
          feedback,
          certifications,
          reminders,
          catalog,
          cmsSession,
        ] = await Promise.all([
          api("/api/dashboard/rep"),
          api("/api/blueprint/steps"),
          soft("/api/goalsheet/history", { entries: [], locked: true }),
          api("/api/resources"),
          api("/api/roleplay/submissions/mine"),
          api("/api/certifications/mine"),
          soft("/api/reminders/upcoming", { reminders: [] }),
          soft("/api/public/catalog", null),
          // Sin rol editorial el servidor responde 403/404: no es un error de carga.
          api("/api/cms/session").catch((e) => ([403, 404].includes(e.status) ? null : Promise.reject(e))),
        ]);
        if (live) {
          claimPendingGoal(me.user.id);
          setUser(me.user);
          setData({
            dashboard,
            steps: blueprint.steps,
            entries: history.entries,
            resources: resources.resources,
            submissions: feedback.submissions,
            decisions: certifications.decisions,
            reminders: reminders.reminders,
            catalog,
            cmsSession,
            goalsheetLocked: LICENSE_GATES_ENABLED && Boolean(history.locked),
          });
        }
      } catch (e) {
        if (live) setError(e.message);
      } finally {
        if (live) setLoading(false);
      }
    })();
    return () => {
      live = false;
    };
  }, [token, api, revision]);
  function login(value, destination = "home") {
    const intent = takePracticeIntent(sessionStorage);
    const target = intent || destination;
    currentToken.current = value;
    localStorage.setItem(SESSION, value);
    setToken(value);
    setGuest(false);
    rememberVisitor(sessionStorage, false);
    setGsGuest(false);
    rememberGuestGoalsheetMode(sessionStorage, false);
    location.hash =
      /^(home|roadmap|courses|cms|cms\/[a-zA-Z0-9_-]+|course\/[a-zA-Z0-9_-]+|coach|roleplay|roleplay\/[a-zA-Z0-9_-]+|vault|profile|goalsheet|notebook|diary|resources|resources\/(guides|scripts|audio)|calculators|team|admin|lesson\/[a-zA-Z0-9_-]+|resource\/[a-zA-Z0-9_-]+|(?:coach|agenda|diary)\/[0-9a-fA-F-]{36})$/.test(
        target,
      )
        ? target
        : "home";
  }
  function enterGuestGoalsheet() {
    if (currentToken.current) {
      location.hash = "goalsheet";
      return;
    }
    rememberGuestGoalsheetMode(sessionStorage, true);
    setGsGuest(true);
    setGuest(false);
    location.hash = GUEST_GOALSHEET_HASH.slice(1);
  }
  function guestGoalsheetAccess(view, destination) {
    // Lo capturado sigue en localStorage; después del acceso vuelve al Goal Sheet (o a la sección pedida).
    setAuthEntry({ view, destination: destination || "goalsheet" });
    location.hash = "access/" + view;
  }
  // Al entrar con cuenta, los tours del invitado pasan a su cuenta (sin pisar lo que ya tenía).
  useEffect(() => {
    if (!token || !user || !data || migratedFor.current === token) return;
    migratedFor.current = token;
    migrateGuestGoalsheet(api, localStorage)
      .then((result) => {
        if (result.uploaded > 0) refresh();
      })
      .catch(() => {});
  }, [token, user, data, api]);
  function enterCover(action) {
    const entry = coverAuthEntry(action, sessionStorage);
    setAuthEntry(entry);
    location.hash = "access/" + entry.view;
  }
  async function logout() {
    try {
      await api("/api/auth/logout", { method: "POST" });
    } catch {
    } finally {
      clear();
      location.hash = "home";
    }
  }
  // Entrada abierta (ACCOUNT_REQUIRED = false): abre la sesión de invitado sin pedir nada y entra a la app completa.
  async function startOpenSession(destination = "home") {
    if (currentToken.current || openBusy.current) return;
    openBusy.current = true;
    setOpening(true);
    try {
      const { token: opened } = await openGuestSession(api, localStorage);
      login(opened, destination);
    } catch {
      // Sin servidor (o límite de altas por minuto): se cae al modo visitante de siempre, sin tumbar la app.
      setOpenFailed(true);
      rememberVisitor(sessionStorage, true);
      setGuest(true);
      location.hash = VISITOR_LANDING;
    } finally {
      openBusy.current = false;
      setOpening(false);
    }
  }
  function enterVisitor() {
    // Con sesión abierta nunca se pasa a visitante.
    if (currentToken.current) {
      location.hash = VISITOR_LANDING;
      return;
    }
    if (!ACCOUNT_REQUIRED) {
      takePracticeIntent(sessionStorage); // entra al Tablero, no al Coach
      startOpenSession(VISITOR_LANDING);
      return;
    }
    rememberVisitor(sessionStorage, true);
    setGuest(true);
    location.hash = VISITOR_LANDING;
  }
  // Entrada abierta: cualquier ruta de la app sin sesión abre la sesión de invitado sola (la portada y #access quedan como están).
  const autoOpen = shouldAutoOpenSession({ accountRequired: ACCOUNT_REQUIRED, token, route, cover: route.split("/")[0] === "home", failed: openFailed });
  useEffect(() => {
    if (autoOpen) startOpenSession(route.split("/")[0] === "access" ? "home" : route);
  }, [autoOpen, route]);
  if (!token && (opening || autoOpen))
    return (
      <div className="startup" data-testid="open-session-loading">
        <a className="brand" href="pilot.html">
          <span className="brand-mark">sa</span>Sales Academy
        </a>
        <Loading />
      </div>
    );
  if (!token && gsGuest && !location.hash.startsWith("#access/"))
    return (
      <GuestGoalsheet
        route={route}
        theme={theme}
        toggleTheme={() => setTheme(theme === "dark" ? "light" : "dark")}
        onRegister={(destination) => guestGoalsheetAccess(resolveAccessView("register"), destination)}
        onLogin={(destination) => guestGoalsheetAccess("login", destination)}
      />
    );
  if (!token && guest)
    return (
      <GuestWorkspace
        route={route}
        api={api}
        theme={theme}
        toggleTheme={() => setTheme(theme === "dark" ? "light" : "dark")}
        onAccess={(destination) => {
          setAuthEntry({ view: "login", destination });
          setGuest(false);
          location.hash = "access/login";
        }}
        onRegister={(destination) => {
          const view = resolveAccessView("register");
          setAuthEntry({ view, destination });
          setGuest(false);
          location.hash = "access/" + view;
        }}
        onRestart={() => {
          setAuthEntry({ view: "intro", destination: route });
          setGuest(false);
          location.hash = "access/intro";
        }}
        onExit={() => {
          setGuest(false);
          rememberVisitor(sessionStorage, false);
          setAuthEntry({ view: "welcome", destination: "home" });
          location.hash = "home";
        }}
        visitorCta={VISITOR_CTA}
      />
    );
  if (!token && showPublicCover({ token, route, guest }))
    return (
      <PublicHome onEnter={enterCover} onGuestGoalsheet={ACCOUNT_REQUIRED ? enterGuestGoalsheet : undefined} />
    );
  if (!token)
    return (
      <Auth
        api={api}
        onLogin={login}
        initialView={authEntry.view}
        initialDestination={authEntry.destination}
        onVisitor={enterVisitor}
        onGuestGoalsheet={ACCOUNT_REQUIRED ? enterGuestGoalsheet : undefined}
        theme={theme}
        toggleTheme={() => setTheme(theme === "dark" ? "light" : "dark")}
      />
    );
  if (!user || !data)
    return (
      <div className="startup">
        <a className="brand" href="pilot.html">
          <span className="brand-mark">sa</span>Sales Academy
        </a>
        {loading ? (
          <Loading />
        ) : (
          <>
            <ErrorBox error={error} retry={refresh} />
            <Button secondary onClick={clear}>
              Volver al acceso
            </Button>
          </>
        )}
      </div>
    );
  // Plan gratis a cambio de correo + WhatsApp: si falta el WhatsApp (Google o cuentas previas), se pide antes de entrar.
  void leadTick;
  if (ACCOUNT_REQUIRED && needsLeadContact(user, readLeadLocal(localStorage, user.id)) && !/^cms(?:\/|$)/.test(route))
    return <LeadContact api={api} user={user} onDone={() => { setLeadTick((n) => n + 1); refresh(); }} onLogout={logout} />;
  const routeParts = route.split("/");
  const page = routeParts[0];
  const id = routeParts[1];
  const recordId = routeParts[2];
  const group = ["lesson", "courses", "course"].includes(page)
    ? "roadmap"
    : [
          "goalsheet",
          "notebook",
          "diary",
          "resources",
          "resource",
          "calculators",
        ].includes(page)
      ? "vault"
      : ["feedback", "roleplay"].includes(page)
        ? "coach"
        : page;
  const props = {
    api,
    user,
    data,
    refresh,
    revision,
    cmsSession: data.cmsSession,
    followupDate,
    onAddFollowup: (date) => {
      setFollowupDate(date);
      location.hash = "diary";
    },
    // Licencia desactivada: «Premium» no abre la hoja de activación; «gratis» (crear cuenta) sí.
    onLocked: (level) => { if (LICENSE_GATES_ENABLED || level === "gratis") setUnlock({ level }); },
    viewOnly: LICENSE_GATES_ENABLED && !hasActiveLicense(user),
    lockOf: (feature) => isLocked(user, feature),
    onLicense: () => {
      if (!LICENSE_GATES_ENABLED) return;
      // Con página de compra: se abre en otra pestaña y la hoja queda detrás con «Ya tengo un código».
      const url = purchaseUrl();
      if (url) window.open(url, "_blank", "noopener");
      setUnlock({ level: "premium" });
    },
    onGuideEvent: (event) => guide && setGuide(markGuide(guide, event)),
  };
  // Funciones que viven solo en el navegador: su nivel se aplica aquí con el catálogo del servidor.
  const gate = (itemId) => {
    const decision = itemAccess(data.catalog, itemId);
    if (decision.kind === "plan" && (LICENSE_GATES_ENABLED || decision.level !== "premium"))
      return <LockedPanel level={decision.level} onLocked={props.onLocked} back="vault" backLabel="Bóveda" />;
    if (decision.kind === "hidden")
      return <ErrorBox error="Este módulo no está disponible en tu academia." />;
    return null;
  };
  let content;
  switch (page) {
    case "home":
      content = (
        <>
          {props.viewOnly && <LicenseBanner onActivate={props.onLicense} />}
          {HOME_GUIDE_CARD_ENABLED && <GuideCard user={user} data={data} guide={guide} setGuide={setGuide} onOpen={() => setGuideOpen(true)} />}
          <HomeView {...props} />
          <PremiumInvite user={user} onLicense={props.onLicense} />
        </>
      );
      break;
    case "roadmap":
      content = <Roadmap {...props} />;
      break;
    case "lesson":
      content = <Lesson key={id} {...props} id={id} />;
      break;
    case "courses":
      content = <CourseCatalog {...props} />;
      break;
    case "course":
      content = <CoursePage key={id} {...props} id={id} />;
      break;
    case "cms":
      content = <CourseCms {...props} id={id} />;
      break;
    case "coach":
    case "roleplay":
      content = (
        <Coach
          {...props}
          user={user}
          initialTab={page === "roleplay" ? "practice" : "chat"}
          tourId={page === "coach" ? id : null}
          initialScenarioId={page === "roleplay" ? id : null}
        />
      );
      break;
    case "feedback":
      content = <Feedback {...props} />;
      break;
    case "vault":
      content = <Vault {...props} />;
      break;
    case "goalsheet":
      content = <>{props.lockOf("diary") && <LicenseBanner compact onActivate={props.onLicense} />}<TourDiary {...props} visitId={null} renderLegacyNotes={onCopyNote => gate("function:notebook") || <Notebook key={"legacy-diary" + user.id} {...props} diary onCopyNote={onCopyNote} />} /></>;
      break;
    case "agenda":
      content = (
        <>
          {props.lockOf("agenda") && <LicenseBanner compact onActivate={props.onLicense} />}
          <Agenda {...props} visitId={id} onAddFollowup={props.lockOf("agenda") ? props.onLicense : props.onAddFollowup} />
        </>
      );
      break;
    case "profile":
      content = (
        <Profile
          {...props}
          logout={logout}
          onUnlock={() => props.onLicense()}
          onGuide={guide ? () => setGuideOpen(true) : undefined}
          guideSlot={<GuideProfileCard user={user} data={data} guide={guide} setGuide={setGuide} onOpen={() => setGuideOpen(true)} />}
        />
      );
      break;
    case "notebook":
      content = gate("function:notebook") || <Notebook key={page + user.id} {...props} />;
      break;
    case "diary":
      content = <>{props.lockOf("diary") && <LicenseBanner compact onActivate={props.onLicense} />}<TourDiary {...props} visitId={id} renderLegacyNotes={onCopyNote => gate("function:notebook") || <Notebook key={"legacy-diary" + user.id} {...props} diary onCopyNote={onCopyNote} />} /></>;
      break;
    case "resources":
      content = <Resources {...props} kind={id} />;
      break;
    case "resource":
      content = <ResourceDetail key={id} {...props} id={id} />;
      break;
    case "calculators":
      content = gate("function:calculators") || <Calculators />;
      break;
    case "team":
      content = canManage(user) ? (
        <Team {...props} />
      ) : (
        <ErrorBox error="Tu cuenta no tiene acceso al espacio de equipo." />
      );
      break;
    case "admin":
      content = user.roles.includes("admin") ? (
        <Admin {...props} />
      ) : (
        <ErrorBox error="Tu cuenta no tiene acceso a administración." />
      );
      break;
    default:
      content = (
        <>
          <Header title="Esta pantalla no está disponible" />
          <a className="button" href="#home">
            Ir a Home
          </a>
        </>
      );
  }
  return (
    <div className={"app-shell" + (page === "agenda" ? " app-shell--smart-agenda" : ["coach", "roleplay"].includes(page) ? " app-shell--coach" : "")}>
      <aside className="sidebar">
        <a className="brand" href="#home">
          <span className="brand-mark">sa</span>
          <span>
            Sales Academy<small>TOP PRODUCER EDITION</small>
          </span>
        </a>
        <p className="nav-caption">TU ESPACIO</p>
        <nav>
          {nav.map(([key, label, Icon]) => (
            <a
              key={key}
              className={group === key ? "active" : ""}
              href={"#" + key}
            >
              <Icon size={20} />
              {label}
              <ChevronRight size={14} />
            </a>
          ))}
          {canManage(user) && (
            <>
              <p className="nav-caption">TU ORGANIZACIÓN</p>
              <a className={page === "team" ? "active" : ""} href="#team">
                <Users size={20} />
                Equipo
              </a>
            </>
          )}
          {user.roles.includes("admin") && (
            <a className={page === "admin" ? "active" : ""} href="#admin">
              <ShieldCheck size={20} />
              Administración
            </a>
          )}
          {cmsPermissions(data.cmsSession).edit && (
            <a className={page === "cms" ? "active" : ""} href="#cms">
              <BookOpen size={20} /> CMS de cursos
            </a>
          )}
        </nav>
        <div className="sidebar-coach">
          <Bot size={28} />
          <h3>
            Una práctica.
            <br />
            Un paso adelante.
          </h3>
          <a href="#roleplay">
            Entrenar ahora <ChevronRight size={15} />
          </a>
        </div>
        <div className="account">
          <span className="avatar">{user.display_name.slice(0, 1)}</span>
          <div>
            <strong>{user.display_name}</strong>
            <small>{roleLabel(user)}</small>
          </div>
          <button aria-label="Cerrar sesión" onClick={logout}>
            <LogOut size={18} />
          </button>
        </div>
      </aside>
      <main className="main">
        <header className="topbar">
          <a className="mobile-brand brand" href="#home">
            <span className="brand-mark">SA</span><span>Sales Academy<small className="pilot-brand-subtitle">Edición Top Producer</small></span>
          </a>
          <span className="top-label">TU MÉTODO. TU CRECIMIENTO.</span>
          <div className="top-actions"><InstallButton /><a className="pilot-method-link" href="#roadmap">Método</a>
            <a href="#agenda" aria-label="Abrir agenda">
              <CalendarDays size={20} />
            </a>
            <button
              aria-label="Cambiar tema"
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            >
              {theme === "dark" ? <Sun size={20} /> : <Moon size={20} />}
            </button>
            <a className="avatar" href="#profile" aria-label="Abrir perfil">
              {user.display_name.slice(0, 1)}
            </a>
          </div>
        </header>
        <div className="content" key={user.id}>
          <ErrorBox error={error} retry={refresh} />
          {loading && (
            <div className="refreshing" role="status">
              Actualizando…
            </div>
          )}
          {content}
        </div>
        <footer className="app-footer">
          Sales Academy <span>by AgenticOS</span>
        </footer>
      </main>
      {guideOpen && guide && (
        <GuideSheet user={user} data={data} guide={guide} setGuide={setGuide} onClose={() => setGuideOpen(false)} />
      )}
      {unlock && (
        <UnlockSheet
          api={api}
          signedIn
          level={unlock.level}
          onClose={() => setUnlock(null)}
          onUnlocked={() => {
            setUnlock(null);
            refresh();
          }}
        />
      )}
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
createRoot(document.getElementById("root")).render(<App />);
