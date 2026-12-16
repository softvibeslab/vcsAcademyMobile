import React, { useEffect, useRef, useState } from "react";
import { Pointer } from "lucide-react";
import { CalendarDays, NotebookPen, ArrowRight } from "lucide-react";
import { nextFollowUp } from "./control-model.mjs";
import "./control.css";
import {
  SIM_MAX_PERCENT,
  SIM_STEP,
  SIM_HOLD_MS,
  SIM_RETURN_MS,
  angleFromPoint,
  percentFromAngle,
  resolveCrossing,
  handlePoint,
  simulate,
  readDialTried,
  rememberDialTried,
} from "./ring-sim-model.mjs";

const DIAL_R = 44;
const DIAL_C = 2 * Math.PI * DIAL_R;

/**
 * Simulación del aro: solo cuando el tablero no tiene datos reales.
 * sim = null (estado en ceros) o { p, active } con p en 0–120% del ritmo.
 */
function useRingSimulation(enabled) {
  const [sim, setSim] = useState(null);
  const [tried, setTried] = useState(() => readDialTried());
  const timers = useRef([]);
  const raf = useRef(0);
  const clearTimers = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    cancelAnimationFrame(raf.current);
  };
  useEffect(() => () => clearTimers(), []);
  useEffect(() => {
    if (!enabled) {
      clearTimers();
      setSim(null);
    }
  }, [enabled]);
  const markTried = () => {
    if (!tried) {
      rememberDialTried();
      setTried(true);
    }
  };
  const start = () => {
    clearTimers();
    markTried();
    setSim((s) => ({ p: s ? s.p : 0, active: true }));
  };
  const move = (p) => setSim((s) => ({ p, active: s ? s.active : true }));
  const animateBack = (from) => {
    const reduce = typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce || from <= 0) return setSim(null);
    const t0 = performance.now();
    const tick = (now) => {
      const k = Math.min(1, (now - t0) / SIM_RETURN_MS);
      const eased = 1 - Math.pow(1 - k, 3);
      if (k >= 1) return setSim(null);
      setSim({ p: from * (1 - eased), active: false });
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
  };
  const release = () => {
    clearTimers();
    setSim((s) => {
      if (!s) return s;
      timers.current.push(setTimeout(() => animateBack(s.p), SIM_HOLD_MS));
      return { ...s, active: false };
    });
  };
  const reset = () => {
    clearTimers();
    setSim((s) => {
      if (s) animateBack(s.p);
      return s;
    });
  };
  return { sim, tried, start, move, release, reset };
}

function Dial({ model, pace = "", ring = null }) {
  const filled = model.dialPercent;
  const interactive = Boolean(ring);
  const simP = ring?.sim ? ring.sim.p : 0;
  const handle = handlePoint(simP);
  const ref = useRef(null);
  const dragging = useRef(false);
  const current = useRef(0);
  current.current = simP;

  const percentAt = (e) => {
    const box = ref.current.getBoundingClientRect();
    const a = angleFromPoint(box.left + box.width / 2, box.top + box.height / 2, e.clientX, e.clientY);
    return resolveCrossing(current.current, percentFromAngle(a));
  };
  const onPointerDown = (e) => {
    if (!interactive) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    e.preventDefault();
    dragging.current = true;
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
    ring.start();
    const p = percentAt(e);
    current.current = p;
    ring.move(p);
    ref.current.focus({ preventScroll: true });
  };
  const onPointerMove = (e) => {
    if (!dragging.current) return;
    e.preventDefault();
    const p = percentAt(e);
    current.current = p;
    ring.move(p);
  };
  const onPointerUp = (e) => {
    if (!dragging.current) return;
    dragging.current = false;
    try { e.currentTarget.releasePointerCapture(e.pointerId); } catch {}
    ring.release();
  };
  const onKeyDown = (e) => {
    if (!interactive) return;
    const cur = Math.round(current.current);
    let next = null;
    if (e.key === "ArrowRight" || e.key === "ArrowUp") next = cur + SIM_STEP;
    else if (e.key === "ArrowLeft" || e.key === "ArrowDown") next = cur - SIM_STEP;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = SIM_MAX_PERCENT;
    else if (e.key === "Escape") { e.preventDefault(); ring.reset(); return; }
    if (next === null) return;
    e.preventDefault();
    next = Math.max(0, Math.min(SIM_MAX_PERCENT, next));
    if (!ring.sim) ring.start();
    current.current = next;
    ring.move(next);
    ring.release();
  };

  const simFill = ring?.simFill ?? 0;
  const showFill = ring?.sim ? simFill > 0 : filled > 0;
  const a11y = interactive
    ? {
        role: "slider",
        tabIndex: 0,
        "aria-label": "Simular avance moviendo el aro",
        "aria-valuemin": 0,
        "aria-valuemax": SIM_MAX_PERCENT,
        "aria-valuenow": Math.round(simP),
        "aria-valuetext": Math.round(simP) + "% del ritmo de la meta (simulación)",
      }
    : { role: "img", "aria-label": "Avance " + model.text.progress };

  return (
    <div
      ref={ref}
      className={"cc-dial" + (interactive ? " cc-dial-live" : "") + (interactive && !ring.tried ? " cc-dial-hint" : "") + (ring?.sim ? " cc-dial-sim" : "")}
      {...a11y}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onKeyDown={onKeyDown}
    >
      <svg width="104" height="104" viewBox="0 0 104 104" aria-hidden="true">
        <circle cx="52" cy="52" r={DIAL_R} fill="none" className="cc-dial-track" strokeWidth="9" />
        {showFill ? (
          <circle cx="52" cy="52" r={DIAL_R} fill="none" className={"cc-dial-fill " + (ring?.sim ? ring.simPace : pace)} strokeWidth="9" strokeLinecap="round"
            strokeDasharray={DIAL_C} strokeDashoffset={DIAL_C * (1 - (ring?.sim ? simFill : filled) / 100)} transform="rotate(-90 52 52)" />
        ) : (
          <circle cx="52" cy="52" r={DIAL_R} fill="none" className="cc-dial-dots" strokeWidth="9" strokeDasharray="2 6.9" />
        )}
        {interactive && <circle cx="52" cy="52" r={DIAL_R} fill="none" className="cc-dial-hit" strokeWidth="30" />}
        {interactive && ring.sim && simP >= SIM_MAX_PERCENT - 0.5 && <circle cx="52" cy={52 - DIAL_R} r="9" className="cc-dial-lap" />}
        <circle cx={interactive ? handle.x : 52} cy={interactive ? handle.y : 52 - DIAL_R} r={interactive ? 7 : 5.5} className="cc-dial-start" data-handle={interactive ? "1" : undefined} />
        {interactive && <circle cx={handle.x} cy={handle.y} r="2.6" className="cc-dial-grip" />}
      </svg>
      {interactive && !ring.tried && !ring.sim && (
        <span className="cc-dial-hand" aria-hidden="true" data-hand="1">
          <Pointer size={22} strokeWidth={2.2} />
        </span>
      )}
      {interactive && !ring.tried && !ring.sim && (
        <svg className="cc-dial-arrows" viewBox="0 0 104 104" aria-hidden="true" data-arrows="1">
          <g className="cc-dial-arrow cc-dial-arrow-ccw">
            <path d="M46.5 18.5 A34 34 0 0 0 25.4 30.8" />
            <path d="M30.6 30.2 L25.4 30.8 L26.6 25.7" />
          </g>
          <g className="cc-dial-arrow cc-dial-arrow-cw">
            <path d="M81.4 47 A34 34 0 0 1 73.3 73.2" />
            <path d="M76.4 68.4 L73.3 73.2 L69.6 68.8" />
          </g>
        </svg>
      )}
      <div className="cc-dial-v">
        {ring?.sim ? (
          <b className={ring.simPace}>{ring.simProgress}</b>
        ) : (
          <b className={(model.goalDefined && model.hasMonthData ? "" : "cc-ph") + pace}>{model.text.progress}</b>
        )}
        <small>AVANCE</small>
      </div>
    </div>
  );
}

/** Tablero «Mi desempeño» con el diseño Centro de control. */
export function ControlDashboard({ model, reminders = [], followUpCta = null, coachCard = null }) {
  const noData = !model.hasMonthData;
  const ringState = useRingSimulation(noData);
  const sim = noData && ringState.sim ? simulate(ringState.sim.p, { goal: model.goalDefined ? model.goal : 0 }) : null;

  const ph = (has) => (has ? "" : " cc-ph");
  const goalBar = sim ? 100 : model.goalDefined ? 100 : 0;
  const actualBar = sim ? sim.dialFill : model.goalDefined && model.hasMonthData ? model.dialPercent : 0;
  const next = nextFollowUp(reminders);
  const state = sim ? sim.state : model.paceState || "neutral";
  const pace = " cc-pace-" + state;
  const zero = (has) => (has || sim ? "" : " cc-zero");
  const ring = noData
    ? {
        ...ringState,
        simFill: sim ? Math.min(100, sim.percent) : 0,
        simPace: pace,
        simProgress: sim ? sim.text.pacePercent : "",
      }
    : null;
  return (
    <div className="cc" data-empty={!model.hasMonthData && !model.hasPeriodData ? "1" : "0"} data-pace={state} data-sim={sim ? "1" : "0"}>
      <section className="cc-hero" aria-label="MI GOAL">
        <div className="cc-hero-top">
          <h2>MI GOAL {sim && <span className="cc-sim-tag">SIMULACIÓN</span>}</h2>
          <span className={"cc-status cc-pace-" + state}><i />{sim ? sim.label : model.paceLabel}</span>
        </div>
        <div className="cc-hero-main">
          <div className="cc-hero-copy">
            <p className="cc-k">Actual del mes</p>
            <div className={"cc-big" + (sim ? "" : ph(model.hasMonthData)) + pace}>{sim ? sim.text.actual : model.text.actual}</div>
            <p className="cc-sub">de una meta mensual de <b className={"cc-mono" + (sim ? "" : ph(model.goalDefined))}>{sim ? sim.text.goal : model.text.goal}</b>{sim && !model.goalDefined ? <span className="cc-sim-example"> (ejemplo)</span> : null}</p>
          </div>
          <Dial model={model} pace={pace} ring={ring} />
        </div>
        {noData && (
          <div className={"cc-ring-hint" + (ringState.tried ? " quiet" : "") + (sim ? " sim" : "")}>
            <span>{sim ? "Simulación: así cambia el tablero con tus resultados." : "Mueve el aro para ver cómo funciona"}</span>
            {sim && <button type="button" className="cc-ring-reset" onClick={ringState.reset}>Volver a ceros</button>}
          </div>
        )}
        <div className="cc-hero-row">
          <div>
            <small>META MENSUAL</small>
            <strong className={sim ? "" : ph(model.goalDefined)}>{sim ? sim.text.goal : model.text.goal}</strong>
            <div className="cc-bar"><i style={{ width: goalBar + "%" }} /></div>
          </div>
          <div>
            <small>ACTUAL DEL MES</small>
            <strong className={(sim ? "" : ph(model.hasMonthData)) + pace}>{sim ? sim.text.actual : model.text.actual}</strong>
            <div className="cc-bar"><i className={pace.trim()} style={{ width: actualBar + "%" }} /></div>
          </div>
        </div>
        {!model.visitor && !model.goalDefined && <a className="cc-goal-link" href="#profile">Definir meta</a>}
      </section>

      <section className="cc-metrics" aria-label="Mis métricas">
        <div className="cc-metrics-top"><h3>Mis métricas</h3><span>Se llenan con tu Goal Sheet</span></div>
        <div className="cc-fn cc-fn-2">
          <div className="cc-step"><small>SOCIOS</small><b className={ph(model.hasPeriodData) + zero(model.hasPeriodData)}>{model.text.partners}</b><em>Tours de Socios</em></div>
          <div className="cc-step"><small>NO SOCIOS</small><b className={ph(model.hasPeriodData) + zero(model.hasPeriodData)}>{model.text.nonPartners}</b><em>Tours de Agencia</em></div>
        </div>
        <div className="cc-fn cc-fn-3">
          <div className="cc-step s2"><small>VENTAS</small><b className={(sim ? "" : ph(model.hasPeriodData)) + zero(model.hasPeriodData)}>{sim ? sim.text.sales : model.text.sales}</b><em>Ventas del periodo</em></div>
          <div className="cc-step s3"><small>% DE CIERRE</small><b className={"cc-y" + (sim ? "" : ph(model.hasPeriodData)) + zero(model.hasPeriodData)}>{sim ? sim.text.closing : model.text.closing}</b><em>Ventas / tours</em></div>
          <div className="cc-step"><small>NÚMERO DE TOURS</small><b className={(sim ? "" : ph(model.hasPeriodData)) + zero(model.hasPeriodData)}>{sim ? sim.text.tours : model.text.tours}</b><em>Tours calificados</em></div>
        </div>
        {model.hasPeriodData && model.unassignedTours > 0 && <p className="cc-metrics-note">{model.unassignedTours} {model.unassignedTours === 1 ? "tour" : "tours"} sin canal: no se suman a Socios ni a No socios.</p>}
      </section>


      <section className="cc-diary" aria-label="Smart Diary">
        <div className="cc-diary-head"><span className="cc-diary-icon"><NotebookPen size={20} aria-hidden="true" /></span><div><h3>Smart Diary</h3><p>Registra el feedback de cada tour justo después de tu presentación.</p></div></div>
        <a className="cc-diary-link" href="#diary"><span>Abrir Smart Diary</span><ArrowRight size={16} aria-hidden="true" /></a>
      </section>

      <section className="cc-followup" aria-label="Recordatorio de follow up">
        <div className="cc-fu-head"><h3><CalendarDays size={14} aria-hidden="true" /> Recordatorio de follow up</h3><a className="cc-fu-link" href="#agenda">Ver agenda</a></div>
        {next ? (
          <div className={"cc-fu-item" + (next.overdue ? " overdue" : "")}>
            <strong>{next.note || "Seguimiento pendiente"}</strong>
            <small>{next.overdue ? "Vencido · " : ""}{followUpDateLabel(next.follow_up_date)}{next.pending > 1 ? " · " + next.pending + " pendientes" : ""}</small>
          </div>
        ) : (
          <p className="cc-fu-empty">Sin follow ups pendientes.</p>
        )}
        {followUpCta || <a className="cc-fu-add" href="#goalsheet">Agregar follow up en el Goal Sheet <ArrowRight size={14} aria-hidden="true" /></a>}
      </section>

      {coachCard}
    </div>
  );
}

const followUpDateLabel = (date) => {
  try {
    return new Intl.DateTimeFormat("es-MX", { weekday: "short", day: "numeric", month: "short" }).format(new Date(date + "T12:00:00"));
  } catch {
    return date;
  }
};
