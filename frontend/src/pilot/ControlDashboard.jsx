import React from "react";
import "./control.css";

const DIAL_R = 44;
const DIAL_C = 2 * Math.PI * DIAL_R;

function Dial({ model, pace = "" }) {
  const filled = model.dialPercent;
  return (
    <div className="cc-dial" role="img" aria-label={"Avance " + model.text.progress}>
      <svg width="104" height="104" viewBox="0 0 104 104" aria-hidden="true">
        <circle cx="52" cy="52" r={DIAL_R} fill="none" className="cc-dial-track" strokeWidth="9" />
        {filled > 0 ? (
          <circle cx="52" cy="52" r={DIAL_R} fill="none" className={"cc-dial-fill" + pace} strokeWidth="9" strokeLinecap="round"
            strokeDasharray={DIAL_C} strokeDashoffset={DIAL_C * (1 - filled / 100)} transform="rotate(-90 52 52)" />
        ) : (
          <circle cx="52" cy="52" r={DIAL_R} fill="none" className="cc-dial-dots" strokeWidth="9" strokeDasharray="2 6.9" />
        )}
        <circle cx="52" cy={52 - DIAL_R} r="5.5" className="cc-dial-start" />
      </svg>
      <div className="cc-dial-v"><b className={(model.goalDefined && model.hasMonthData ? "" : "cc-ph") + pace}>{model.text.progress}</b><small>AVANCE</small></div>
    </div>
  );
}

const Arrow = () => (
  <div className="cc-arr" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6" /></svg></div>
);

/** Tablero «Mi desempeño» con el diseño Centro de control. */
export function ControlDashboard({ model, periodLabel = "Mes actual" }) {
  const ph = (has) => (has ? "" : " cc-ph");
  const goalBar = model.goalDefined ? 100 : 0;
  const actualBar = model.goalDefined && model.hasMonthData ? model.dialPercent : 0;
  const funnelMax = Math.max(1, model.qualifiedTours, model.salesCount);
  const funnelW = (n, base) => (model.hasPeriodData ? Math.max(8, Math.round((n / funnelMax) * 100)) : base);
  const hm = model.heatmap;
  const state = model.paceState || "neutral";
  const pace = " cc-pace-" + state;
  const zero = (has) => (has ? "" : " cc-zero");
  return (
    <div className="cc" data-empty={!model.hasMonthData && !model.hasPeriodData ? "1" : "0"} data-pace={state}>
      <section className="cc-hero" aria-label="MI GOAL">
        <div className="cc-hero-top">
          <h2>MI GOAL</h2>
          <span className={"cc-status cc-pace-" + state}><i />{model.paceLabel}</span>
        </div>
        <div className="cc-hero-main">
          <div className="cc-hero-copy">
            <p className="cc-k">Actual del mes</p>
            <div className={"cc-big" + ph(model.hasMonthData) + pace}>{model.text.actual}</div>
            <p className="cc-sub">de una meta mensual de <b className={"cc-mono" + ph(model.goalDefined)}>{model.text.goal}</b></p>
          </div>
          <Dial model={model} pace={pace} />
        </div>
        <div className="cc-hero-row">
          <div>
            <small>META MENSUAL</small>
            <strong className={ph(model.goalDefined)}>{model.text.goal}</strong>
            <div className="cc-bar"><i style={{ width: goalBar + "%" }} /></div>
          </div>
          <div>
            <small>ACTUAL DEL MES</small>
            <strong className={ph(model.hasMonthData) + pace}>{model.text.actual}</strong>
            <div className="cc-bar"><i className={pace.trim()} style={{ width: actualBar + "%" }} /></div>
          </div>
        </div>
        {!model.visitor && !model.goalDefined && <a className="cc-goal-link" href="#profile">Definir meta</a>}
      </section>

      <div className="cc-sec"><h2>Embudo de ventas</h2><span>TOURS → VENTAS → CIERRE{model.period !== "month" ? " · " + periodLabel.toUpperCase() : ""}</span></div>
      <section className="cc-funnel" aria-label="Embudo de ventas">
        <div className="cc-fn">
          <div className="cc-step"><small>TOURS / QS</small><b className={ph(model.hasPeriodData) + zero(model.hasPeriodData)}>{model.text.tours}</b><em>Tours calificados</em></div>
          <Arrow />
          <div className="cc-step s2"><small>VENTAS</small><b className={ph(model.hasPeriodData) + zero(model.hasPeriodData)}>{model.text.sales}</b><em>Ventas del periodo</em></div>
          <Arrow />
          <div className="cc-step s3"><small>CIERRE</small><b className={"cc-y" + ph(model.hasPeriodData) + zero(model.hasPeriodData)}>{model.text.closing}</b><em>Ventas / tours</em></div>
        </div>
        <div className="cc-fn-bars" aria-hidden="true">
          <i style={{ width: funnelW(model.qualifiedTours, 100) + "%" }} />
          <i style={{ width: funnelW(model.salesCount, 70) + "%" }} />
          <i style={{ width: (model.hasPeriodData ? Math.max(8, Math.round(Math.min(100, model.closingPercent) * 0.42)) : 42) + "%" }} />
        </div>
        <p className="cc-fn-note">El embudo se llena conforme registras tours y ventas en tu Goal Sheet.</p>
      </section>

      <section className="cc-vpg" aria-label="VPG">
        <div className="cc-vpg-top"><div><h3>VPG</h3><p>Volumen por tour · USD</p></div><div className={"cc-val" + ph(model.hasPeriodData) + zero(model.hasPeriodData)}>{model.text.vpg}</div></div>
        <div className="cc-vb"><i className={model.hasPeriodData && model.vpg > 0 ? "on" : ""} /></div>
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
