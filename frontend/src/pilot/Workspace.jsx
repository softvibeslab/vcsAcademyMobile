import React, { useState } from "react";
import {
  ArrowRight,
  Target,
  CalendarDays,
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
import { GadgetPanel } from "./GadgetPanel";
import { cmsPermissions } from "./course-model.mjs";
import { controlModel, readMonthlyGoal, ZERO_COUNT, ZERO_MONEY } from "./control-model.mjs";
import { LicenseBanner } from "./License";
import { SmartAgenda } from "./SmartAgenda";
export { GoalSheet, CatchUp } from "./Goalsheet.jsx";
export { Calculators } from "./Calculators.jsx";
import {
  periodEntries,
  metricsFor,
  localDate,
  money,
  canManage,
  roleLabel,
} from "./model.mjs";

function ChannelBoard({ metrics, hasData = true }) {
  const num = (v) => (hasData ? v || 0 : ZERO_COUNT);
  const usd = (v) => (hasData ? money(v || 0) : ZERO_MONEY);
  const channels = metrics.channels || {};
  const rows = [["agency", "Agencia", channels.agency], ["partners", "Socios", channels.partners]];
  if (channels.unassigned) rows.push(["unassigned", "Sin canal", channels.unassigned]);
  return <Card className="pilot-channel-card" id="distribucion-canal"><div className="section-heading"><div><h2>Distribución por canal</h2><p>Agencia y Socios, según cada tour</p></div><span className="chip">Canal / Origen</span></div><div className="gs-channel-table">{rows.map(([key, label, bucket]) => <div className="gs-channel-row" key={key}><strong>{label}</strong><div><small>Tours</small><b className={hasData ? "" : "cc-zero-ch"}>{num(bucket?.qualifiedTours)}</b></div><div><small>Ventas</small><b className={hasData ? "" : "cc-zero-ch"}>{num(bucket?.salesCount)}</b></div><div><small>Volumen</small><b className={hasData ? "" : "cc-zero-ch"}>{usd(bucket?.volume)}</b></div></div>)}</div>{channels.unassigned ? <p className="fine-print">Sin canal agrupa tours sin origen. Esas ventas y ese volumen no se suman a Agencia ni a Socios.</p> : <p className="fine-print">Cada tour puede marcar Agencia o Socios. Si no lleva canal, no se atribuye a ninguno.</p>}<div className={"pilot-home-total" + (hasData ? "" : " cc-zero-ch")}>Totales del periodo: {num(metrics.qualifiedTours)} tours · {num(metrics.salesCount)} ventas · {usd(metrics.volume)} USD</div></Card>;
}
function readGoal(id) {
  try {
    return JSON.parse(localStorage.getItem("sa.pilot.goal." + id) || "{}");
  } catch {
    return {};
  }
}
export function HomeView({ user, data, onLicense, onLocked, cmsSession }) {
 const [period,setPeriod]=useState('month');
 const goal=readMonthlyGoal(user.id);
 const model=controlModel({entries:data.entries||[],goal,period});
 const entries=periodEntries(data.entries,period), metrics=metricsFor(entries);
 const insight=data.entries.find(e=>e.smart_agent_insight)?.smart_agent_insight;
 const completed=data.steps.filter(s=>s.status==='completed').length;
 return <div className="pilot-home-page">
  <Header title="Mi desempeño" subtitle="Tu actividad y resultados del Goal Sheet"/>
  <div className="segmented pilot-periods">{[['today','Hoy'],['week','Semana'],['month','Mes']].map(([value,label])=><button key={value} className={period===value?'selected':''} onClick={()=>setPeriod(value)}>{label}</button>)}</div>
  <div className="pilot-period-label"><span>Periodo visualizado:</span><span className="chip">{period==='today'?'Hoy':period==='week'?'Semana actual':'Mes actual'}</span></div>
  <ControlDashboard model={model} gadgets={<GadgetPanel model={model} data={data} user={user} canManage={canManage(user)} cmsEdit={cmsPermissions(cmsSession).edit} onLicense={onLicense} onLocked={onLocked} />} />
  <ChannelBoard metrics={metrics} hasData={entries.length > 0} />
  <Card className="pilot-followups"><div className="section-heading"><div><h2>Follow-ups pendientes</h2><p>Tus siguientes pasos</p></div><a href="#agenda" className="chip">Ver agenda</a></div>{data.reminders.length?data.reminders.slice(0,3).map(r=><div className="list-row" key={r.id}><CalendarDays size={18}/><div><strong>{r.note||'Seguimiento pendiente'}</strong><small>{r.follow_up_date}</small></div></div>):<p className="muted">No tienes seguimientos pendientes. Puedes agregarlos desde el Goal Sheet.</p>}</Card>
  <Card className="pilot-home-coach"><div className="section-heading"><div><h2>Recomendaciones del AI Coach</h2><p>A partir de tu práctica y reflexión</p></div><span className="pilot-tag">AI COACH</span></div><div className="pilot-coach-flow">Tu feedback en Smart Diary → AI Sales Coach → Siguiente práctica</div><section className="pilot-coach-recommendation"><h3>{insight?'Tu siguiente mejora':'Prepara tu próxima conversación'}</h3><p>{insight||'Comparte una objeción o una situación de tu última presentación para practicar con el coach.'}</p><a className="button secondary" href="#coach">Practicar con AI Coach <ArrowRight size={16}/></a></section><a className="pilot-vault-link" href="#roadmap">Continuar entrenamiento · {completed} de {data.steps.length} módulos <ArrowRight size={16}/></a></Card>
  <Card className="pilot-home-goalsheet"><div className="pilot-vault-heading"><span className="tile-icon"><Target size={22}/></span><div><h2>Completar Smart Goal Sheet</h2><p>Cuestionarios en Bóveda → Smart Goal Sheet</p></div></div><a className="button" href="#goalsheet">Ir a Smart Goal Sheet <ArrowRight size={18}/></a></Card>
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
