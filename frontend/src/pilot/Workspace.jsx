import React, { useState } from "react";
import {
  ArrowRight,
  Users,
  ShieldCheck,
} from "lucide-react";
import {
  Header,
  Card,
  Button,
  Field,
  Back,
  useAction,
  ActionStatus,
} from "./ui";
import { planSummary } from "./access-model.mjs";
import { tierOf } from "./license-tier.mjs";
import { ProfileHero, ProfileSection, ProfileRow, PreferencesSection, HelpSection, TierBadge } from "./ProfileParts";
import { KeyRound, LogOut, Sparkles, Target, BookOpen, ChevronRight } from "lucide-react";
import { ControlDashboard } from "./ControlDashboard";
import { controlModel, readMonthlyGoal } from "./control-model.mjs";
import { LicenseBanner } from "./License";
import { SmartAgenda } from "./SmartAgenda";
export { GoalSheet, CatchUp } from "./Goalsheet.jsx";
export { Calculators } from "./Calculators.jsx";
import {
  localDate,
  canManage,
  roleLabel,
  periodEntries,
  metricsFor,
} from "./model.mjs";

function readGoal(id) {
  try {
    return JSON.parse(localStorage.getItem("sa.pilot.goal." + id) || "{}");
  } catch {
    return {};
  }
}
export function HomeView({ user, data }) {
 const [period,setPeriod]=useState('month');
 const goal=readMonthlyGoal(user.id);
 const model=controlModel({entries:data.entries||[],goal,period});
 const insight=data.entries.find(e=>e.smart_agent_insight)?.smart_agent_insight;
 const completed=data.steps.filter(s=>s.status==='completed').length;
 return <div className="pilot-home-page">
  <Header title="Mi desempeño" subtitle="Tu actividad y resultados del Goal Sheet"/>
  <div className="segmented pilot-periods">{[['today','Hoy'],['week','Semana'],['month','Mes']].map(([value,label])=><button key={value} className={period===value?'selected':''} onClick={()=>setPeriod(value)}>{label}</button>)}</div>
  <div className="pilot-period-label"><span>Periodo visualizado:</span><span className="chip">{period==='today'?'Hoy':period==='week'?'Semana actual':'Mes actual'}</span></div>
  <ControlDashboard model={model} reminders={data.reminders || []} coachCard={<Card className="pilot-home-coach"><div className="section-heading"><div><h2>Recomendaciones del AI Coach</h2><p>A partir de tu práctica y reflexión</p></div><span className="pilot-tag">AI COACH</span></div><div className="pilot-coach-flow">Tu feedback en Smart Diary → AI Sales Coach → Siguiente práctica</div><section className="pilot-coach-recommendation"><h3>{insight?'Tu siguiente mejora':'Prepara tu próxima conversación'}</h3><p>{insight||'Comparte una objeción o una situación de tu última presentación para practicar con el coach.'}</p><a className="button secondary" href="#coach">Practicar con AI Coach <ArrowRight size={16}/></a></section><a className="pilot-vault-link" href="#roadmap">Continuar entrenamiento · {completed} de {data.steps.length} módulos <ArrowRight size={16}/></a></Card>} />
 </div>;
}
export function Agenda(props) {
  return <SmartAgenda {...props} />;
}
export function Profile({ user, data, api, logout, onUnlock, guideSlot, cmsSession, lockOf, onLicense, onGuide }) {
  const goalLocked = Boolean(lockOf?.("goal"));
  const [goal, setGoal] = useState(() => ({
      month: localDate().slice(0, 7),
      amount: "",
      ...readGoal(user.id),
    })),
    [oldPassword, setOldPassword] = useState(""),
    [newPassword, setNewPassword] = useState("");
  const action = useAction(),
    goalAction = useAction();
  const tier = tierOf(user);
  const monthEntries = periodEntries(data.entries || [], "month");
  const metrics = metricsFor(monthEntries);
  const hasData = monthEntries.length > 0;
  const monthlyGoal = readMonthlyGoal(user.id);
  const steps = data.steps || [];
  const completed = steps.filter((s) => s.status === "completed").length;
  const totalSteps = steps.length || 11;
  const zero = (has) => (has ? "" : " pf-zero");
  return (
    <div className="pf">
      <ProfileHero name={user.display_name} email={user.email} role={roleLabel(user)} tier={tier} />

      <section className="pf-stats" aria-label="Tu progreso">
        <a className="pf-stat" href="#roadmap"><small>ROADMAP</small><b className={zero(completed > 0)}>{completed}<i> / {totalSteps}</i></b><span>módulos</span></a>
        <a className="pf-stat" href="#home"><small>META DEL MES</small><b className={zero(monthlyGoal > 0)}>{monthlyGoal > 0 ? (monthlyGoal >= 10000 ? "$" + (Math.round(monthlyGoal / 100) / 10).toLocaleString("en-US") + "k" : "$" + Math.round(monthlyGoal).toLocaleString("en-US")) : "$00"}</b><span>{monthlyGoal > 0 ? (monthlyGoal >= 10000 ? "$" + Math.round(monthlyGoal).toLocaleString("en-US") + " USD" : "USD") : "sin definir"}</span></a>
        <a className="pf-stat" href="#home"><small>% DE CIERRE</small><b className={zero(hasData)}>{hasData ? Math.round(metrics.closingPercent || 0) + "%" : "00%"}</b><span>del mes</span></a>
      </section>
      <div className="pf-progress" aria-hidden="true"><i style={{ width: Math.round((completed / totalSteps) * 100) + "%" }} /></div>

      <ProfileSection title="Licencia" icon={Sparkles} className="pf-license">
        <div className="pf-license-body">
          <div className="pf-license-top"><TierBadge tier={tier} /><strong>{tier === "staff" ? "Acceso completo del equipo" : tier === "premium" ? "Licencia Premium activa" : "Modo vista"}</strong></div>
          {data.catalog?.items && <p>Tienes acceso a {planSummary(data.catalog)?.open ?? 0} de {planSummary(data.catalog)?.total ?? 0} módulos.</p>}
          {tier === "premium" && <p>{user.plan_expires_at ? "Premium vence el " + user.plan_expires_at + "." : "Premium sin vencimiento."}</p>}
          {tier === "gratis" && <p>Puedes ver toda la app; para guardar tus datos activa tu licencia.</p>}
          {tier === "gratis" && (
            <Button onClick={onUnlock}><Sparkles size={16} /> Activar mi licencia</Button>
          )}
        </div>
      </ProfileSection>

      {guideSlot}

      <ProfileSection title="Metas" icon={Target}>
        <div className="pf-form">
          <h3>Meta del mes</h3>
          <p className="muted">Se conserva en este navegador para tu cuenta.</p>
          {goalLocked && <LicenseBanner compact onActivate={onLicense} />}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (goalLocked) return onLicense?.();
              goalAction.run(async () => {
                if (Number(goal.amount) <= 0)
                  throw Error("La meta debe ser mayor a cero.");
                localStorage.setItem(
                  "sa.pilot.goal." + user.id,
                  JSON.stringify(goal),
                );
              }, "Meta guardada en este navegador.");
            }}
          >
            <fieldset className="pilot-license-fieldset" disabled={goalLocked}>
            <Field label="Mes" type="month" required value={goal.month} onChange={(e) => setGoal({ ...goal, month: e.target.value })} />
            <Field label="Volumen objetivo · USD" type="number" min="1" step="0.01" required value={goal.amount} onChange={(e) => setGoal({ ...goal, amount: e.target.value })} />
            <ActionStatus action={goalAction} />
            <Button disabled={goalAction.busy}>Guardar meta</Button>
            </fieldset>
          </form>
        </div>
      </ProfileSection>

      <ProfileSection title="Cuenta" icon={KeyRound}>
        <details className="pf-details">
          <summary className="pf-row"><span className="pf-row-icon"><KeyRound size={17} aria-hidden="true" /></span><span className="pf-row-copy"><strong>Cambiar contraseña</strong><small>{user.email}</small></span><ChevronRight size={16} className="pf-row-chev" aria-hidden="true" /></summary>
          <div className="pf-form">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                action.run(async () => {
                  await api("/api/auth/change-password", {
                    method: "POST",
                    body: JSON.stringify({
                      current_password: oldPassword,
                      new_password: newPassword,
                    }),
                  });
                  setOldPassword("");
                  setNewPassword("");
                }, "Contraseña actualizada.");
              }}
            >
              <Field label="Contraseña actual" type="password" autoComplete="current-password" required value={oldPassword} onChange={(e) => setOldPassword(e.target.value)} />
              <Field label="Nueva contraseña" type="password" autoComplete="new-password" minLength="8" required value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
              <ActionStatus action={action} />
              <Button secondary disabled={action.busy}>Actualizar contraseña</Button>
            </form>
          </div>
        </details>
        {(canManage(user) || user.roles.includes("admin") || ["admin", "editor"].includes(cmsSession?.role)) && (
          <>
            {canManage(user) && <ProfileRow icon={Users} label="Mi equipo" href="#team" />}
            {user.roles.includes("admin") && <ProfileRow icon={ShieldCheck} label="Administración" href="#admin" />}
            {["admin", "editor"].includes(cmsSession?.role) && <ProfileRow icon={BookOpen} label="CMS de cursos" href="#cms" />}
          </>
        )}
      </ProfileSection>

      <PreferencesSection />
      <HelpSection onGuide={onGuide} />

      <button type="button" className="pf-logout" onClick={logout}><LogOut size={17} aria-hidden="true" /> Cerrar sesión</button>
    </div>
  );
}
