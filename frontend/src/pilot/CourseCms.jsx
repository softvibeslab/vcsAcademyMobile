// CMS de cursos (#cms y #cms/:id). Solo para cuentas con rol editorial
// (editor o admin) según GET /api/cms/session. Contrato: backend/app/course_cms.py.
import React, { useEffect, useRef, useState } from "react";
import {
  Archive,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  BookOpen,
  Check,
  Copy,
  Eye,
  FileText,
  Plus,
  RotateCcw,
  Save,
  Send,
  Trash2,
  X,
} from "lucide-react";
import { ActionStatus, Button, Card, Empty, ErrorBox, Field, Header, Loading, useAction, useRemote } from "./ui";
import { CourseContent, CourseCover } from "./CourseReader";
import {
  COURSE_STATUS,
  cleanDraft,
  cmsPermissions,
  formatCmsDate,
  isTopProducer,
  jsonRequest,
  moveLesson,
  moveModule,
  newId,
  newLesson,
  newModule,
  previewModules,
  publishIssues,
  safeHttpsUrl,
  updateLesson,
} from "./course-model.mjs";

const PDF_LIMIT = 10 * 1024 * 1024;
const sumLessons = (document) => document.modules.reduce((total, module) => total + module.lessons.length, 0);

function StatusPill({ value }) {
  return <span className={`cms-status cms-status-${value}`}>{COURSE_STATUS[value] || value}</span>;
}

function OrderButtons({ label, first, last, disabled, onMove }) {
  return (
    <span className="cms-order">
      <button type="button" aria-label={`Subir ${label}`} disabled={disabled || first} onClick={() => onMove(-1)}>
        <ArrowUp size={15} />
      </button>
      <button type="button" aria-label={`Bajar ${label}`} disabled={disabled || last} onClick={() => onMove(1)}>
        <ArrowDown size={15} />
      </button>
    </span>
  );
}

function CmsCourseList({ api, session }) {
  const r = useRemote(api, "/api/cms/courses"),
    action = useAction(),
    [query, setQuery] = useState(""),
    [status, setStatus] = useState("all"),
    [creating, setCreating] = useState(false),
    [title, setTitle] = useState(""),
    [duplicating, setDuplicating] = useState(null),
    [copyTitle, setCopyTitle] = useState("");
  const courses = r.data?.courses || [];
  const visible = courses.filter(
    (course) =>
      (status === "all" || course.status === status) &&
      `${course.title} ${course.description || ""}`.toLocaleLowerCase().includes(query.toLocaleLowerCase()),
  );
  async function open(result) {
    const id = result.course?.id || result.id;
    if (id) location.hash = `cms/${id}`;
    else r.retry();
  }
  return (
    <div className="cms-page">
      <Header
        eyebrow="ESTUDIO DE CONTENIDO · TOP PRODUCER"
        title="Tu experiencia. Su siguiente nivel."
        subtitle="Prepara los cursos que tu equipo necesita para crecer."
        action={
          <Button onClick={() => { setCreating(!creating); action.reset(); }}>
            <Plus size={18} /> Crear curso
          </Button>
        }
      />
      <div className="cms-overview">
        <div><strong>{courses.length}</strong><span>Cursos</span></div>
        <div><strong>{courses.filter((c) => c.status === "published").length}</strong><span>Publicados</span></div>
        <div><strong>{courses.filter((c) => c.status === "draft").length}</strong><span>Borradores</span></div>
        <p>
          <span className="cms-role">{session.role === "admin" ? "Administrador editorial" : "Editor de contenido"}</span>
          {session.role === "admin" ? "Edita, revisa y publica cada entrega." : "Prepara borradores para revisión y publicación."}
        </p>
      </div>
      <ActionStatus action={action} />
      {creating && (
        <Card className="cms-new">
          <form
            onSubmit={(event) => {
              event.preventDefault();
              action.run(async () => open(await api("/api/cms/courses", jsonRequest("POST", { title: title.trim() }))), "");
            }}
          >
            <div>
              <h2>Un nuevo curso comienza aquí</h2>
              <Field
                label="Título del curso"
                required
                maxLength={160}
                autoFocus
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="¿Qué aprenderá tu equipo?"
              />
            </div>
            <div className="action-row">
              <Button disabled={action.busy || !title.trim()}>Crear borrador</Button>
              <Button secondary type="button" onClick={() => setCreating(false)}>Cancelar</Button>
            </div>
          </form>
        </Card>
      )}
      <div className="cms-filters">
        <Field label="Buscar cursos" type="search" placeholder="Título o descripción" value={query} onChange={(event) => setQuery(event.target.value)} />
        <Field label="Estado">
          <select value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="all">Todos los cursos</option>
            {Object.entries(COURSE_STATUS).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </Field>
        <a href="#courses" className="cms-student-link">
          <Eye size={17} /> Ver catálogo del alumno
        </a>
      </div>
      {r.busy ? (
        <Loading />
      ) : r.error ? (
        <ErrorBox error={r.error} retry={r.retry} />
      ) : visible.length ? (
        <div className="cms-course-grid">
          {visible.map((course) => (
            <article className="cms-course-card" key={course.id}>
              <CourseCover course={course} />
              <div className="cms-course-card-body">
                <div className="cms-card-meta">
                  <StatusPill value={course.status} />
                  <small>{course.module_count || 0} módulos</small>
                </div>
                <h2>{course.title}</h2>
                <p>{course.description || "Agrega una descripción para presentar este curso."}</p>
                <small className="muted">Actualizado {formatCmsDate(course.updated_at)}</small>
                <div className="cms-card-actions">
                  <a className="button" href={`#cms/${course.id}`}>
                    Editar curso <ArrowLeft className="cms-arrow-forward" size={16} />
                  </a>
                  <button
                    type="button"
                    className="cms-icon-button"
                    aria-label={`Duplicar ${course.title}`}
                    onClick={() => { setDuplicating(course); setCopyTitle(`${course.title} · Copia`); action.reset(); }}
                  >
                    <Copy size={18} />
                  </button>
                </div>
                {duplicating?.id === course.id && (
                  <form
                    className="cms-duplicate"
                    onSubmit={(event) => {
                      event.preventDefault();
                      action.run(
                        async () =>
                          open(await api(`/api/cms/courses/${course.id}/duplicate`, jsonRequest("POST", { expected_version: course.version, title: copyTitle.trim() }))),
                        "",
                      );
                    }}
                  >
                    <Field label="Nombre de la copia" required maxLength={160} value={copyTitle} onChange={(event) => setCopyTitle(event.target.value)} />
                    <div className="action-row">
                      <Button disabled={action.busy || !copyTitle.trim()}>Crear copia</Button>
                      <Button secondary type="button" onClick={() => setDuplicating(null)}>Cancelar</Button>
                    </div>
                  </form>
                )}
              </div>
            </article>
          ))}
        </div>
      ) : (
        <Empty title={courses.length ? "No encontramos cursos" : "Tu primer curso está por comenzar"}>
          {courses.length ? "Prueba otra búsqueda o cambia el filtro." : "Crea un borrador y organiza sus módulos y lecciones."}
        </Empty>
      )}
    </div>
  );
}

/** Vista previa privada del borrador con el mismo lector que ve el alumno. */
function CmsPreview({ document, assets, api, onClose }) {
  const modules = previewModules(document, assets),
    [selected, setSelected] = useState(modules[0]?.id || ""),
    module = modules.find((item) => item.id === selected) || modules[0];
  return (
    <section className="cms-preview" aria-label="Vista previa privada">
      <div className="cms-preview-banner">
        <div>
          <Eye size={19} />
          <strong>Vista previa privada</strong>
          <span>Tu borrador aún no está publicado.</span>
        </div>
        <Button secondary onClick={onClose}>
          <X size={17} /> Volver al editor
        </Button>
      </div>
      <Header eyebrow={document.title} title={module?.title || document.title} subtitle={module?.description || document.description} />
      <Field label="Previsualizar módulo">
        <select value={module?.id || ""} onChange={(event) => setSelected(event.target.value)}>
          {modules.map((item, index) => (
            <option key={item.id} value={item.id}>{index + 1}. {item.title}</option>
          ))}
        </select>
      </Field>
      <Card>
        {module ? <CourseContent step={module} api={api} preview /> : <Empty title="Agrega tu primer módulo">El contenido aparecerá aquí.</Empty>}
      </Card>
    </section>
  );
}

function CmsEditor({ api, id, session, refresh }) {
  const r = useRemote(api, `/api/cms/courses/${encodeURIComponent(id)}`),
    action = useAction(),
    upload = useAction(),
    [state, setState] = useState(null),
    [draft, setDraft] = useState(null),
    [savedJson, setSavedJson] = useState(""),
    [assets, setAssets] = useState({}),
    [selection, setSelection] = useState({ kind: "course" }),
    [previewing, setPreviewing] = useState(false),
    [conflict, setConflict] = useState(false),
    [confirm, setConfirm] = useState(null),
    [scenarios, setScenarios] = useState([]),
    [scenarioError, setScenarioError] = useState(""),
    fileInput = useRef(null);
  const dirty = draft && JSON.stringify(draft) !== savedJson,
    can = cmsPermissions(session),
    official = isTopProducer(draft);

  function load(result) {
    setState(result);
    setDraft(result.draft);
    setSavedJson(JSON.stringify(result.draft));
    setAssets(result.assets || {});
    setConflict(false);
  }
  useEffect(() => {
    if (r.data) load(r.data);
  }, [r.data]);
  useEffect(() => {
    let live = true;
    api("/api/roleplay/scenarios")
      .then((result) => live && setScenarios(result.scenarios || []))
      .catch(() => live && setScenarioError("No pudimos cargar las prácticas. Puedes conservar la actual y reintentar al volver al curso."));
    return () => {
      live = false;
    };
  }, [api]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  async function reload() {
    const result = await api(`/api/cms/courses/${id}`);
    load(result);
    return result;
  }
  /** Ejecuta draft/publish/archive/restore con control de versión optimista. */
  async function save(kind, extra = {}) {
    if (kind === "draft" && extra.document) extra = { ...extra, document: cleanDraft(extra.document) };
    try {
      await api(`/api/cms/courses/${id}/${kind}`, jsonRequest(kind === "draft" ? "PUT" : "POST", { expected_version: state.course.version, ...extra }));
      await reload();
      setConfirm(null);
      refresh?.();
    } catch (error) {
      if (error.status === 409) {
        setConflict(true);
        throw Error("Otra persona guardó una versión nueva. Tu trabajo sigue en este editor; recarga la versión guardada cuando estés listo para compararla.");
      }
      throw error;
    }
  }
  function leave() {
    if (!dirty || window.confirm("Tienes cambios sin guardar. ¿Quieres salir y descartarlos?")) location.hash = "cms";
  }
  function editModule(changes) {
    setDraft((current) => ({
      ...current,
      modules: current.modules.map((module) => (module.id === selection.moduleId ? { ...module, ...changes, id: module.id } : module)),
    }));
  }
  function editLesson(changes) {
    setDraft((current) => updateLesson(current, selection.moduleId, selection.lessonId, changes));
  }

  if (!draft)
    return r.busy ? (
      <Loading />
    ) : (
      <>
        <a className="back-link" href="#cms">Volver a cursos</a>
        <ErrorBox error={r.error || "No encontramos este curso."} retry={r.retry} />
      </>
    );
  const module = draft.modules.find((item) => item.id === selection.moduleId),
    lesson = module?.lessons.find((item) => item.id === selection.lessonId),
    issues = publishIssues(draft),
    busy = action.busy || upload.busy,
    archived = state.course.status === "archived";
  if (previewing) return <CmsPreview document={draft} assets={assets} api={api} onClose={() => setPreviewing(false)} />;
  return (
    <div className="cms-page cms-editor">
      <button type="button" className="back-link cms-back-button" onClick={leave}>
        <ArrowLeft size={16} /> Todos los cursos
      </button>
      <Header eyebrow="ESTUDIO DE CONTENIDO" title={draft.title || "Nuevo curso"} subtitle="Organiza el recorrido y prepara cada lección." />
      <div className="cms-editor-toolbar">
        <div>
          <StatusPill value={state.course.status} />
          <span className={`cms-save-state${dirty ? " is-dirty" : ""}`}>{dirty ? "Cambios sin guardar" : "Borrador guardado"}</span>
        </div>
        <div className="action-row">
          <Button secondary onClick={() => setPreviewing(true)}>
            <Eye size={17} /> Vista previa
          </Button>
          <Button
            disabled={busy || archived || !dirty}
            onClick={() => action.run(() => save("draft", { document: draft }), "Borrador guardado. La publicación anterior se conserva.")}
          >
            <Save size={17} /> {action.busy ? "Guardando…" : "Guardar borrador"}
          </Button>
        </div>
      </div>
      <ActionStatus action={action} />
      {conflict && (
        <div className="cms-conflict">
          <strong>Tu edición local se conserva.</strong>
          <p>Recargar sustituye lo que ves por el último borrador del equipo. Copia primero el texto que quieras conservar.</p>
          <Button
            secondary
            onClick={() => {
              if (window.confirm("¿Recargar el último borrador y descartar tus cambios locales?")) action.run(reload, "Se cargó el último borrador.");
            }}
          >
            Recargar versión guardada
          </Button>
        </div>
      )}
      <div className="cms-editor-layout">
        <aside className="cms-tree">
          <fieldset className="cms-editable-fields" disabled={busy || archived}>
            <div className="cms-tree-heading">
              <BookOpen size={18} />
              <h2>Estructura del curso</h2>
            </div>
            <button
              type="button"
              className={`cms-tree-course ${selection.kind === "course" ? "selected" : ""}`}
              onClick={() => setSelection({ kind: "course" })}
            >
              <span>Información del curso</span>
              <small>Título, descripción y portada</small>
            </button>
            <nav aria-label="Módulos y lecciones">
              {draft.modules.map((item, index) => (
                <div className="cms-tree-module" key={item.id}>
                  <div className="cms-tree-module-row">
                    <button
                      type="button"
                      className={selection.moduleId === item.id && selection.kind === "module" ? "selected" : ""}
                      onClick={() => setSelection({ kind: "module", moduleId: item.id })}
                    >
                      <span className="cms-module-number">{String(index + 1).padStart(2, "0")}</span>
                      <span>{item.title || "Sin título"}</span>
                    </button>
                    {!official && (
                      <OrderButtons
                        label={item.title}
                        first={index === 0}
                        last={index === draft.modules.length - 1}
                        onMove={(delta) => setDraft((current) => moveModule(current, item.id, delta))}
                      />
                    )}
                  </div>
                  <div className="cms-tree-lessons">
                    {item.lessons.map((entry, position) => (
                      <div className="cms-tree-lesson" key={entry.id}>
                        <button
                          type="button"
                          className={selection.lessonId === entry.id ? "selected" : ""}
                          onClick={() => {
                            setSelection({ kind: "lesson", moduleId: item.id, lessonId: entry.id });
                            upload.reset();
                          }}
                        >
                          <FileText size={15} />
                          <span>{entry.title || "Sin título"}</span>
                        </button>
                        <OrderButtons
                          label={entry.title}
                          first={position === 0}
                          last={position === item.lessons.length - 1}
                          onMove={(delta) => setDraft((current) => moveLesson(current, item.id, entry.id, delta))}
                        />
                      </div>
                    ))}
                    <button
                      type="button"
                      className="cms-add-lesson"
                      onClick={() => {
                        const added = newLesson();
                        setDraft((current) => ({
                          ...current,
                          modules: current.modules.map((m) => (m.id === item.id ? { ...m, lessons: [...m.lessons, added] } : m)),
                        }));
                        setSelection({ kind: "lesson", moduleId: item.id, lessonId: added.id });
                      }}
                    >
                      <Plus size={14} /> Agregar lección
                    </button>
                  </div>
                </div>
              ))}
            </nav>
            {!official && (
              <Button
                secondary
                onClick={() => {
                  const added = newModule();
                  setDraft((current) => ({ ...current, modules: [...current.modules, added] }));
                  setSelection({ kind: "module", moduleId: added.id });
                }}
              >
                <Plus size={16} /> Agregar módulo
              </Button>
            )}
            {official && (
              <p className="cms-tree-note">Los 11 pasos del Blueprint conservan su secuencia. Puedes enriquecer y ordenar sus lecciones.</p>
            )}
          </fieldset>
        </aside>
        <section className="cms-edit-panel" aria-label="Editor de contenido">
          <fieldset className="cms-editable-fields" disabled={busy || archived}>
            {selection.kind === "course" && (
              <>
                <div className="cms-panel-title">
                  <span className="eyebrow">PRESENTACIÓN</span>
                  <h2>La primera impresión de tu curso</h2>
                  <p>Ayuda a tu equipo a entender qué aprenderá.</p>
                </div>
                <Field label="Título del curso" required maxLength={160} value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} />
                <Field label="Descripción">
                  <textarea
                    rows={4}
                    maxLength={4000}
                    value={draft.description || ""}
                    onChange={(event) => setDraft({ ...draft, description: event.target.value })}
                    placeholder="Describe el resultado de este curso."
                  />
                </Field>
                <Field
                  label="URL de la portada · HTTPS"
                  type="url"
                  maxLength={2000}
                  value={draft.cover_url || ""}
                  onChange={(event) => setDraft({ ...draft, cover_url: event.target.value })}
                  placeholder="https://…"
                />
                <p className="fine-print">Usa una imagen que tengas permiso de compartir. La portada aparece en el catálogo.</p>
                {safeHttpsUrl(draft.cover_url) && (
                  <img className="cms-cover-preview" src={safeHttpsUrl(draft.cover_url)} alt="Vista previa de portada" referrerPolicy="no-referrer" />
                )}
                <div className="cms-course-summary">
                  <BookOpen size={22} />
                  <p>
                    <strong>{draft.modules.length} módulos</strong>
                    <span>{sumLessons(draft)} lecciones en este recorrido</span>
                  </p>
                </div>
              </>
            )}
            {selection.kind === "module" && module && (
              <>
                <div className="cms-panel-title">
                  <span className="eyebrow">MÓDULO</span>
                  <h2>{module.title}</h2>
                </div>
                <Field label="Título del módulo" required maxLength={160} value={module.title} onChange={(event) => editModule({ title: event.target.value })} />
                <Field label="Descripción breve">
                  <textarea rows={3} maxLength={2000} value={module.description || ""} onChange={(event) => editModule({ description: event.target.value })} />
                </Field>
                <Field label="Propósito del módulo">
                  <textarea rows={3} maxLength={4000} value={module.purpose || ""} onChange={(event) => editModule({ purpose: event.target.value })} />
                </Field>
                <Field label="Acceso del alumno">
                  <select value={module.level} onChange={(event) => editModule({ level: event.target.value })}>
                    <option value="publico">Público · sin cuenta</option>
                    <option value="gratis">Gratis · con cuenta</option>
                    <option value="premium">Premium</option>
                  </select>
                </Field>
                <p className="fine-print">Este nivel se aplica a las lecciones y materiales del módulo cuando publiques el curso.</p>
                {official && <p className="notice">Este paso forma parte del Blueprint oficial y conserva su lugar y requisito de certificación.</p>}
                {!official && (
                  <Button
                    secondary
                    onClick={() => {
                      if (window.confirm(`¿Quitar «${module.title}» y sus lecciones de este borrador?`)) {
                        setDraft((current) => ({ ...current, modules: current.modules.filter((m) => m.id !== module.id) }));
                        setSelection({ kind: "course" });
                      }
                    }}
                  >
                    <Trash2 size={16} /> Quitar módulo del borrador
                  </Button>
                )}
              </>
            )}
            {selection.kind === "lesson" && lesson && (
              <>
                <div className="cms-panel-title">
                  <span className="eyebrow">{module.title} · LECCIÓN</span>
                  <h2>{lesson.title}</h2>
                  <p>Combina explicación, demostración y práctica.</p>
                </div>
                <Field label="Título de la lección" required maxLength={160} value={lesson.title} onChange={(event) => editLesson({ title: event.target.value })} />
                <Field label="Objetivo de aprendizaje">
                  <textarea
                    rows={2}
                    maxLength={2000}
                    value={lesson.objective || ""}
                    onChange={(event) => editLesson({ objective: event.target.value })}
                    placeholder="Al terminar, el asesor podrá…"
                  />
                </Field>
                <Field label="Contenido de la lección">
                  <textarea
                    className="cms-body-editor"
                    rows={12}
                    maxLength={50000}
                    value={lesson.body || ""}
                    onChange={(event) => editLesson({ body: event.target.value })}
                    placeholder="Escribe la explicación y los ejemplos que quieres compartir."
                  />
                </Field>
                <p className="fine-print">Texto con párrafos. Puedes publicar una lección con texto, video o ambos.</p>
                <section className="cms-materials">
                  <h3>Materiales</h3>
                  <Field
                    label="Enlace de video · YouTube o Vimeo"
                    type="url"
                    maxLength={2000}
                    value={lesson.video_url || ""}
                    onChange={(event) => editLesson({ video_url: event.target.value })}
                    placeholder="https://www.youtube.com/watch?v=…"
                  />
                  <div className="cms-pdf-editor">
                    <FileText size={23} />
                    <div>
                      <strong>
                        {assets[lesson.pdf_asset_id]?.name || assets[lesson.pdf_asset_id]?.filename || (lesson.pdf_asset_id ? "PDF asociado" : "Material descargable")}
                      </strong>
                      <p>PDF opcional · máximo 10 MB</p>
                    </div>
                    <input
                      ref={fileInput}
                      key={lesson.id}
                      type="file"
                      accept="application/pdf,.pdf"
                      aria-label="Seleccionar PDF para la lección"
                      disabled={busy}
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        if (!file) return;
                        const moduleId = module.id,
                          lessonId = lesson.id;
                        upload.run(async () => {
                          if (file.size > PDF_LIMIT) throw Error("El PDF no puede superar 10 MB.");
                          if (!/\.pdf$/i.test(file.name)) throw Error("Selecciona un archivo PDF.");
                          const { asset } = await api("/api/cms/assets/pdf", {
                            method: "POST",
                            headers: { "Content-Type": "application/pdf", "X-File-Name": encodeURIComponent(file.name) },
                            body: file,
                          });
                          setAssets((current) => ({ ...current, [asset.id]: asset }));
                          setDraft((current) => updateLesson(current, moduleId, lessonId, { pdf_asset_id: asset.id }));
                        }, "PDF cargado. Guarda el borrador para asociarlo a la lección.");
                        event.target.value = "";
                      }}
                    />
                    {lesson.pdf_asset_id && (
                      <button className="text-button" type="button" onClick={() => editLesson({ pdf_asset_id: null })}>
                        Quitar PDF
                      </button>
                    )}
                  </div>
                  <ActionStatus action={upload} />
                </section>
                <section className="cms-script-editor">
                  <div className="section-heading">
                    <h3>Guiones de práctica</h3>
                    <button
                      className="text-button"
                      type="button"
                      onClick={() =>
                        editLesson({
                          scripts: [...(lesson.scripts || []), { id: newId("script"), title: "Nuevo guion", body: "", script_type: "practice", compliance_note: "" }],
                        })
                      }
                    >
                      <Plus size={15} /> Agregar guion
                    </button>
                  </div>
                  {(lesson.scripts || []).map((script, index) => {
                    const editScript = (changes) =>
                      editLesson({ scripts: lesson.scripts.map((s) => (s.id === script.id ? { ...s, ...changes } : s)) });
                    return (
                      <div className="cms-script-fields" key={script.id}>
                        <Field label={`Título del guion ${index + 1}`} maxLength={160} value={script.title} onChange={(event) => editScript({ title: event.target.value })} />
                        <Field label="Guion">
                          <textarea rows={5} maxLength={20000} value={script.body} onChange={(event) => editScript({ body: event.target.value })} />
                        </Field>
                        <Field label="Nota de uso">
                          <textarea rows={2} maxLength={2000} value={script.compliance_note || ""} onChange={(event) => editScript({ compliance_note: event.target.value })} />
                        </Field>
                        <button className="text-button" type="button" onClick={() => editLesson({ scripts: lesson.scripts.filter((s) => s.id !== script.id) })}>
                          <Trash2 size={14} /> Quitar guion
                        </button>
                      </div>
                    );
                  })}
                </section>
                <Field label="Checklist de práctica · un punto por línea">
                  <textarea
                    rows={5}
                    value={(lesson.checklist || []).join("\n")}
                    onChange={(event) => editLesson({ checklist: event.target.value.split("\n") })}
                    placeholder={"Identificar el objetivo\nPracticar la transición"}
                  />
                </Field>
                <Field label="Práctica vinculada">
                  <select value={lesson.practice_scenario_id || ""} onChange={(event) => editLesson({ practice_scenario_id: event.target.value || null })}>
                    <option value="">Sin práctica vinculada</option>
                    {lesson.practice_scenario_id && !scenarios.some((s) => s.id === lesson.practice_scenario_id) && (
                      <option value={lesson.practice_scenario_id}>Conservar práctica actual</option>
                    )}
                    {scenarios.map((s) => (
                      <option key={s.id} value={s.id}>{s.title}</option>
                    ))}
                  </select>
                </Field>
                {scenarioError && <p className="fine-print">{scenarioError}</p>}
                <Button
                  secondary
                  onClick={() => {
                    if (window.confirm(`¿Quitar «${lesson.title}» de este borrador?`)) {
                      editModule({ lessons: module.lessons.filter((l) => l.id !== lesson.id) });
                      setSelection({ kind: "module", moduleId: module.id });
                    }
                  }}
                >
                  <Trash2 size={16} /> Quitar lección del borrador
                </Button>
              </>
            )}
          </fieldset>
        </section>
        <aside className="cms-publish-panel">
          <section>
            <span className="eyebrow">ENTREGA EDITORIAL</span>
            <h2>Listo para compartir</h2>
            <p>El alumno ve la última publicación. Tus cambios permanecen privados hasta publicar.</p>
            <div className="cms-readiness">
              <Check size={17} />
              <span>{draft.modules.length} módulos · {sumLessons(draft)} lecciones</span>
            </div>
            {issues.length > 0 && (
              <details className="cms-issues">
                <summary>{issues.length} {issues.length === 1 ? "pendiente" : "pendientes"} para publicar</summary>
                <ul>
                  {issues.map((issue, index) => <li key={index}>{issue}</li>)}
                </ul>
              </details>
            )}
            {dirty && <p className="fine-print">Guarda los cambios antes de publicar.</p>}
            {can.publish ? (
              <Button disabled={busy || archived || dirty || issues.length > 0} onClick={() => setConfirm({ kind: "publish" })}>
                <Send size={17} /> Publicar curso
              </Button>
            ) : (
              <p className="notice">Un administrador editorial revisa y publica tu borrador.</p>
            )}
            {state.course.published_revision_id && (
              <a className="cms-student-link" href={`#course/${id}`}>
                <Eye size={16} /> Ver publicación actual
              </a>
            )}
          </section>
          {confirm?.kind === "publish" && (
            <section className="cms-confirm">
              <h3>Publicar esta versión</h3>
              <p>El contenido guardado reemplazará la versión visible para los alumnos.</p>
              <Button disabled={busy} onClick={() => action.run(() => save("publish"), "Curso publicado. Ya está disponible para los alumnos con acceso.")}>
                <Check size={16} /> Confirmar publicación
              </Button>
              <Button secondary onClick={() => setConfirm(null)}>Cancelar</Button>
            </section>
          )}
          <section>
            <h3>Historial de publicaciones</h3>
            {state.history?.length ? (
              <ol className="cms-history">
                {state.history.map((revision, index) => (
                  <li key={revision.id}>
                    <strong>{revision.id === state.course.published_revision_id ? "Publicación actual" : `Versión anterior ${index}`}</strong>
                    <small>{formatCmsDate(revision.created_at || revision.published_at)}</small>
                    {can.publish && (
                      <button type="button" className="text-button" disabled={busy || dirty} onClick={() => setConfirm({ kind: "restore", revision: revision.id })}>
                        <RotateCcw size={14} /> Recuperar a borrador
                      </button>
                    )}
                  </li>
                ))}
              </ol>
            ) : (
              <p className="fine-print">La primera publicación aparecerá aquí.</p>
            )}
            {dirty && <p className="fine-print">Guarda tu edición para recuperar una versión anterior.</p>}
          </section>
          {confirm?.kind === "restore" && (
            <section className="cms-confirm">
              <h3>Recuperar esta versión</h3>
              <p>Se reemplazará el borrador guardado. La publicación actual se conserva hasta que vuelvas a publicar.</p>
              <Button
                disabled={busy}
                onClick={() => action.run(() => save("restore", { revision_id: confirm.revision }), "Versión recuperada como borrador. Revísala antes de publicar.")}
              >
                <RotateCcw size={16} /> Recuperar borrador
              </Button>
              <Button secondary onClick={() => setConfirm(null)}>Cancelar</Button>
            </section>
          )}
          {can.publish && !archived && (
            <section>
              <h3>Disponibilidad</h3>
              <p className="fine-print">Archivar retira el curso del catálogo y conserva el historial y el progreso.</p>
              <Button secondary disabled={busy || dirty} onClick={() => setConfirm({ kind: "archive" })}>
                <Archive size={16} /> Archivar curso
              </Button>
            </section>
          )}
          {archived && (
            <section>
              <h3>Curso archivado</h3>
              <p>Reactiva el borrador para volver a editarlo. Sólo aparecerá en el catálogo cuando lo publiques.</p>
              {can.publish ? (
                <Button
                  secondary
                  disabled={busy}
                  onClick={() => action.run(() => save("restore"), "Borrador reactivado. Puedes revisarlo y publicarlo cuando esté listo.")}
                >
                  <RotateCcw size={16} /> Reactivar borrador
                </Button>
              ) : (
                <p className="fine-print">Un administrador editorial puede reactivarlo.</p>
              )}
            </section>
          )}
          {confirm?.kind === "archive" && (
            <section className="cms-confirm">
              <h3>Archivar este curso</h3>
              <p>Los alumnos dejarán de verlo. Su progreso se conserva.</p>
              <Button disabled={busy} onClick={() => action.run(() => save("archive"), "Curso archivado. Su contenido e historial se conservan.")}>
                <Archive size={16} /> Confirmar archivo
              </Button>
              <Button secondary onClick={() => setConfirm(null)}>Cancelar</Button>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}

/** Ruta #cms: lista de cursos o editor (#cms/:id) según permisos editoriales. */
export default function CourseCms({ api, id, cmsSession, refresh }) {
  if (!cmsPermissions(cmsSession).edit)
    return (
      <>
        <Header title="Este espacio es para el equipo editorial." subtitle="Inicia sesión con tu cuenta de contenido para administrar cursos." />
        <ErrorBox error="Tu cuenta no tiene permiso para entrar al CMS." />
        <a className="button secondary" href="#profile">Ir a mi perfil</a>
      </>
    );
  return id ? <CmsEditor key={id} api={api} id={id} session={cmsSession} refresh={refresh} /> : <CmsCourseList api={api} session={cmsSession} />;
}
