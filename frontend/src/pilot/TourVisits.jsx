import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import { X, LoaderCircle, ArrowRight, Target } from "lucide-react";
import { Button, Card, ErrorBox, Field, Header, useRemote } from "./ui";
import { buildSmartDiaryPayload, buildVisitPayload, cancunParts, diaryDetailRows, DIARY_CHANNELS, DIARY_TOUR_TYPES_NO_SALE, initialVisitFields, isVisitId, NO_SALE_REASONS, recommendationLinks, shiftDate, TOUR_INTENTS, TOUR_STATUS, visitInstant, visitLabel, visitTime, diaryNoteCard, diaryIsSale, diarySaleList } from "./tour-model.mjs";
import { analysisTaskForVisit, contributionCapacity, runAnalysisTask } from "./tour-analysis.mjs";
import { readMonthlyGoal, saveMonthlyGoal, money } from "./control-model.mjs";
import "./tour-visits.css";

export function useTourVisits(api, from, to, revision = 0, enabled = true) {
  const [state, setState] = useState({ visits: [], busy: enabled, error: "" });
  const [tick, setTick] = useState(0);
  const retry = useCallback(() => setTick(n => n + 1), []);
  useEffect(() => {
    let live = true; const controller = new AbortController();
    if (!enabled) { setState({ visits: [], busy: false, error: "" }); return; }
    setState(previous => ({ ...previous, busy: true, error: "" }));
    (async () => {
      const visits = []; let cursor = null; const seen = new Set();
      do {
        const query = new URLSearchParams({ from, to, limit: "100", ...(cursor ? { cursor } : {}) });
        const data = await api(`/api/tour-visits?${query}`, { signal: controller.signal });
        visits.push(...(data.visits || []));
        cursor = data.next_cursor || null;
        if (cursor && seen.has(cursor)) throw Error("No se pudo completar la lista de visitas. Reintenta.");
        if (cursor) seen.add(cursor);
      } while (cursor);
      if (live) setState({ visits, busy: false, error: "" });
    })().catch(error => { if (live) setState({ visits: [], busy: false, error: error.message }); });
    return () => { live = false; controller.abort(); };
  }, [api, from, to, revision, enabled, tick]);
  return { ...state, retry };
}

export function useTourVisit(api, id, revision = 0) {
  const [state, setState] = useState({ id: null, visit: null, busy: false, error: "", code: null });
  const [tick, setTick] = useState(0);
  const retry = useCallback(() => setTick(n => n + 1), []);
  useEffect(() => {
    let live = true; const controller = new AbortController();
    if (!id) { setState({ id: null, visit: null, busy: false, error: "", code: null }); return; }
    if (!isVisitId(id)) { setState({ id, visit: null, busy: false, error: "Esta visita no está disponible.", code: "visit_not_found" }); return; }
    setState(previous => ({ id, visit: previous.id === id ? previous.visit : null, busy: true, error: "", code: null }));
    api(`/api/tour-visits/${id}`, { signal: controller.signal }).then(data => {
      if (live) setState({ id, visit: data.visit, busy: false, error: "", code: null });
    }).catch(error => { if (live) setState({ id, visit: null, busy: false, error: error.message, code: error.code || (error.status === 404 ? "visit_not_found" : null) }); });
    return () => { live = false; controller.abort(); };
  }, [api, id, revision, tick]);
  return { ...(state.id === (id || null) ? state : { id, visit: null, busy: !!id, error: "", code: null }), retry,
    replace: visit => setState({ id, visit, busy: false, error: "", code: null }) };
}

/** Detalle de cada registro del historial (el listado sólo trae el resumen). Se guarda por id + revisión. */
const diaryDetailCache = new Map();
export function useDiaryNoteDetails(api, visits, revision = 0) {
  const key = visits.map(visit => visit.id + ":" + visit.revision).join(",");
  const [state, setState] = useState({ details: {}, settled: false });
  useEffect(() => {
    let live = true; const controller = new AbortController();
    const wanted = key ? key.split(",") : [];
    const cached = {};
    for (const item of wanted) { const id = item.split(":")[0]; if (diaryDetailCache.has(item)) cached[id] = diaryDetailCache.get(item); }
    const missing = wanted.filter(item => !diaryDetailCache.has(item));
    setState({ details: cached, settled: !missing.length });
    if (!missing.length) return;
    (async () => {
      const queue = [...missing]; const loaded = {};
      const worker = async () => {
        while (queue.length) {
          const item = queue.shift(); const id = item.split(":")[0];
          try { const data = await api(`/api/tour-visits/${id}`, { signal: controller.signal }); if (data?.visit) { diaryDetailCache.set(item, data.visit); loaded[id] = data.visit; } }
          catch { /* La tarjeta se queda con el resumen si el detalle no carga. */ }
        }
      };
      await Promise.all(Array.from({ length: Math.min(4, queue.length) }, worker));
      if (live) setState(previous => ({ details: { ...previous.details, ...loaded }, settled: true }));
    })();
    return () => { live = false; controller.abort(); };
  }, [api, key, revision]);
  return state;
}

export function DiaryNoteCard({ visit, detail, selected = false }) {
  const note = diaryNoteCard(visit, detail);
  const label = [note.pill, note.tourType, note.day, note.headline, ...note.chips].filter(Boolean).join(", ");
  return <a href={`#diary/${visit.id}`} className={`tour-diary-note is-${note.kind}${selected ? " is-selected" : ""}`} aria-current={selected ? "true" : undefined} aria-label={label}>
    <span className="tour-diary-note-head">
      <span className={`tour-diary-pill is-${note.kind}`}>{note.pill}</span>
      {note.tourType && <span className="tour-diary-tour" title="Tipo de tour">{note.tourType}</span>}
      {selected && <span className="tour-diary-open">Abierta</span>}
      <time className="tour-diary-day" dateTime={visit.event_date}>{note.day}</time>
    </span>
    <strong className={`tour-diary-headline${note.volume ? " is-volume" : ""}`}>{note.headline}</strong>
    {note.chips.length > 0 && <span className="tour-diary-chips">{note.chips.map(chip => <span key={chip}>{chip}</span>)}</span>}
    {note.preview && <span className="tour-diary-preview">{note.preview}</span>}
  </a>;
}

export function TourRegistrationPrompt({ onChoose, onDismiss }) {
  return <div className="tour-registration-prompt" aria-label="Opciones para registrar el tour">
    <strong>¿Qué quieres registrar de este tour?</strong>
    <div>{TOUR_INTENTS.map(([intent, label]) => <button type="button" key={intent} onClick={() => onChoose(intent)}>{label}</button>)}</div>
    <button type="button" className="tour-text-button" onClick={onDismiss}>Seguir conversando</button>
  </div>;
}

export function TourVisitDialog({ api, intent, visit = null, initialContext = "", onClose, onSaved, onChanged }) {
  const today = cancunParts().date;
  const [fields, setFields] = useState(() => ({
    ...initialVisitFields(intent, initialContext, visit),
    lastName: visit?.client_last_name || "",
    // Cuestionario bifurcado (Roger, 25-dic-2026): primero «¿Fue venta o no venta?», sin camino desplegado.
    sold: visit?.sold == null ? "" : visit.sold ? "yes" : "no",
    tourType: visit?.diary_answers?.tour_type || "",
    channel: visit?.diary_answers?.channel || "",
    volume: visit?.diary_answers?.volume_usd ?? "",
    downPayment: visit?.diary_answers?.down_payment_pct ?? "",
    manager: visit?.diary_answers?.manager || "",
    // Nombre del rep junto a Manager (Roger, 25-dic-2026): un solo rep.
    repName: typeof visit?.diary_answers?.rep_name === "string" ? visit.diary_answers.rep_name : "",
    followUp: visit?.diary_answers?.follow_up_date || "",
    spp: visit?.diary_answers?.spp_enabled == null ? "" : visit.diary_answers.spp_enabled ? "yes" : "no",
    sppAmount: visit?.diary_answers?.spp_amount ?? "",
    spiff: visit?.diary_answers?.spiff_enabled == null ? "" : visit.diary_answers.spiff_enabled ? "yes" : "no",
    spiffAmount: visit?.diary_answers?.spiff_amount ?? "",
    reason: visit?.no_sale_reason || "",
    why: visit?.seller_why || (intent === "reflect" ? initialContext : ""),
    notes: visit?.diary_answers?.notes || "",
  }));
  const [selectedId, setSelectedId] = useState(visit?.id || "");
  const selected = useTourVisit(api, intent === "reflect" && selectedId !== visit?.id ? selectedId : null);
  const chosen = selectedId === visit?.id ? visit : selected.visit;
  const choices = useTourVisits(api, shiftDate(today, -30), shiftDate(today, 60), 0, intent === "reflect" && !visit);
  const [busy, setBusy] = useState(false), [phase, setPhase] = useState(""), [error, setError] = useState(""), [saved, setSaved] = useState(null);
  const dialog = useRef(null), trigger = useRef(null), inFlight = useRef(false), requestId = useRef(crypto.randomUUID()), mounted = useRef(true), finished = useRef(false);
  const titleId = useId();
  const feedbackVisible = intent === "reflect" || (intent === "edit" && visit?.status === "completed");
  const immutableTime = intent === "start" || (intent === "edit" && visit?.status !== "scheduled");
  const readExisting = intent === "reflect" && !!selectedId;
  const diary = intent === "reflect";
  const formTitle = diary ? "Smart Diary" : intent === "edit" ? "Editar visita" : "Registrar visita";
  const set = (name, value) => setFields(previous => ({ ...previous, [name]: value }));
  useEffect(() => {
    mounted.current = true; trigger.current = document.activeElement; dialog.current?.showModal();
    dialog.current?.querySelector("input:not([readonly]), select, textarea, button")?.focus();
    return () => { mounted.current = false; dialog.current?.close(); if (trigger.current?.isConnected) trigger.current.focus({ preventScroll: true }); };
  }, []);
  function finish(value) { if (!finished.current) { finished.current = true; onSaved(value); } }
  function close() { if (saved) finish(saved); else if (!busy) onClose(); }
  async function submit(event) {
    event.preventDefault(); if (inFlight.current || saved) return;
    setError("");
    let payload;
    try {
      if (selectedId && !chosen) throw Error("Espera a que se cargue la visita seleccionada.");
      payload = diary ? buildSmartDiaryPayload({ ...fields, why: fields.why || "" }, intent === "reflect" ? chosen || visit : visit) : buildVisitPayload(fields, intent, intent === "reflect" ? chosen : visit);
    } catch (error) { setError(error.message); return; }
    inFlight.current = true; setBusy(true); setPhase("Guardando…");
    const target = intent === "reflect" ? chosen : intent === "edit" ? visit : null;
    try {
      const result = await api(target ? `/api/tour-visits/${target.id}` : "/api/tour-visits", {
        method: target ? "PATCH" : "POST",
        body: JSON.stringify({ ...payload, request_id: requestId.current, ...(target ? { expected_revision: target.revision } : {}) }),
      });
      const value = result.visit;
      if (mounted.current) { setSaved(value); setPhase(diary ? "" : "Registro guardado."); }
      onChanged?.();
      if (!diary) finish(value);
    } catch (error) {
      if (mounted.current) setError(error.status === 409 ? `${error.message} Cierra y vuelve a abrir la visita para revisar su versión actual.` : error.message);
    } finally { inFlight.current = false; if (mounted.current) { setBusy(false); setPhase(""); } }
  }
  const count = (readExisting ? chosen?.context || "" : fields.context).length + (feedbackVisible ? fields.happened.length + fields.worked.length + fields.improve_next.length : 0);
  return <dialog className="tour-dialog" ref={dialog} aria-labelledby={titleId} onCancel={event => { event.preventDefault(); event.stopPropagation(); close(); }}>
    <header><div><h2 id={titleId}>{formTitle}</h2><p>{diary ? "Registra los datos de tu visita." : intent === "edit" ? "Revisa los datos guardados." : TOUR_INTENTS.find(([value]) => value === intent)?.[1]}</p></div><button type="button" aria-label={diary ? "Cerrar Smart Diary" : "Cerrar registro de visita"} disabled={busy && !saved} onClick={close}><X size={20} /></button></header>
    <form onSubmit={submit}>
      <div className="tour-form-scroll">
        {!diary && intent === "reflect" && !visit && <Field label="Visita"><select value={selectedId} disabled={busy} onChange={event => { setSelectedId(event.target.value); setError(""); }}><option value="">Otra visita</option>{choices.visits.filter(item => ["scheduled", "in_progress"].includes(item.status)).map(item => <option key={item.id} value={item.id}>{visitLabel(item)} · {TOUR_STATUS[item.status]}</option>)}</select></Field>}
        {!diary && choices.error && <ErrorBox error={choices.error} retry={choices.retry} />}
        {!diary && selected.error && <ErrorBox error={selected.error} retry={selected.retry} />}
        {diary ? (saved ? <div aria-live="polite"><DiarySavedRows visit={saved} /></div> : <>
          <fieldset className="tour-choice tour-path" disabled={busy}><legend>¿Fue venta o no venta?</legend>{[["yes", "Venta"], ["no", "No venta"]].map(([value, label]) => <button type="button" key={value} className="tour-path-button" aria-pressed={fields.sold === value} onClick={() => { set("sold", value); setError(""); }}>{label}</button>)}</fieldset>
          {fields.sold === "yes" && <div className="tour-path-fields" aria-label="Formulario de venta">
            <Field label="Fecha de venta"><input type="date" required value={fields.date} disabled={busy} onChange={event => set("date", event.target.value)} /></Field>
            <fieldset className="tour-choice" disabled={busy}><legend>Canal</legend>{DIARY_CHANNELS.map(([value, label]) => <label key={value}><input type="radio" name="channel" required checked={fields.channel === value} onChange={() => set("channel", value)} />{label}</label>)}</fieldset>
            <div className="tour-date-fields"><Field label="Volumen USD"><input type="number" inputMode="decimal" min="0" step="0.01" required value={fields.volume} disabled={busy} onChange={event => set("volume", event.target.value)} /></Field><Field label="% Enganche"><input type="number" inputMode="decimal" min="0" max="100" step="0.01" required value={fields.downPayment} disabled={busy} onChange={event => set("downPayment", event.target.value)} /></Field></div>
            <Field label="Manager"><input required maxLength={120} value={fields.manager} disabled={busy} onChange={event => set("manager", event.target.value)} /></Field>
            <Field label="Nombre del rep · opcional"><input maxLength={120} placeholder="Nombre del rep" value={fields.repName} disabled={busy} onChange={event => set("repName", event.target.value)} /></Field>
            <Field label="Día de follow up"><input type="date" required value={fields.followUp} disabled={busy} onChange={event => set("followUp", event.target.value)} /></Field>
            {[["spp", "sppAmount", "SPP"], ["spiff", "spiffAmount", "Spiff"]].map(([flag, amount, label]) => <div className="tour-bonus" key={flag}>
              <fieldset className="tour-choice" disabled={busy}><legend>{label} · opcional</legend>{[["yes", "Sí"], ["no", "No"]].map(([value, text]) => <label key={value}><input type="radio" name={flag} checked={fields[flag] === value} onClick={() => { if (fields[flag] === value) set(flag, ""); }} onChange={() => set(flag, value)} />{text}</label>)}</fieldset>
              {fields[flag] === "yes" && <Field label={`Cuánto de ${label} (USD)`}><input type="number" inputMode="decimal" min="0" step="0.01" required value={fields[amount]} disabled={busy} onChange={event => set(amount, event.target.value)} /></Field>}
            </div>)}
            <Field label="Notas · opcional"><textarea rows={3} maxLength={2000} value={fields.notes || ""} disabled={busy} onChange={event => set("notes", event.target.value)} /></Field>
          </div>}
          {fields.sold === "no" && <div className="tour-path-fields" aria-label="Cuestionario de no venta">
            <Field label="Fecha de tour"><input type="date" required value={fields.date} disabled={busy} onChange={event => set("date", event.target.value)} /></Field>
            <fieldset className="tour-choice" disabled={busy}><legend>Tipo de tour</legend>{DIARY_TOUR_TYPES_NO_SALE.map(([value, label]) => <label key={value}><input type="radio" name="tourType" required checked={fields.tourType === value} onChange={() => set("tourType", value)} />{label}</label>)}</fieldset>
            <fieldset className="tour-choice" disabled={busy}><legend>Motivo de no venta</legend>{NO_SALE_REASONS.map(([value, label]) => <label key={value}><input type="radio" name="reason" required checked={fields.reason === value} onChange={() => set("reason", value)} />{label}</label>)}</fieldset>
            <Field label="¿Por qué crees que no vendiste?"><textarea rows={3} required maxLength={2000} value={fields.why || ""} disabled={busy} onChange={event => set("why", event.target.value)} /></Field>
            <Field label="Nota · opcional"><textarea rows={2} maxLength={2000} value={fields.notes || ""} disabled={busy} onChange={event => set("notes", event.target.value)} /></Field>
          </div>}
        </>) : <>
        {readExisting ? <div className="tour-existing-context"><strong>{chosen ? visitLabel(chosen) : "Cargando visita…"}</strong><p>{chosen?.context || "Sin contexto previo."}</p></div> : <Field label="Referencia · opcional"><input value={fields.title} maxLength={120} disabled={busy} onChange={event => set("title", event.target.value)} placeholder="Visita de la mañana" /></Field>}
        <div className="tour-date-fields"><Field label="Fecha"><input type="date" required value={fields.date} readOnly={immutableTime} disabled={busy} onChange={event => set("date", event.target.value)} /></Field><Field label="Hora"><input type="time" required value={fields.time} readOnly={immutableTime} disabled={busy} onChange={event => setFields(previous => ({ ...previous, time: event.target.value, timeEdited: true }))} /></Field></div>
        <p className="tour-help">Hora de Cancún{intent === "start" ? " · el inicio se fija al confirmar." : "."}</p>
        {!readExisting && <Field label="Contexto de la visita"><textarea rows={3} maxLength={6000} value={fields.context} disabled={busy} onChange={event => set("context", event.target.value)} /></Field>}
        {feedbackVisible && <>
          <Field label="¿Qué pasó?"><textarea rows={3} required maxLength={4000} value={fields.happened} disabled={busy} onChange={event => set("happened", event.target.value)} /></Field>
          <Field label="¿Qué funcionó?"><textarea rows={2} maxLength={2000} value={fields.worked} disabled={busy} onChange={event => set("worked", event.target.value)} /></Field>
          <Field label="¿Qué mejorarías o harías después?"><textarea rows={2} maxLength={2000} value={fields.improve_next} disabled={busy} onChange={event => set("improve_next", event.target.value)} /></Field>
        </>}
        <p className="tour-help">{count.toLocaleString("es-MX")}/10 000 caracteres. Revisa el contexto antes de guardarlo.</p>
        </>}
        <ErrorBox error={error} />
        {phase && <p className="tour-status" role="status"><LoaderCircle size={16} className={busy ? "spin" : ""} />{phase}</p>}
      </div>
      <footer><button type="button" className="tour-secondary" disabled={busy && !saved} onClick={close}>{saved ? (diary ? "Listo" : "Ver registro guardado") : "Cancelar"}</button>{!saved && (!diary || fields.sold) && <button type="submit" disabled={busy || (!diary && readExisting && (!chosen || selected.busy))}>{busy ? "Guardando…" : diary ? "Guardar" : intent === "start" ? "Guardar e iniciar" : intent === "schedule" ? "Guardar tour" : intent === "edit" ? "Guardar cambios" : "Guardar feedback"}</button>}</footer>
    </form>
  </dialog>;
}

/** Bandera: «Aprendizaje con IA» en el detalle del historial (apagada desde el 25-dic-2026). */
export const DIARY_HISTORY_ANALYSIS_ENABLED = false;

export function TourAnalysis({ api, visit, onChanged }) {
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [phase, setPhase] = useState("");
  const [contribution, setContribution] = useState(""), [savedContribution, setSavedContribution] = useState(false), [conflict, setConflict] = useState(false);
  const request = useRef(null), inFlight = useRef(false), alive = useRef(true);
  const contributionHelpId = useId();
  const steps = useRemote(api, "/api/blueprint/steps", visit.revision);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const analysis = visit.analysis;
  const stale = analysis?.status === "stale" || (analysis && analysis.context_revision !== visit.revision);
  const ready = analysis?.status === "ready" && !stale;
  const links = recommendationLinks(ready ? analysis : null, steps.data?.steps);
  const capacity = contributionCapacity(visit);
  async function analyze() {
    if (inFlight.current || conflict || (ready && !contribution.trim())) return;
    try { request.current = analysisTaskForVisit(request.current, visit, contribution); }
    catch (error) { setError(error.message); return; }
    const task = request.current;
    inFlight.current = true; setBusy(true); setError("");
    let updated = null;
    try {
      const result = await runAnalysisTask(api, task, {
        onPhase: value => { if (alive.current) setPhase(value); },
        onSaved: () => { if (alive.current) { setContribution(""); setSavedContribution(true); } },
      });
      updated = { ...(task.savedVisit || task.visit), analysis: result.analysis };
    } catch (error) {
      if (alive.current) {
        setError(error.status === 409 ? "La visita cambió. Actualiza el detalle para revisarla antes de analizar." : task.savedVisit ? `Tu aporte está guardado. ${error.message}` : error.message);
        if (error.status === 409) setConflict(true);
      }
    } finally {
      inFlight.current = false;
      if (alive.current) { setBusy(false); setPhase(""); onChanged?.(updated || task.savedVisit || undefined); }
    }
  }
  async function refreshVisit() {
    if (inFlight.current) return;
    inFlight.current = true; setBusy(true);
    try {
      const result = await api(`/api/tour-visits/${visit.id}`);
      if (alive.current) { request.current = null; setConflict(false); setError(""); onChanged?.(result.visit); }
    } catch (error) { if (alive.current) setError(error.message); }
    finally { inFlight.current = false; if (alive.current) setBusy(false); }
  }
  return <section className="tour-analysis" aria-label="Aprendizaje con IA">
    <h3>Aprendizaje con IA</h3>
    {stale && <p className="tour-help">Análisis desactualizado. Actualízalo con el contexto que acabas de guardar.</p>}
    {(analysis?.summary || ready) && <details open={ready} className="tour-analysis-content"><summary>{stale ? "Ver análisis anterior" : "Ver análisis del Coach"}</summary><p>{analysis.summary}</p><h4>Pasos a seguir</h4><ol className="tour-analysis-steps">{["strengths", "improvement", "next_practice"].map(field => analysis[field] && <li key={field}>{analysis[field]}</li>)}</ol><small>Generado por IA · {analysis.provider === "hermes" ? "Hermes" : "Coach"}{analysis.generated_at ? ` · ${cancunParts(new Date(analysis.generated_at)).date}` : ""}</small></details>}
    {!ready && !stale && !busy && <p className="tour-help">{analysis?.status === "failed" ? "Análisis no disponible. Puedes reintentar." : analysis?.status === "pending" ? "El análisis se está preparando. Si no termina, puedes reintentar." : "Aún no hay análisis de esta visita."}</p>}
    {ready && <div className="tour-recommendations">{steps.busy ? <p className="tour-help">Comprobando lecciones disponibles…</p> : steps.error ? <ErrorBox error={steps.error} retry={steps.retry} /> : links.length ? links.map(link => <a key={link.step_id} href={link.href}><strong>{link.title}</strong><span>{link.reason}</span>{link.notice && <small>{link.notice}</small>}<span className="tour-link-label">{link.notice ? "Ver requisitos en Roadmap" : "Abrir lección"} <ArrowRight size={14} /></span></a>) : <p className="tour-help">No hay una recomendación específica disponible para este caso.</p>}</div>}
    {visit.status !== "cancelled" && <div className="tour-analysis-input"><Field label="¿Algo más que quieras aportar?"><textarea rows={3} value={contribution} disabled={busy || conflict || request.current?.saveUncertain || capacity === 0} aria-describedby={contributionHelpId} placeholder="Una duda, un detalle o algo que quieras practicar." onChange={event => { setContribution(event.target.value); setError(""); setSavedContribution(false); }} /></Field><p id={contributionHelpId} className="tour-help">Opcional. Tu aporte se guardará en el contexto de esta visita al pulsar Analizar.{capacity === 0 ? " El contexto alcanzó su límite; puedes editarlo desde Editar visita." : ` ${[...contribution].length.toLocaleString("es-MX")} de hasta ${capacity.toLocaleString("es-MX")} caracteres disponibles, según el texto.`}</p>{request.current?.saveUncertain && <p className="tour-help">Tu aporte puede haberse guardado. Reintenta para confirmarlo antes de cambiarlo.</p>}{ready && !contribution.trim() && <p className="tour-help">Añade un aporte si quieres generar un nuevo análisis.</p>}</div>}
    {savedContribution && <p role="status" className="tour-status">Tu aporte está guardado en la visita.</p>}
    <ErrorBox error={error} />
    {busy && <p role="status" className="tour-status"><LoaderCircle size={16} className="spin" />{phase === "saving" ? "Guardando tu aporte…" : phase === "analyzing" ? "Analizando visita…" : "Actualizando visita…"}</p>}
    {conflict && <button type="button" className="tour-secondary" disabled={busy} onClick={refreshVisit}>Actualizar visita</button>}
    {visit.status !== "cancelled" && <button type="button" className="tour-analyze-button" disabled={busy || conflict || (ready && !contribution.trim())} onClick={analyze}>{busy ? phase === "saving" ? "Guardando…" : "Analizando…" : ["failed", "pending"].includes(analysis?.status) || error ? "Reintentar análisis" : "Analizar"}</button>}
  </section>;
}

/** «Lo que registraste»: los datos guardados del Smart Diary, una sola vez y según Venta o No venta. */
export function DiarySavedRows({ visit }) {
  const rows = diaryDetailRows(visit);
  if (!rows.length) return null;
  return <section className="tour-feedback tour-diary-saved" aria-label="Lo que registraste"><h3>Lo que registraste</h3><dl>{rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd className="tour-preserve">{value}</dd></div>)}</dl></section>;
}

export function TourVisitDetail({ api, visitId, revision = 0, onChanged, onDeleted, onClose, compact = false }) {
  const detail = useTourVisit(api, visitId, revision);
  const [form, setForm] = useState(null), [confirm, setConfirm] = useState(null), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const mutation = useRef(null), inFlight = useRef(false);
  const visit = detail.visit;
  function changed(updatedVisit) { if (updatedVisit) detail.replace(updatedVisit); detail.retry(); onChanged?.(); }
  async function mutate(action) {
    if (!visit || inFlight.current) return;
    inFlight.current = true; setBusy(true); setError("");
    if (mutation.current?.action !== action || mutation.current?.revision !== visit.revision) mutation.current = { action, revision: visit.revision, id: crypto.randomUUID() };
    try {
      const result = await api(`/api/tour-visits/${visit.id}`, { method: action === "delete" ? "DELETE" : "PATCH", body: JSON.stringify({ expected_revision: visit.revision, request_id: mutation.current.id, ...(action === "delete" ? {} : { action }) }) });
      setConfirm(null);
      if (action === "delete") { onChanged?.(); onDeleted?.(visit.id); }
      else { detail.replace(result.visit); changed(); }
    } catch (error) { setError(error.status === 409 ? `${error.message} Actualiza el registro antes de intentar de nuevo.` : error.message); }
    finally { inFlight.current = false; setBusy(false); }
  }
  if (!visit) return <section className="tour-detail" aria-label="Detalle de visita">{detail.busy ? <p role="status">Cargando visita…</p> : <><ErrorBox error={detail.error || "Esta visita no está disponible."} retry={detail.code === "visit_not_found" ? undefined : detail.retry} /><a href="#agenda">Volver a Agenda</a></>}{onClose && <button type="button" className="tour-secondary" onClick={onClose}>Cerrar detalle</button>}</section>;
  return <article className={`tour-detail${compact ? " is-compact" : ""}`} aria-label="Detalle de visita">
    <header><div><span className={`tour-status-chip is-${visit.status}`}>{TOUR_STATUS[visit.status]}</span><h2>{visitLabel(visit)}</h2><p>{visit.event_date} · {visitTime(visit)} · Cancún</p></div>{onClose && <button type="button" aria-label="Cerrar detalle de visita" onClick={onClose}><X size={18} /></button>}</header>
    <div className="tour-detail-body">{visit.diary_prompt && visit.sold != null ? <DiarySavedRows visit={visit} /> : <><strong>Contexto guardado</strong><p className="tour-preserve">{visit.context || "Sin contexto adicional."}</p></>}
      {visit.feedback && !visit.diary_prompt && <section className="tour-feedback"><h3>Smart Diary</h3>{[["Qué pasó", "happened"], ["Qué funcionó", "worked"], ["Qué mejorarías o harías después", "improve_next"]].map(([label, field]) => visit.feedback[field] && <div key={field}><strong>{label}</strong><p className="tour-preserve">{visit.feedback[field]}</p></div>)}</section>}
      {/* Roger, 25-dic-2026: el Coach no da recomendación como salida en el Smart Diary; «Aprendizaje con IA» queda oculto del historial. */}
      {DIARY_HISTORY_ANALYSIS_ENABLED && <TourAnalysis key={visit.id} api={api} visit={visit} onChanged={changed} />}
      <div className="tour-record-actions"><a href={`#coach/${visit.id}`}>Continuar con el Coach</a>
        {visit.status === "scheduled" && <button type="button" disabled={busy} onClick={() => mutate("start")}>Iniciar visita</button>}
        {["scheduled", "in_progress"].includes(visit.status) && <button type="button" disabled={busy} onClick={event => { event.currentTarget.focus({ preventScroll: true }); setForm("reflect"); }}>Registrar cómo me fue</button>}
        {visit.status !== "cancelled" && <button type="button" disabled={busy} onClick={event => { event.currentTarget.focus({ preventScroll: true }); setForm("edit"); }}>Editar visita</button>}
        {["scheduled", "in_progress"].includes(visit.status) && <button type="button" disabled={busy} onClick={() => setConfirm("cancel")}>Cancelar visita</button>}
        <button type="button" disabled={busy} onClick={() => setConfirm("delete")}>Eliminar visita</button>
      </div>
      {confirm && <div className="tour-confirm" role="group" aria-label={confirm === "delete" ? "Confirmar eliminación" : "Confirmar cancelación"}><p>{confirm === "delete" ? "Se eliminarán esta visita, su feedback y su análisis." : "La visita quedará cancelada y conservará su contexto hasta que caduque o la elimines."}</p><button type="button" disabled={busy} onClick={() => mutate(confirm)}>{confirm === "delete" ? "Eliminar definitivamente" : "Confirmar cancelación"}</button><button type="button" disabled={busy} onClick={() => setConfirm(null)}>Volver</button></div>}
      <ErrorBox error={error} retry={error ? detail.retry : undefined} />
      <small className="tour-help">Disponible hasta {cancunParts(new Date(visit.expires_at)).date}.</small>
    </div>
    {form && <TourVisitDialog api={api} intent={form} visit={visit} onClose={() => setForm(null)} onChanged={onChanged} onSaved={value => { setForm(null); detail.replace(value); changed(); }} />}
  </article>;
}

export function MonthlyGoalDialog({ userId, currentGoal, onClose, onSaved }) {
  const [amount, setAmount] = useState(() => currentGoal > 0 ? String(currentGoal) : "");
  const [error, setError] = useState("");
  const dialog = useRef(null), trigger = useRef(null);
  const titleId = useId();
  useEffect(() => {
    trigger.current = document.activeElement;
    dialog.current?.showModal();
    dialog.current?.querySelector("input")?.focus();
    return () => { dialog.current?.close(); if (trigger.current?.isConnected) trigger.current.focus({ preventScroll: true }); };
  }, []);
  function submit(event) {
    event.preventDefault();
    try {
      const saved = saveMonthlyGoal(userId, amount);
      onSaved(saved);
    } catch (err) {
      setError(err.message);
    }
  }
  return <dialog className="tour-dialog" ref={dialog} aria-labelledby={titleId} onCancel={event => { event.preventDefault(); event.stopPropagation(); onClose(); }}>
    <header><div><h2 id={titleId}>Meta mensual</h2><p>Ajusta tu objetivo de volumen del mes (USD).</p></div><button type="button" aria-label="Cerrar editor de meta" onClick={onClose}><X size={20} /></button></header>
    <form onSubmit={submit}>
      <div className="tour-form-scroll">
        <Field label="Meta de volumen de este mes (USD)"><input type="number" min="1" step="any" inputMode="decimal" required placeholder="Escribe tu meta en USD" value={amount} onChange={event => { setAmount(event.target.value); setError(""); }} /></Field>
        <ErrorBox error={error} />
      </div>
      <footer><button type="button" className="tour-secondary" onClick={onClose}>Cancelar</button><button type="submit">Guardar meta</button></footer>
    </form>
  </dialog>;
}

export function TourDiary({ api, user, data, revision, refresh, visitId, onLocked, lockOf, onLicense }) {
  const today = cancunParts().date;
  const list = useTourVisits(api, shiftDate(today, -30), shiftDate(today, 60), revision, !data.goalsheetLocked);
  const [form, setForm] = useState(null), [goalOpen, setGoalOpen] = useState(false);
  const [goalValue, setGoalValue] = useState(() => readMonthlyGoal(user?.id));
  useEffect(() => { setGoalValue(readMonthlyGoal(user?.id)); }, [user?.id, revision]);
  const [savedNotice, setSavedNotice] = useState("");
  const noteState = useDiaryNoteDetails(api, list.visits.filter(visit => visit.status === "completed"), revision);
  const noteDetails = noteState.details;
  const completed = list.visits.filter(visit => visit.status === "completed").sort((a,b) => String(visitInstant(b)).localeCompare(String(visitInstant(a))));
  // Roger, 25-dic-2026: «Solo muéstrame las ventas». Las «No venta» se siguen registrando y cuentan en Home y métricas.
  const sales = diarySaleList(completed, noteDetails);
  const identifying = completed.length > 0 && !noteState.settled && completed.some(visit => diaryIsSale(visit, noteDetails[visit.id]) === null);
  const openedDetail = useTourVisit(api, visitId || null, revision);
  const openedSummary = visitId ? (list.visits.find(visit => visit.id === visitId) || null) : null;
  const openedSale = visitId ? diaryIsSale(openedSummary || openedDetail.visit || {}, noteDetails[visitId] || openedDetail.visit || null) : null;
  // Un enlace directo a una «No venta» (#diary/<id>) no la abre: la lista sólo muestra ventas.
  useEffect(() => { if (visitId && openedSale === false) location.hash = "diary"; }, [visitId, openedSale]);
  const open = context => { if (lockOf?.("diary")) onLicense?.(); else if (data.goalsheetLocked) onLocked?.("premium"); else setForm({ context }); };
  return <section className="tour-diary-page"><Header title="Smart Diary" subtitle="Registra tus ventas y tours. Tus métricas y tu Home se actualizan en automático." action={<Button onClick={() => open("")}>Registrar en Smart Diary</Button>} />
    <div className="tour-diary-goal-bar" aria-label="Meta mensual">
      <div><small>META DEL MES</small><strong>{goalValue > 0 ? money(goalValue) + " USD" : "Sin definir"}</strong></div>
      <button type="button" className="tour-diary-goal-btn" onClick={() => setGoalOpen(true)}><Target size={15} aria-hidden="true" /> Editar meta</button>
    </div>
      {data.goalsheetLocked ? <Card><p>Los registros vinculados requieren acceso activo.</p><Button secondary onClick={() => onLocked?.("premium")}>Ver acceso</Button></Card> : <>
        <ErrorBox error={list.error} retry={list.retry} />
        {savedNotice && <p role="status" className="tour-status tour-diary-saved-notice">{savedNotice}</p>}
        {visitId && openedSale === true && <TourVisitDetail key={visitId} api={api} visitId={visitId} revision={revision} onChanged={refresh} onDeleted={() => { location.hash = "diary"; list.retry(); }} />}
        <div className="tour-diary-list" aria-label="Tus ventas">{sales.map(visit => <DiaryNoteCard key={visit.id} visit={visit} detail={noteDetails[visit.id]} selected={visit.id === visitId} />)}</div>
        {(list.busy || identifying) && <p role="status">Cargando registros…</p>}
        {!list.busy && !identifying && !sales.length && !list.error && <Card><h2>Aún no tienes ventas registradas</h2><p>Cuando registres una venta en Smart Diary aparecerá aquí. Tus «No venta» siguen contando en tus métricas y en el Home.</p></Card>}
      </>}
    {form && <TourVisitDialog api={api} intent="reflect" initialContext={form.context} onClose={() => setForm(null)} onChanged={refresh} onSaved={visit => { setForm(null); if (visit && visit.sold === false) { setSavedNotice("Tu «No venta» se guardó y ya cuenta en tus métricas."); if (visitId) location.hash = "diary"; } else { setSavedNotice(""); location.hash = `diary/${visit.id}`; } list.retry(); }} />}
    {goalOpen && <MonthlyGoalDialog userId={user?.id} currentGoal={goalValue} onClose={() => setGoalOpen(false)} onSaved={saved => { setGoalValue(saved); setGoalOpen(false); refresh?.(); }} />}
  </section>;
}

export function LatestVisitLearning({ api, data, revision }) {
  const today = cancunParts().date;
  const list = useTourVisits(api, shiftDate(today,-30), today, revision, !data.goalsheetLocked);
  const latest = list.visits.filter(visit => visit.status === "completed" && visit.analysis_status === "ready").sort((a,b) => String(visitInstant(b)).localeCompare(String(visitInstant(a))))[0];
  const detail = useTourVisit(api, latest?.id, revision);
  const links = recommendationLinks(detail.visit?.analysis, data.steps);
  if (!links.length || detail.visit?.analysis?.context_revision !== detail.visit?.revision) return null;
  return <section className="tour-roadmap-learning"><h2>Recomendado por tu última visita</h2><div className="tour-recommendations">{links.map(link => <a key={link.step_id} href={link.href}><strong>{link.title}</strong><span>{link.reason}</span>{link.notice && <small>{link.notice}</small>}</a>)}</div><a className="tour-origin-link" href={`#agenda/${latest.id}`}>Ver visita de origen <ArrowRight size={15} /></a></section>;
}
