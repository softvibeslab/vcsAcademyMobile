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
import { PlanCard } from "./Access";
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
export function Profile({ user, data, api, logout, onUnlock, guideSlot, cmsSession, lockOf, onLicense }) {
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
  return (
    <>
      <Header
        eyebrow="TU ESPACIO"
        title="Perfil y progreso"
        subtitle="Personaliza tu objetivo y administra tu acceso."
      />
      <PlanCard user={user} data={data} onUnlock={onUnlock} />
      {guideSlot}
      <div className="two-col">
        <Card>
          <div className="profile-identity">
            <span className="avatar large">
              {user.display_name.slice(0, 1)}
            </span>
            <h2>{user.display_name}</h2>
            <p>{user.email}</p>
            <span className="chip">{roleLabel(user)}</span>
          </div>
          <div className="list-row">
            <span>Módulos completados</span>
            <strong>
              {data.steps.filter((s) => s.status === "completed").length} / 11
            </strong>
          </div>
          <div className="list-row">
            <span>Prácticas enviadas</span>
            <strong>{data.submissions.length}</strong>
          </div>
          <div className="list-row">
            <span>Certificación</span>
            <strong>{data.decisions[0]?.status || "En progreso"}</strong>
          </div>
          {canManage(user) && (
            <a className="button secondary" href="#team">
              <Users size={18} /> Abrir mi equipo
            </a>
          )}
          {user.roles.includes("admin") && (
            <a className="button secondary" href="#admin">
              <ShieldCheck size={18} /> Administración
            </a>
          )}
          {["admin", "editor"].includes(cmsSession?.role) && (
            <a className="button secondary" href="#cms">CMS de cursos</a>
          )}
          <Button secondary onClick={logout}>
            Cerrar sesión
          </Button>
        </Card>
        <div className="stack">
          <Card>
            <h2>Meta del mes</h2>
            <p className="muted">
              Se conserva en este navegador para tu cuenta.
            </p>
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
              <Field
                label="Mes"
                type="month"
                required
                value={goal.month}
                onChange={(e) => setGoal({ ...goal, month: e.target.value })}
              />
              <Field
                label="Volumen objetivo · USD"
                type="number"
                min="1"
                step="0.01"
                required
                value={goal.amount}
                onChange={(e) => setGoal({ ...goal, amount: e.target.value })}
              />
              <ActionStatus action={goalAction} />
              <Button disabled={goalAction.busy}>Guardar meta</Button>
              </fieldset>
            </form>
          </Card>
          <Card>
            <h2>Cambiar contraseña</h2>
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
              <Field
                label="Contraseña actual"
                type="password"
                autoComplete="current-password"
                required
                value={oldPassword}
                onChange={(e) => setOldPassword(e.target.value)}
              />
              <Field
                label="Nueva contraseña"
                type="password"
                autoComplete="new-password"
                minLength="8"
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
              <ActionStatus action={action} />
              <Button secondary disabled={action.busy}>
                Actualizar contraseña
              </Button>
            </form>
          </Card>
        </div>
      </div>
    </>
  );
}
