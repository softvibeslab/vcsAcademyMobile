import React, { useState, useEffect } from "react";
import Onboarding from "./Onboarding";
import {
  ArrowRight,
  Check,
  ShieldCheck,
  Eye,
  EyeOff,
} from "lucide-react";
import { Button, Field, useAction, ActionStatus } from "./ui";
import { RegisterForm } from "./Access";
import GoogleButton from "./GoogleButton";
import { GUEST_GOALSHEET_COPY } from "./guest-goalsheet-model.mjs";
import { readSignupRole, rememberSignupRole, signupRoleInfo, SHOW_REGISTER_SCREEN, SKIP_AUTH_AFTER_PROFILE, resolveAccessView } from "./signup-role-model.mjs";
const views = [
  "welcome",
  "intro",
  "profile",
  "goal",
  "login",
  "forgot",
  "sent",
  "reset",
  "register",
];
function readView(fallback) {
  const [group, view] = location.hash.slice(1).split("/");
  return group === "access" && views.includes(view) ? resolveAccessView(view) : fallback;
}
export default function Auth({
  api,
  onLogin,
  theme,
  toggleTheme,
  initialView = "welcome",
  initialDestination = "home",
  onVisitor,
  onGuestGoalsheet,
}) {
  const [view, setViewState] = useState(() => readView(initialView)),
    [destination, setDestination] = useState(initialDestination),
    [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [confirmPassword, setConfirmPassword] = useState(""),
    [show, setShow] = useState(false),
    [role, setRoleState] = useState(() => readSignupRole(localStorage)),
    [reset, setReset] = useState(""),
    [loginOrigin, setLoginOrigin] = useState(
      initialView === "login" ? "home" : "welcome",
    );
  const action = useAction();
  function setView(next) {
    next = resolveAccessView(next);
    action.reset();
    setViewState(next);
    location.hash = "access/" + next;
  }
  function loginFrom(origin, target = destination) {
    setLoginOrigin(origin);
    setDestination(target);
    setPassword("");
    setView("login");
  }
  useEffect(() => {
    // Registro oculto: #access/register directo se redirige a #access/login (sin dejar entrada en el historial).
    const redirectHiddenRegister = () => {
      if (SHOW_REGISTER_SCREEN || !/^#access\/register(?:[/?].*)?$/.test(location.hash)) return;
      history.replaceState(null, "", location.pathname + location.search + "#access/login");
    };
    redirectHiddenRegister();
    const change = () => {
      redirectHiddenRegister();
      setViewState(readView(initialView));
      action.reset();
    };
    addEventListener("hashchange", change);
    return () => removeEventListener("hashchange", change);
  }, [initialView]);
  async function submit(e) {
    e.preventDefault();
    await action.run(
      async () => {
        if (view === "login") {
          const d = await api("/api/auth/login", {
            method: "POST",
            body: JSON.stringify({ email, password }),
          });
          onLogin(d.token, destination);
          return;
        }
        if (view === "forgot") {
          const d = await api("/api/auth/forgot-password", {
            method: "POST",
            body: JSON.stringify({ email }),
          });
          setReset(d.reset_token || "");
          setView("sent");
          return;
        }
        if (password !== confirmPassword)
          throw Error("Las contraseñas no coinciden.");
        await api("/api/auth/reset-password", {
          method: "POST",
          body: JSON.stringify({ token: reset, new_password: password }),
        });
        setPassword("");
        setConfirmPassword("");
        setReset("");
        setView("login");
      },
      view === "reset"
        ? "Contraseña actualizada. Ya puedes iniciar sesión."
        : "",
    );
  }
  const setRole = (next) => setRoleState(rememberSignupRole(localStorage, next));
  const goHome = () => {
    location.hash = "home";
  };
  if (["welcome", "intro", "profile", "goal"].includes(view)) return <Onboarding {...{view,setView,role,setRole,loginFrom,goHome,theme,toggleTheme,onVisitor}}/>;
  return (
    <div className="auth-page">
      <div className="auth-top">
        <button className="brand" onClick={() => setView("welcome")}>
          <span className="brand-mark">sa</span>Sales Academy
        </button>
        <button className="text-button" onClick={toggleTheme}>
          {theme === "dark" ? "Modo claro" : "Modo oscuro"}
        </button>
      </div>
      <div className="auth-layout">
        <section className="auth-story">
          <span className="chip">TOP PRODUCER EDITION</span>
          <h1>
            Tu siguiente nivel
            <br />
            empieza con
            <br />
            <em>una conversación.</em>
          </h1>
          <p>
            Entrena tu método. Conoce tus resultados.
            <br />
            Llega preparado a cada presentación.
          </p>
          <div className="story-pillars">
            <span>
              <Check size={16} /> Un método de 11 pasos
            </span>
            <span>
              <Check size={16} /> Práctica con contexto
            </span>
            <span>
              <Check size={16} /> Tu progreso, en un lugar
            </span>
          </div>
          <div className="auth-signature">
            SALES ACADEMY <span>by AgenticOS</span>
          </div>
        </section>
        <section className="auth-card" key={view}>
          {view === "register" && (
            <RegisterForm
              api={api}
              onLogin={onLogin}
              destination={destination === "home" ? "roadmap" : destination}
              onSignIn={() => loginFrom("register")}
              onGuestGoalsheet={onGuestGoalsheet}
              onBack={() => setView("profile")}
              roleLabel={signupRoleInfo(role).short}
              roleNote={role === "manager" ? "Tu cuenta empieza con acceso de representante; el acceso de equipo lo habilita un administrador." : ""}
            />
          )}
          {["login", "forgot", "reset"].includes(view) && (
            <>
              <span className="icon-badge">
                <ShieldCheck size={28} />
              </span>
              <h2>
                {view === "login"
                  ? "Bienvenido de nuevo."
                  : view === "forgot"
                    ? "Recupera tu acceso."
                    : "Define tu nueva clave."}
              </h2>
              <p>
                {view === "login"
                  ? destination === "home"
                    ? "Continúa donde lo dejaste."
                    : "Inicia sesión para continuar en " +
                      ({
                        roadmap: "Roadmap",
                        coach: "AI Sales Coach",
                        roleplay: "Roleplay",
                        vault: "Bóveda",
                        team: "tu equipo",
                        admin: "tu academia",
                      }[destination] || "tu espacio") +
                      "."
                  : view === "forgot"
                    ? "Usa el correo asociado a tu academia."
                    : "Escribe tu nueva contraseña en ambos campos."}
              </p>
              <form onSubmit={submit}>
                {view !== "reset" && (
                  <Field
                    label="Correo electrónico"
                    type="email"
                    autoComplete="username"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                )}
                {view !== "forgot" && (
                  <Field label="Contraseña">
                    <div className="password-field">
                      <input
                        aria-label="Contraseña"
                        required
                        type={show ? "text" : "password"}
                        minLength={view === "reset" ? 8 : undefined}
                        autoComplete={
                          view === "reset" ? "new-password" : "current-password"
                        }
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                      />
                      <button
                        type="button"
                        aria-label={
                          show ? "Ocultar contraseña" : "Mostrar contraseña"
                        }
                        onClick={() => setShow(!show)}
                      >
                        {show ? <EyeOff size={18} /> : <Eye size={18} />}
                      </button>
                    </div>
                  </Field>
                )}
                {view === "reset" && (
                  <Field
                    label="Confirmar contraseña"
                    type={show ? "text" : "password"}
                    autoComplete="new-password"
                    minLength={8}
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                  />
                )}
                {view === "login" && (
                  <button
                    type="button"
                    className="text-button forgot-link"
                    onClick={() => {
                      setReset("");
                      setView("forgot");
                    }}
                  >
                    ¿Olvidaste tu contraseña?
                  </button>
                )}
                <ActionStatus action={action} />
                <Button disabled={action.busy}>
                  {action.busy
                    ? "Un momento…"
                    : view === "login"
                      ? "Iniciar sesión"
                      : view === "forgot"
                        ? "Solicitar recuperación"
                        : "Guardar contraseña"}
                  <ArrowRight size={17} />
                </Button>
              </form>
              {view === "login" && (
                <GoogleButton
                  api={api}
                  acceptPrivacy
                  onSession={(d) => onLogin(d.token, destination)}
                  note={
                    <>
                      Si aún no tienes cuenta, la creamos con tu correo de Google
                      y aceptas el <a href="/privacidad/">aviso de privacidad</a>{" "}
                      y los <a href="/terminos/">términos</a>.
                    </>
                  }
                />
              )}
              {view === "reset" && (
                <button
                  className="text-button"
                  onClick={() => setView("forgot")}
                >
                  Solicitar nuevo enlace
                </button>
              )}
              <button
                className="text-button"
                onClick={() =>
                  view === "login" && loginOrigin === "home"
                    ? goHome()
                    : setView(view === "login" ? loginOrigin : "login")
                }
              >
                {view === "login" ? "Volver" : "Volver al inicio de sesión"}
              </button>
              {view === "login" && SHOW_REGISTER_SCREEN && (
                <>
                  <br />
                  <button
                    className="text-button"
                    onClick={() => setView("register")}
                  >
                    Crear cuenta gratis
                  </button>
                </>
              )}
              {view === "login" && onGuestGoalsheet && (
                <>
                  <br />
                  <button type="button" className="text-button gs-guest-access-link" data-testid="login-guest-goalsheet" onClick={onGuestGoalsheet}>
                    {GUEST_GOALSHEET_COPY.accessCta}
                  </button>
                </>
              )}
            </>
          )}
          {view === "sent" && (
            <>
              <span className="icon-badge">
                <Check />
              </span>
              <h2>Solicitud recibida.</h2>
              <p>
                Si la cuenta existe, se generaron instrucciones para recuperar
                el acceso.
              </p>
              <div className="notice">
                {reset
                  ? "Puedes usar el enlace local de recuperación."
                  : "Comprueba el correo indicado o vuelve al acceso."}
              </div>
              {reset && (
                <Button
                  onClick={() => {
                    setPassword("");
                    setConfirmPassword("");
                    setView("reset");
                  }}
                >
                  Usar enlace local de recuperación
                </Button>
              )}
              <Button secondary onClick={() => setView("forgot")}>
                Solicitar nuevo enlace
              </Button>
              <button className="text-button" onClick={() => setView("login")}>
                Volver al inicio de sesión
              </button>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
