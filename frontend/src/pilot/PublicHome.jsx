// Portada pública. Logos temporales en assets/brand: reemplazar ese folder cuando haya marca oficial.
import React, { useState } from "react";
import GoogleButton from "./GoogleButton";
import mark from "./assets/brand/logo-sa-temporal.svg";
import lockup from "./assets/brand/logo-sa-temporal-horizontal.svg";
import avatar from "./assets/brand/avatar-e2-robot-sin-halo.webp";
import {
  DEMO_CHAT,
  DEMO_GOAL,
  DEMO_LOAN,
  DEMO_PANEL,
  DEMO_SCORE,
  LOAN_TERMS,
  addExampleSale,
  addExampleTour,
  goalSnapshot,
  previewLoan,
} from "./public-home-model.mjs";
import "./public-home.css";

const usd = (value, cents = false) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: cents ? 2 : 0,
    maximumFractionDigits: cents ? 2 : 0,
  }).format(Number(value) || 0);

function Brand({ compact = false }) {
  if (compact) {
    return (
      <a className="public-logo" href="#inicio" aria-label="Sales Academy">
        <img src={mark} alt="" width="28" height="28" />
        <span>Sales Academy</span>
      </a>
    );
  }
  return (
    <a className="public-logo" href="#inicio" aria-label="Sales Academy">
      <img className="public-lockup" src={lockup} alt="" width="168" height="39" />
      <span className="public-word"><img src={mark} alt="" width="28" height="28" />Sales Academy</span>
    </a>
  );
}

function ExampleTag() {
  return <span className="public-tag">EJEMPLO</span>;
}

export default function PublicHome({ api, onEnter, onGoogleSession }) {
  const [loan, setLoan] = useState({ ...DEMO_LOAN });
  const [goal, setGoal] = useState({ ...DEMO_GOAL, weeks: DEMO_GOAL.weeks });
  const [consent, setConsent] = useState(false);
  const quote = previewLoan(loan);
  const sheet = goalSnapshot(goal);
  const setLoanField = (key, value) => setLoan((current) => ({ ...current, [key]: value }));

  return (
    <div className="public-home">
      <header className="public-hero" id="inicio">
        <div className="public-top">
          <Brand />
          <button type="button" className="public-text" onClick={() => onEnter("login")}>Iniciar sesión</button>
        </div>
        <div className="public-hero-grid">
          <div className="public-avatar" aria-hidden="true">
            <span className="public-glow" />
            <span className="public-ring r1" />
            <span className="public-ring r2" />
            <img src={avatar} alt="" width="400" height="637" />
          </div>
          <div className="public-copy">
            <p className="public-chip"><i />Coach de ventas con IA</p>
            <h1>Practica tus ventas. <em>Gana confianza.</em></h1>
            <p className="public-sub">Ensaya cómo responder cuando un cliente te dice «Lo voy a pensar».</p>
            <button type="button" className="public-btn" onClick={() => onEnter("practice")}>Empezar a practicar <span aria-hidden="true">→</span></button>
            <p className="public-have">¿Ya tienes cuenta? <button type="button" onClick={() => onEnter("login")}>Inicia sesión</button></p>
            <a className="public-scroll" href="#ejemplo">Mira lo que recibes al registrarte ↓</a>
            <p className="public-by">by AgenticOS</p>
          </div>
        </div>
      </header>

      <main className="public-demo" id="ejemplo">
        <div className="public-wrap">
          <div className="public-demo-head">
            <p className="public-eyebrow">ASÍ SE VE POR DENTRO</p>
            <h2>Tu Sales Academy, listo desde el primer día</h2>
            <p>Un vistazo a lo que recibes al registrarte: tu panel, tus calculadoras y tu hoja de metas.</p>
            <div className="public-banner" role="note"><ExampleTag /><div><b>Home de ejemplo.</b> Todos los nombres, tours y cifras de esta sección son <b>datos demo</b>, no reales. Al registrarte verás los tuyos.</div></div>
          </div>

          <p className="public-sec"><span>1</span>Tu panel</p>
          <section className="public-card" aria-label="Vista previa del panel (ejemplo)">
            <div className="public-appbar"><i /><i /><i /><span>Inicio · tu panel</span><ExampleTag /></div>
            <div className="public-hello"><h3>Hola, {DEMO_PANEL.name}</h3><p>{DEMO_PANEL.greeting}</p></div>
            <div className="public-kpis">
              {DEMO_PANEL.kpis.map(([label, value, note]) => (
                <div key={label}><small>{label}</small><strong>{value}</strong><span>{note}</span></div>
              ))}
            </div>
            <div className="public-dash">
              <div>
                <div className="public-card-h"><h3>Agenda de hoy <small>Hora de Cancún</small></h3><span className="public-pill">2 tours</span></div>
                <ul className="public-list">
                  {DEMO_PANEL.agenda.map(([time, title, detail, status]) => (
                    <li key={time}><time>{time}</time><div><b>{title}</b><small>{detail}</small></div><span className={status === "Listo" ? "public-pill" : "public-pill warm"}>{status}</span></li>
                  ))}
                </ul>
              </div>
              <div>
                <div className="public-card-h"><h3>Meta del mes <small>Volumen en USD</small></h3><strong className="public-mint">{DEMO_PANEL.monthPercent}%</strong></div>
                <div className="public-progress" role="presentation"><span style={{ width: DEMO_PANEL.monthPercent + "%" }} /></div>
                <div className="public-tools">
                  {DEMO_PANEL.tools.map(([title, copy]) => <div key={title}><b>{title}</b><span>{copy}</span></div>)}
                </div>
              </div>
            </div>
          </section>

          <div className="public-two">
            <section className="public-card" aria-label="Calculadora de venta (ejemplo interactivo)">
              <p className="public-sec"><span>2</span>Calculadora de venta</p>
              <div className="public-card-h"><h3>Calcula tu venta <small>Mueve los valores y mira el resultado</small></h3><ExampleTag /></div>
              <label className="public-field">Precio · USD
                <input type="number" min="0.01" max="100000000" step="0.01" value={loan.price} onChange={(event) => setLoanField("price", event.target.value)} />
              </label>
              <label className="public-field">Enganche · %
                <input type="number" min="0" max="100" step="0.01" value={loan.down} onChange={(event) => setLoanField("down", event.target.value)} />
              </label>
              <label className="public-field">Costo de contrato · USD
                <input type="number" min="0" max="100000000" step="0.01" value={loan.closing} onChange={(event) => setLoanField("closing", event.target.value)} />
              </label>
              <label className="public-field">Tasa nominal anual · %
                <input type="number" min="0" max="100" step="0.01" value={loan.rate} onChange={(event) => setLoanField("rate", event.target.value)} />
              </label>
              <div className="public-field">Plazo · meses
                <div className="public-seg" role="group" aria-label="Plazo en meses">
                  {LOAN_TERMS.map((months) => (
                    <button key={months} type="button" aria-pressed={Number(loan.months) === months} onClick={() => setLoanField("months", months)}>{months} m</button>
                  ))}
                </div>
              </div>
              {quote ? (
                <div className="public-result" aria-live="polite">
                  <div className="public-total"><small>Total a pagar al firmar</small><strong>{usd(quote.dueAtSigning, true)}</strong><p>Enganche + costo de contrato</p></div>
                  <dl>
                    <div><dt>Enganche</dt><dd>{usd(quote.downPayment, true)}</dd></div>
                    <div><dt>Costo de contrato</dt><dd>{usd(quote.closingCost, true)}</dd></div>
                    <div><dt>Saldo a financiar</dt><dd>{usd(quote.principal, true)}</dd></div>
                    <div><dt>Mensualidad estimada</dt><dd>{usd(quote.monthly, true)}</dd></div>
                  </dl>
                </div>
              ) : <p className="public-fine">Revisa los valores. Usan el mismo rango que la calculadora de la app.</p>}
              <p className="public-fine">Misma fórmula que Enganche y mensualidades. El costo de contrato se paga al firmar y no se financia. Es una estimación, no una oferta.</p>
            </section>

            <section className="public-card" aria-label="Goal Sheet de ejemplo">
              <p className="public-sec"><span>3</span>Tu hoja de metas</p>
              <div className="public-card-h"><h3>Mi meta de este mes <small>Tus tours, ventas y avance</small></h3><ExampleTag /></div>
              <div className="public-gvals">
                <div><small>Meta mensual</small><strong>{usd(goal.meta)}</strong></div>
                <div><small>Actual</small><strong>{usd(sheet.volume)}</strong></div>
                <div><small>Avance</small><strong className="public-mint">{sheet.percent}%</strong></div>
              </div>
              <div className="public-progress" role="progressbar" aria-label="Avance de la meta mensual" aria-valuenow={sheet.percent} aria-valuemin={0} aria-valuemax={100}><span style={{ width: sheet.percent + "%" }} /></div>
              <p className="public-fine">Volumen en USD · Comisión estimada del mes: <b>{usd(sheet.commission)}</b> (6%)</p>
              <div className="public-kpis">
                <div><small>Tours calificados</small><strong>{sheet.tours}</strong><span>meta 28</span></div>
                <div><small>Ventas</small><strong>{sheet.sales}</strong><span>meta 8</span></div>
                <div><small>Cierre</small><strong>{sheet.closing}%</strong><span>meta 30%</span></div>
                <div><small>VPG</small><strong>{usd(sheet.vpg)}</strong><span>volumen / tour</span></div>
              </div>
              <p className="public-weeks-label">Volumen por semana · USD (ejemplo)</p>
              <div className="public-bars" role="list" aria-label="Volumen por semana, ejemplo">
                {goal.weeks.map(([label, height]) => <div key={label} role="listitem" aria-label={label}><span style={{ height: height + "%" }} aria-hidden="true" />{label}</div>)}
              </div>
              <div className="public-actions">
                <button type="button" onClick={() => setGoal((current) => addExampleSale(current, loan.price))}>+ Venta de ejemplo</button>
                <button type="button" onClick={() => setGoal((current) => addExampleTour(current))}>+ 1 tour</button>
                <button type="button" onClick={() => setGoal({ ...DEMO_GOAL, weeks: DEMO_GOAL.weeks })}>Restablecer</button>
              </div>
            </section>
          </div>

          <section className="public-card" aria-label="Práctica con el Coach (ejemplo)">
            <p className="public-sec"><span>4</span>Practica con el Coach</p>
            <div className="public-card-h"><h3>Ensaya «Lo voy a pensar» <small>El Coach hace de cliente y al final te califica</small></h3><ExampleTag /></div>
            <div className="public-coach">
              <div className="public-chat">
                {DEMO_CHAT.map(([who, label, text]) => (
                  <div key={text} className={who === "user" ? "me" : ""}><small>{label}</small><p>{text}</p></div>
                ))}
              </div>
              <div className="public-score">
                <div><b>{DEMO_SCORE.score}</b><p><b>{DEMO_SCORE.title}</b> {DEMO_SCORE.note}</p></div>
                <button type="button" className="public-btn" onClick={() => onEnter("practice")}>Empezar a practicar <span aria-hidden="true">→</span></button>
              </div>
            </div>
          </section>
        </div>

        <section className="public-cta" id="registro">
          <div className="public-wrap">
            <h2>Crea tu cuenta y <em>empieza hoy</em></h2>
            <p>Tu panel, tus calculadoras, tu Goal Sheet y el Coach de IA te esperan con tus propios datos.</p>
            <div className="public-cta-box">
              <button type="button" className="public-btn" onClick={() => onEnter("practice")}>Empezar a practicar <span aria-hidden="true">→</span></button>
              <label className="pilot-consent">
                <input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} />
                <span>Acepto el <a href="/privacidad/" target="_blank" rel="noopener">aviso de privacidad</a> para crear la cuenta con Google.</span>
              </label>
              <GoogleButton api={api} onSession={onGoogleSession} acceptPrivacy={consent} text="signup_with" note={consent ? "Usaremos tu nombre y correo de Google para tu cuenta." : "Marca el aviso de privacidad para crear tu cuenta con Google."} />
              <p className="public-have">¿Ya tienes cuenta? <button type="button" onClick={() => onEnter("login")}>Inicia sesión</button></p>
            </div>
            <ul className="public-perks"><li>Panel del vendedor</li><li>Calculadoras</li><li>Goal Sheet</li><li>Agenda y Smart Diary</li><li>Coach de IA</li></ul>
          </div>
        </section>
      </main>
      <footer className="public-foot">
        <Brand compact />
        <p>by AgenticOS · Riviera Maya, México</p>
        <p>Las cifras y nombres del home de ejemplo son datos demo.</p>
      </footer>
    </div>
  );
}
