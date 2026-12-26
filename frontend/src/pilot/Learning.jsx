import React, { useState } from "react";
import {
  BookOpen,
  NotebookPen,
  CalendarDays,
  Calculator,
  Target,
  Folder,
  Check,
  ArrowRight,
  Lock,
} from "lucide-react";
import {
  Header,
  Card,
  Tile,
  Back,
  Field,
  Button,
  Empty,
  Loading,
  ErrorBox,
  useRemote,
  useAction,
  ActionStatus,
} from "./ui";
import { localDate } from "./model.mjs";
import { LevelTag } from "./Access";
import { stepAction, premiumLockedCount } from "./access-model.mjs";
import { LicenseBanner } from "./License";
import { LICENSE_GATES_ENABLED } from "./license-model.mjs";
import { LatestVisitLearning } from "./TourVisits";
import { CourseContent } from "./CourseReader";

/** Panel cuando el servidor responde «requiere plan»: explica y ofrece desbloquear. */
export function LockedPanel({ level, onLocked, back = "roadmap", backLabel = "Roadmap" }) {
  // Licencia desactivada: si el servidor todavía lo marca Premium, se avisa sin ofrecer «Activar licencia».
  if (!LICENSE_GATES_ENABLED && level !== "gratis")
    return (
      <>
        <Back to={back}>{backLabel}</Back>
        <Card className="pilot-locked-panel" data-testid="server-still-locked">
          <h2>El servidor todavía marca este contenido como Premium.</h2>
          <p>La licencia está desactivada temporalmente en esta versión, pero el servidor de esta academia aún no lo abre para tu cuenta.</p>
        </Card>
      </>
    );
  return (
    <>
      <Back to={back}>{backLabel}</Back>
      <Card className="pilot-locked-panel">
        <LevelTag level={level} allowed={false} />
        <h2>{level === "gratis" ? "Este módulo es gratis con tu cuenta." : "Este contenido requiere licencia activa."}</h2>
        <p>{level === "gratis" ? "Crea tu cuenta gratis para abrirlo." : "Activa tu licencia con el código de tu academia para abrirlo."}</p>
        {onLocked && <Button onClick={() => onLocked(level)}>{level === "gratis" ? "Crear cuenta gratis" : "Activar licencia"}</Button>}
      </Card>
    </>
  );
}
/** Ruta de aprendizaje. Sin `course` es el Blueprint Top Producer; con `course` muestra ese curso. */
export function Roadmap({ api, data, revision, onLocked, course, user, lockedLabel }) {
  const openPremium=!LICENSE_GATES_ENABLED&&Boolean(user);
  const completed=data.steps.filter(s=>s.status==='completed').length;
  const next=data.steps.find(s=>s.status!=='completed'&&stepAction(s,openPremium).kind==='open')||data.steps.find(s=>s.status!=='completed')||data.steps[0];
  const lockedCount=premiumLockedCount(data.steps,openPremium);
  const percent=data.steps.length?Math.round(completed/data.steps.length*100):0;
  if(!data.steps.length) return <>
    <Header title={course?.title||'Tu Roadmap'}/>
    <Empty title="Este curso no tiene módulos disponibles">Puedes explorar los otros cursos publicados por tu academia.</Empty>
    <a className="button secondary" href="#courses">Ver cursos</a>
  </>;
  return <div className="pilot-roadmap-page">
    <a className="course-catalog-link" href="#courses"><BookOpen size={17}/> Todos los cursos <ArrowRight size={15}/></a>
    <Header title={course?.title||'Top Producer Roadmap'} subtitle={course?.description||'Domina el blueprint de 11 pasos para la venta consultiva de alto rendimiento.'}/>
    <section className="pilot-roadmap-summary">
      <div className="pilot-roadmap-overview"><div className="pilot-progress-ring" style={{'--progress':percent+'%'}}><strong>{percent}%</strong><small>{percent===100?'COMPLETADO':'AVANZANDO'}</small></div><div><span className="pilot-tag">TU PROGRESO EN EL MÉTODO</span><h2>{next?.title||'Tu camino a Top Producer.'}</h2><p>{completed===data.steps.length?'Completaste todos los módulos. Puedes volver a practicarlos.':'Tu siguiente lección está lista para comenzar.'}</p></div></div>
      <div className="pilot-roadmap-summary-footer"><div><div className="progress"><span style={{width:percent+'%'}}/></div><small>{completed} de {data.steps.length} módulos completados</small></div><a className="button" href={next?'#lesson/'+next.id:'#home'}>{completed?'Continuar':'Comenzar Lección 1'} <ArrowRight size={16}/></a></div>
    </section>
    {user&&api&&<LatestVisitLearning api={api} data={data} revision={revision} />}
    <div className="pilot-list-heading"><h2>{!course||course.id==='top-producer'?'TU BLUEPRINT':'TU RUTA'} DE {data.steps.length} MÓDULOS</h2><span>{completed} / {data.steps.length} listos</span></div>
    <div className="roadmap">{data.steps.map((step,i)=>{const act=stepAction(step,openPremium);const cls='roadmap-step '+(step.status==='completed'?'completed':'')+(step===next?' current':'')+(act.kind!=='open'?' locked lock-'+act.kind:'');const inner=<><span className="step-number">{step.status==='completed'?<Check size={18}/>:act.kind==='plan'?<Lock size={16}/>:i+1}</span><div><h2>{i+1}. {step.title}</h2><small>{step.status==='completed'?'COMPLETADO':act.kind==='progress'?'COMPLETA EL PASO ANTERIOR':act.kind==='plan'?'BLOQUEADO':'DISPONIBLE'} <LevelTag level={step.level} allowed={act.kind!=='plan'}/></small><p>{step.description}</p></div><span className="pilot-step-action">{act.kind === 'plan' && lockedLabel ? lockedLabel(act) : act.label}</span></>;return act.kind==='open'?<a className={cls} href={'#lesson/'+step.id} key={step.id}>{inner}</a>:act.kind==='plan'?<button type="button" className={cls} key={step.id} onClick={()=>onLocked?.(act.level)}>{inner}</button>:<div className={cls} key={step.id} aria-disabled="true">{inner}</div>})}</div>
    {lockedCount>0&&<section className="pilot-unlock-cta"><div><strong>{lockedCount} {lockedCount===1?'paso más':'pasos más'} con Premium</strong><small>Activa tu licencia con el código de tu academia.</small></div><button className="button" onClick={()=>onLocked?.('premium')}>Desbloquear premium</button></section>}
  </div>;
}
export function Lesson({ api, id, refresh, onLocked }) {
  const r = useRemote(api, "/api/blueprint/steps/" + encodeURIComponent(id)),
    action = useAction();
  if (r.busy) return <Loading />;
  if (r.requires) return <LockedPanel level={r.requires} onLocked={onLocked} />;
  if (r.error) return <ErrorBox error={r.error} retry={r.retry} />;
  const { step } = r.data;
  const back = step.course_id ? "course/" + step.course_id : "roadmap";
  return (
    <>
      <Back to={back}>{step.course_title || "Roadmap"}</Back>
      <Header
        eyebrow={"PASO " + step.step_number}
        title={step.title}
        subtitle={step.description}
      />
      <Card>
        <CourseContent step={step} api={api} />
        {step.lock === "progress" && (
          <p className="notice">Completa el módulo anterior para registrar este avance.</p>
        )}
        <div className="action-row course-reader-footer">
          <Button
            disabled={action.busy || step.status === "completed" || step.lock === "progress"}
            onClick={() =>
              action.run(async () => {
                await api("/api/blueprint/steps/" + id + "/complete", {
                  method: "POST",
                });
                refresh();
                r.retry();
              }, "Paso completado.")
            }
          >
            {step.status === "completed"
              ? "Completado"
              : "Marcar como completado"}
          </Button>
          <a className="button secondary" href="#roleplay">
            Practicar con el coach
          </a>
        </div>
        <ActionStatus action={action} />
      </Card>
    </>
  );
}
export function Vault() {
  const [query,setQuery]=useState('');
  const matches=text=>text.toLocaleLowerCase().includes(query.toLocaleLowerCase());
  const cards=[['Smart Diary','Registra tus ventas y tours. Tus métricas y tu Home se actualizan en automático.','Abrir Smart Diary','diary',Target],['Smart Calculadoras','Haz tus cálculos y prepara tu próxima venta.','Explorar calculadoras','calculators',Calculator],['Pitch book','Manuales, estándares del método y estrategias clave de cierre.','Ver Pitch book','resources/guides',BookOpen],['Guiones','Pitches, respuestas a objeciones y encuadres de valor.','Explorar guiones','resources/scripts',NotebookPen],['Audio vault','Consulta los materiales de audio publicados por tu academia.','Explorar biblioteca de audio','resources/audio',Folder]];
  function card(c){const [title,copy,cta,to,Icon]=c;if(!matches(title+' '+copy))return null;return <section className="pilot-vault-card" key={to}><div className="pilot-vault-heading"><span className="tile-icon"><Icon size={22}/></span><div><h2>{title}</h2><p>{copy}</p></div></div><a className={'button '+(to==='diary'?'':'secondary')} href={'#'+to}>{cta}<ArrowRight size={16}/></a></section>}
  return <div className="pilot-vault-page"><Header title="Bóveda de recursos" subtitle="Tus herramientas para avanzar cada día"/><Field label="Buscar en bóveda" type="search" placeholder="Buscar en bóveda…" value={query} onChange={e=>setQuery(e.target.value)}/><div className="pilot-vault-grid">{cards.slice(0,2).map(card)}{cards.slice(2).map(card)}</div>{!cards.some(c=>matches(c[0]+' '+c[1]))&&<Empty title="Sin resultados">Prueba con otro término.</Empty>}<a href="#agenda" className="pilot-vault-link">Consultar agenda de seguimientos <ArrowRight size={16}/></a></div>
}
export function Resources({ data, kind }) {
  const [query, setQuery] = useState("");
  const items = data.resources.filter(r => !kind || (kind === "audio" ? /audio/i.test(r.resource_type) : kind === "scripts" ? /script|guion/i.test(r.resource_type) : /guide|pdf|document|checklist/i.test(r.resource_type))).filter((r) =>
    (r.title + " " + (r.tags || []).join(" "))
      .toLowerCase()
      .includes(query.toLowerCase()),
  );
  return (
    <>
      <Back to="vault">Bóveda</Back>
      <Header eyebrow="BIBLIOTECA" title="El conocimiento a mano." />
      <Field
        label="Buscar recursos"
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <div className="tile-grid">
        {items.map((r) => (
          <Tile
            key={r.id}
            icon={Folder}
            title={r.title}
            description={(r.tags || []).join(" · ")}
            badge={r.has_access ? "DISPONIBLE" : r.level === "premium" || r.level === "gratis" ? (r.level === "premium" ? "PREMIUM" : "GRATIS") + " · BLOQUEADO" : "ACCESO RESTRINGIDO"}
            to={"resource/" + r.id}
          />
        ))}
      </div>
      {!items.length && (
        <Empty title="No encontramos recursos">Prueba con otro término.</Empty>
      )}
    </>
  );
}
export function ResourceDetail({ api, id, onLocked }) {
  const r = useRemote(api, "/api/resources/" + encodeURIComponent(id));
  return (
    <>
      <Back to="resources">Recursos</Back>
      {r.busy ? (
        <Loading />
      ) : r.requires ? (
        <LockedPanel level={r.requires} onLocked={onLocked} back="resources" backLabel="Recursos" />
      ) : r.error ? (
        <ErrorBox error={r.error} retry={r.retry} />
      ) : (
        <>
          <Header
            eyebrow={r.data.resource.resource_type}
            title={r.data.resource.title}
          />
          <Card>
            <p className="preserve">{r.data.resource.body}</p>
          </Card>
        </>
      )}
    </>
  );
}
