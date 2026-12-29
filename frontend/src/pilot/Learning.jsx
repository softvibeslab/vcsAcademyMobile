import React, { useState } from "react";
import {
  ArrowLeft,
  Play,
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
import { CoursePdf } from "./CourseReader";
import { heroVideo, lessonNeighbors, lessonReading, lessonVideo, menuTarget, practiceTarget } from "./lesson-view-model.mjs";
import "./lesson-view.css";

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
export function Lesson({ api, id, data, refresh, onLocked }) {
  const r = useRemote(api, "/api/blueprint/steps/" + encodeURIComponent(id)),
    action = useAction();
  const courseId = r.data?.step?.course_id || "";
  const known = (data?.steps || []).some((s) => s.id === id);
  // Pasos del mismo curso para «Siguiente →». Si el paso es del Blueprint ya vienen en `data`;
  // para otros cursos se pide su lista. Mientras carga el paso se relee la lista del Blueprint.
  const remoteList = useRemote(api, "/api/blueprint/steps" + (courseId && !known ? "?course_id=" + encodeURIComponent(courseId) : ""), data?.steps?.length || 0);
  if (r.busy) return <Loading />;
  if (r.requires) return <LockedPanel level={r.requires} onLocked={onLocked} />;
  if (r.error) return <ErrorBox error={r.error} retry={r.retry} />;
  const { step } = r.data;
  const steps = known ? data.steps : remoteList.data?.steps || [];
  const done = step.status === "completed";
  const blocked = step.lock === "progress";
  const menu = menuTarget(step);
  const { next } = lessonNeighbors(steps, step.id);
  const reading = lessonReading(step);
  const hero = heroVideo(step);
  const markDone = () =>
    action.run(async () => {
      await api("/api/blueprint/steps/" + id + "/complete", { method: "POST" });
      refresh();
      r.retry();
    }, "Paso completado.");
  const canMark = !action.busy && !done && !blocked;
  return (
    <article className={"lesson-view" + (done ? " is-completed" : "")} data-testid="lesson-view">
      <header className="lesson-topbar">
        <a className="lesson-back" href={"#" + menu} aria-label="Regresar al menú">
          <ArrowLeft size={22} />
        </a>
        <a className="lesson-course" href={"#" + menu}>
          <span className="lesson-course-badge" aria-hidden="true">SA</span>
          <span className="lesson-course-name">{step.course_title || "Top Producer"}</span>
        </a>
        <button
          type="button"
          className={"lesson-check" + (done ? " is-done" : "")}
          aria-pressed={done}
          aria-label={done ? "Lección completada" : "Marcar lección como completada"}
          title={done ? "Lección completada" : blocked ? "Completa el módulo anterior" : "Marcar como completada"}
          disabled={!canMark}
          onClick={markDone}
        >
          <Check size={20} strokeWidth={2.6} />
        </button>
      </header>

      <div className="lesson-heading">
        <span className="lesson-step">PASO {step.step_number}</span>
        <h1>{step.title}</h1>
        {reading.description && <p className="lesson-subtitle">{reading.description}</p>}
      </div>

      <LessonPlayer hero={hero} />

      <nav className="lesson-pager" aria-label="Navegación de la lección">
        <a className="lesson-pager-link" href={"#" + menu}>
          <ArrowLeft size={16} /> Menú
        </a>
        {next ? (
          <a className="lesson-pager-link lesson-pager-next" href={"#lesson/" + next.id}>
            Siguiente <ArrowRight size={16} />
          </a>
        ) : (
          <span className="lesson-pager-link lesson-pager-next is-disabled" aria-disabled="true">
            Siguiente <ArrowRight size={16} />
          </span>
        )}
      </nav>

      <div className="lesson-reading">
        {reading.purpose && <p className="lesson-lead">{reading.purpose}</p>}
        {reading.blocks.length === 0 && <p className="muted">Este módulo todavía no tiene lecciones.</p>}
        {reading.blocks.map((block) => (
          <section className="lesson-block" key={block.id}>
            {(block.showLabel || block.title) && (
              <header className="lesson-block-head">
                {block.showLabel && <span className="lesson-step">{block.label}</span>}
                {block.title && <h2>{block.title}</h2>}
              </header>
            )}
            {block.objective && (
              <p className="lesson-objective">
                <strong>Lo que vas a practicar</strong>
                {block.objective}
              </p>
            )}
            {block.body && <div className="lesson-text">{block.body}</div>}
            {hero.video && block.lesson.id !== hero.lessonId && lessonVideo(block.lesson) && (
              <LessonPlayer hero={{ video: lessonVideo(block.lesson), title: block.lesson.title || step.title, duration: "" }} inline />
            )}
            <CoursePdf pdf={block.pdf} api={api} />
            {block.scripts.map((script, i) => (
              <section className="lesson-script" key={script.id || i}>
                <small>{script.script_type === "official_approved_material" ? "MATERIAL APROBADO" : "GUION DE PRÁCTICA"}</small>
                <h3>{script.title}</h3>
                <p className="preserve">{script.body}</p>
                {script.compliance_note && <p className="lesson-fine">{script.compliance_note}</p>}
              </section>
            ))}
            {block.checklist.length > 0 && (
              <section className="lesson-checklist">
                <h3>Antes de avanzar</h3>
                <ul>
                  {block.checklist.map((item, i) => (
                    <li key={`${block.id}-${i}`}>
                      <label className="lesson-check-row">
                        <input type="checkbox" />
                        <span className="lesson-check-box" aria-hidden="true"><Check size={14} strokeWidth={3} /></span>
                        <span>{item}</span>
                      </label>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </section>
        ))}
      </div>

      {blocked && <p className="notice">Completa el módulo anterior para registrar este avance.</p>}
      <div className="lesson-actions">
        <Button disabled={!canMark} onClick={markDone}>
          {done ? "Completado ✓" : "Marcar como completado"}
        </Button>
        <a className="button secondary" href={"#" + practiceTarget(step)}>
          Practicar con el coach
        </a>
      </div>
      <ActionStatus action={action} />
    </article>
  );
}

/** Reproductor 16:9 protagonista. Sin video en el CMS muestra un marcador limpio «Video próximamente». */
function LessonPlayer({ hero, inline = false }) {
  const [playing, setPlaying] = useState(false);
  const video = hero.video;
  const cls = "lesson-player" + (inline ? " lesson-player-inline" : "") + (video ? " has-video" : " is-placeholder");
  if (video?.kind === "file")
    return (
      <div className={cls} data-testid="lesson-player">
        <video src={video.src} controls playsInline preload="metadata" title={"Video: " + hero.title} />
        {hero.duration && <span className="lesson-player-duration">{hero.duration}</span>}
      </div>
    );
  if (video)
    return (
      <div className={cls} data-testid="lesson-player">
        {playing ? (
          <iframe
            src={video.embed_url + (video.embed_url.includes("?") ? "&" : "?") + "autoplay=1"}
            title={"Video: " + hero.title}
            allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
          />
        ) : (
          <button type="button" className="lesson-player-cover" onClick={() => setPlaying(true)} aria-label={"Reproducir video: " + hero.title}>
            <span className="lesson-play"><Play size={26} fill="currentColor" /></span>
            <strong>{hero.title}</strong>
            <span className="lesson-player-meta">{video.kind === "youtube" ? "YouTube" : "Vimeo"}</span>
          </button>
        )}
        {hero.duration && !playing && <span className="lesson-player-duration">{hero.duration}</span>}
      </div>
    );
  return (
    <div className={cls} data-testid="lesson-player" role="img" aria-label={"Video próximamente: " + hero.title}>
      <span className="lesson-play" aria-hidden="true"><Play size={26} fill="currentColor" /></span>
      <strong>{hero.title}</strong>
      <span className="lesson-player-meta">Video próximamente</span>
      {hero.duration && <span className="lesson-player-duration">{hero.duration}</span>}
    </div>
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
