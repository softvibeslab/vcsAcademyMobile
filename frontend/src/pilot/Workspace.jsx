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
import { SmartAgenda } from "./SmartAgenda";
export { GoalSheet, CatchUp } from "./Goalsheet.jsx";
import {
  periodEntries,
  metricsFor,
  localDate,
  money,
  canManage,
  roleLabel,
} from "./model.mjs";

function ChannelBoard({ metrics }) {
  const channels = metrics.channels || {};
  const rows = [["agency", "Agencia", channels.agency], ["partners", "Socios", channels.partners]];
  if (channels.unassigned) rows.push(["unassigned", "Sin canal", channels.unassigned]);
  return <Card className="pilot-channel-card" id="distribucion-canal"><div className="section-heading"><div><h2>Distribución por canal</h2><p>Agencia y Socios, según cada tour</p></div><span className="chip">Canal / Origen</span></div><div className="gs-channel-table">{rows.map(([key, label, bucket]) => <div className="gs-channel-row" key={key}><strong>{label}</strong><div><small>Tours</small><b>{bucket?.qualifiedTours || 0}</b></div><div><small>Ventas</small><b>{bucket?.salesCount || 0}</b></div><div><small>Volumen</small><b>{money(bucket?.volume || 0)}</b></div></div>)}</div>{channels.unassigned ? <p className="fine-print">Sin canal agrupa tours sin origen. Esas ventas y ese volumen no se suman a Agencia ni a Socios.</p> : <p className="fine-print">Cada tour puede marcar Agencia o Socios. Si no lleva canal, no se atribuye a ninguno.</p>}<div className="pilot-home-total">Totales del periodo: {metrics.qualifiedTours} tours · {metrics.salesCount} ventas · {money(metrics.volume)} USD</div></Card>;
}
function readGoal(id) {
  try {
    return JSON.parse(localStorage.getItem("sa.pilot.goal." + id) || "{}");
  } catch {
    return {};
  }
}
export function HomeView({ user, data }) {
 const [period,setPeriod]=useState('month');
 const entries=periodEntries(data.entries,period), metrics=metricsFor(entries),goal=readGoal(user.id);
 const activeGoal=goal.month===localDate().slice(0,7)?Number(goal.amount)||0:0;
 const monthVolume=metricsFor(periodEntries(data.entries,'month')).volume;
 const percent=activeGoal?Math.round(monthVolume/activeGoal*100):0;
 const insight=data.entries.find(e=>e.smart_agent_insight)?.smart_agent_insight;
 const completed=data.steps.filter(s=>s.status==='completed').length;
 return <div className="pilot-home-page">
  <Header title="Mi desempeño" subtitle="Tu actividad y resultados del Goal Sheet"/>
  <div className="segmented pilot-periods">{[['today','Hoy'],['week','Semana'],['month','Mes']].map(([value,label])=><button key={value} className={period===value?'selected':''} onClick={()=>setPeriod(value)}>{label}</button>)}</div>
  <div className="pilot-period-label"><span>Periodo visualizado:</span><span className="chip">{period==='today'?'Hoy':period==='week'?'Semana actual':'Mes actual'}</span></div>
  <Card className="pilot-goal-summary"><div className="section-heading"><h2>MI GOAL</h2><a href="#profile" className="chip">{activeGoal?'Ajustar meta':'Definir meta'}</a></div><div className="pilot-goal-values"><div><small>META MENSUAL</small><strong>{activeGoal?money(activeGoal):'Sin definir'}</strong></div><div><small>ACTUAL DEL MES</small><strong>{money(monthVolume)}</strong></div><div><small>AVANCE</small><strong>{activeGoal?percent+'%':'—'}</strong></div></div><div className="progress"><span style={{width:Math.min(100,percent)+'%'}}/></div><p>Volumen en USD · Tu meta y los registros de tu cuenta.</p></Card>
  <div className="pilot-home-metrics">{[['Tours / Qs',metrics.qualifiedTours,'Tours calificados'],['Ventas',metrics.salesCount,'Ventas del periodo'],['Cierre',metrics.closingPercent+'%','Ventas / tours calificados'],['VPG',money(metrics.vpg),'Volumen por tour · USD']].map(([label,value,caption])=><Card key={label}><h2>{label}</h2><p>{caption}</p><strong>{value}</strong><small>Registros del Goal Sheet</small></Card>)}</div>
  <ChannelBoard metrics={metrics} />
  <Card className="pilot-activity-card"><div className="section-heading"><h2>Actividad del periodo</h2><small>{entries.length} registros</small></div>{entries.length?<div className="bar-chart">{entries.slice().sort((a,b)=>a.date.localeCompare(b.date)||(a.seq||0)-(b.seq||0)).slice(-10).map(e=>{const volumes=entries.map(x=>Number(x.sales_volume)||0);const max=Math.max(1,...volumes);return <div key={e.id||e.date+e.seq}><div className="bar-track"><span style={{height:Math.max(8,(Number(e.sales_volume)||0)/max*100)+'%'}}/></div><small>{e.date.slice(5)}</small></div>})}</div>:<p className="muted">Tu actividad aparecerá aquí cuando registres tu primer Goal Sheet.</p>}</Card>
  <Card className="pilot-followups"><div className="section-heading"><div><h2>Follow-ups pendientes</h2><p>Tus siguientes pasos</p></div><a href="#agenda" className="chip">Ver agenda</a></div>{data.reminders.length?data.reminders.slice(0,3).map(r=><div className="list-row" key={r.id}><CalendarDays size={18}/><div><strong>{r.note||'Seguimiento pendiente'}</strong><small>{r.follow_up_date}</small></div></div>):<p className="muted">No tienes seguimientos pendientes. Puedes agregarlos desde el Goal Sheet.</p>}</Card>
  <Card className="pilot-home-coach"><div className="section-heading"><div><h2>Recomendaciones del AI Coach</h2><p>A partir de tu práctica y reflexión</p></div><span className="pilot-tag">AI COACH</span></div><div className="pilot-coach-flow">Tu feedback en Smart Diary → AI Sales Coach → Siguiente práctica</div><section className="pilot-coach-recommendation"><h3>{insight?'Tu siguiente mejora':'Prepara tu próxima conversación'}</h3><p>{insight||'Comparte una objeción o una situación de tu última presentación para practicar con el coach.'}</p><a className="button secondary" href="#coach">Practicar con AI Coach <ArrowRight size={16}/></a></section><a className="pilot-vault-link" href="#roadmap">Continuar entrenamiento · {completed} de {data.steps.length} módulos <ArrowRight size={16}/></a></Card>
  <Card className="pilot-home-goalsheet"><div className="pilot-vault-heading"><span className="tile-icon"><Target size={22}/></span><div><h2>Completar Smart Goal Sheet</h2><p>Cuestionarios en Bóveda → Smart Goal Sheet</p></div></div><a className="button" href="#goalsheet">Ir a Smart Goal Sheet <ArrowRight size={18}/></a></Card>
 </div>;
}
export function Agenda(props) {
  return <SmartAgenda {...props} />;
}
export function Profile({ user, data, api, logout, onUnlock, guideSlot, cmsSession }) {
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
            <form
              onSubmit={(e) => {
                e.preventDefault();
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
export function Calculators() {
  const [tours, setTours] = useState(""),
    [sales, setSales] = useState(""),
    [volume, setVolume] = useState("");
  const t = Number(tours),
    s = Number(sales),
    v = Number(volume);
  return (
    <>
      <Back to="vault">Bóveda</Back>
      <Header
        eyebrow="SMART CALCULADORAS"
        title="Entiende tus números."
        subtitle="Explora el cierre y el volumen por tour, sin modificar tus resultados."
      />
      <Card>
        <div className="three-col">
          <Field
            label="Tours calificados"
            type="number"
            min="0"
            value={tours}
            onChange={(e) => setTours(e.target.value)}
          />
          <Field
            label="Ventas"
            type="number"
            min="0"
            value={sales}
            onChange={(e) => setSales(e.target.value)}
          />
          <Field
            label="Volumen · USD"
            type="number"
            min="0"
            value={volume}
            onChange={(e) => setVolume(e.target.value)}
          />
        </div>
        <div className="metrics-grid">
          <div className="metric-block">
            <span>Cierre</span>
            <strong>
              {t > 0 && s >= 0 ? Math.round((s / t) * 100) + "%" : "—"}
            </strong>
            <small>Ventas / tours calificados</small>
          </div>
          <div className="metric-block">
            <span>VPG</span>
            <strong>{t > 0 && v >= 0 ? money(v / t) : "—"}</strong>
            <small>Volumen / tours calificados</small>
          </div>
        </div>
        <p className="fine-print">
          Cálculos exploratorios. No se guardan en Goal Sheet.
        </p>
      </Card>
    </>
  );
}
