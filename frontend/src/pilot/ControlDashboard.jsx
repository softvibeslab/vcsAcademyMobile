import React, { useEffect, useRef, useState } from "react";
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

const Arrow = () => (
  <div className="cc-arr" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6" /></svg></div>
);

/** Tablero «Mi desempeño» con el diseño Centro de control. */
export function ControlDashboard({ model, periodLabel = "Mes actual" }) {
  const noData = !model.hasMonthData;
  const ringState = useRingSimulation(noData);
  const sim = noData && ringState.sim ? simulate(ringState.sim.p, { goal: model.goalDefined ? model.goal : 0 }) : null;

  const ph = (has) => (has ? "" : " cc-ph");
  const goalBar = sim ? 100 : model.goalDefined ? 100 : 0;
  const actualBar = sim ? sim.dialFill : model.goalDefined && model.hasMonthData ? model.dialPercent : 0;
  const funnelMax = Math.max(1, model.qualifiedTours, model.salesCount);
  const funnelW = (n, base) => (model.hasPeriodData ? Math.max(8, Math.round((n / funnelMax) * 100)) : base);
  const hm = model.heatmap;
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
  const fHas = model.hasPeriodData || Boolean(sim);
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

      <div className="cc-sec"><h2>Embudo de ventas</h2><span>TOURS → VENTAS → CIERRE{model.period !== "month" ? " · " + periodLabel.toUpperCase() : ""}</span></div>
      <section className="cc-funnel" aria-label="Embudo de ventas">
        <div className="cc-fn">
          <div className="cc-step"><small>TOURS / QS</small><b className={(sim ? "" : ph(model.hasPeriodData)) + zero(model.hasPeriodData)}>{sim ? sim.text.tours : model.text.tours}</b><em>Tours calificados</em></div>
          <Arrow />
          <div className="cc-step s2"><small>VENTAS</small><b className={(sim ? "" : ph(model.hasPeriodData)) + zero(model.hasPeriodData)}>{sim ? sim.text.sales : model.text.sales}</b><em>Ventas del periodo</em></div>
          <Arrow />
          <div className="cc-step s3"><small>CIERRE</small><b className={"cc-y" + (sim ? "" : ph(model.hasPeriodData)) + zero(model.hasPeriodData)}>{sim ? sim.text.closing : model.text.closing}</b><em>Ventas / tours</em></div>
        </div>
        <div className="cc-fn-bars" aria-hidden="true">
          <i style={{ width: (sim ? Math.max(8, Math.min(100, Math.round((sim.percent / 120) * 100))) : funnelW(model.qualifiedTours, 100)) + "%" }} />
          <i style={{ width: (sim ? Math.max(6, Math.min(70, Math.round((sim.percent / 120) * 70))) : funnelW(model.salesCount, 70)) + "%" }} />
          <i style={{ width: (sim ? Math.max(4, Math.round(Math.min(100, sim.closing) * 0.42)) : model.hasPeriodData ? Math.max(8, Math.round(Math.min(100, model.closingPercent) * 0.42)) : 42) + "%" }} />
        </div>
        <p className="cc-fn-note">{sim ? "Ejemplo: el embudo se llena conforme registras tours y ventas en tu Goal Sheet." : "El embudo se llena conforme registras tours y ventas en tu Goal Sheet."}</p>
      </section>

      <section className="cc-vpg" aria-label="VPG">
        <div className="cc-vpg-top"><div><h3>VPG</h3><p>Volumen por tour · USD</p></div><div className={"cc-val" + (sim ? "" : ph(model.hasPeriodData)) + zero(model.hasPeriodData)}>{sim ? sim.text.vpg : model.text.vpg}</div></div>
        <div className="cc-vb"><i className={(sim ? sim.vpg > 0 : model.hasPeriodData && model.vpg > 0) ? "on" : ""} style={sim ? { width: Math.max(2, Math.min(100, (sim.percent / 120) * 100)) + "%" } : undefined} /></div>
        <div className="cc-vscale"><span /><span aria-hidden="true">·</span><span aria-hidden="true">·</span><span aria-hidden="true">·</span><span>USD</span></div>
      </section>

      <section className="cc-heat" aria-label="Actividad del mes">
        <div className="cc-heat-top"><h3>Actividad del mes</h3><span className="cc-cnt"><span className={ph(model.hasMonthData) + zero(model.hasMonthData)}>{model.text.records}</span> registros</span></div>
        <div className="cc-hm">
          {hm.cells.map((c) => c.empty
            ? <i key={c.key} className="pad" aria-hidden="true" />
            : <i key={c.key} className={"l" + c.level + (c.today ? " t" : "") + (c.future ? " f" : "")} title={c.date + " · " + c.count + (c.count === 1 ? " registro" : " registros")} />)}
        </div>
        <div className="cc-dow" aria-hidden="true"><span>L</span><span>M</span><span>M</span><span>J</span><span>V</span><span>S</span><span>D</span></div>
        <div className="cc-legend"><i className="l0" />Sin registros<i className="l3" />Con registros<i className="l4" />Más registros<i className="t" />Hoy</div>
      </section>
    </div>
  );
}
