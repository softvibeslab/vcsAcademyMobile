// Portada pública. Logos temporales en assets/brand: reemplazar ese folder cuando haya marca oficial.
import React, { useEffect, useRef, useState } from "react";
import GoogleButton from "./GoogleButton";
import mark from "./assets/brand/logo-sa-temporal.svg";
import robotWebm from "./assets/brand/robot-coach.webm";
import robotMp4 from "./assets/brand/robot-coach.mp4";
import robotPoster from "./assets/brand/robot-poster.jpg";
import robotAvatar from "./assets/robot-avatar-128.webp";
import {
  DEMO_GOAL,
  DEMO_LOAN,
  DEMO_MONTH_PERCENT,
  LOAN_TERMS,
  addExampleSale,
  addExampleTour,
  coverCopy,
  goalSnapshot,
  previewLoan,
  readCoverLang,
  rememberCoverLang,
  isPublicDemoRoute,
  PUBLIC_DEMO_ROUTE,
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
  return (
    <a className={compact ? "public-logo public-logo-compact" : "public-logo"} href="#inicio" aria-label="Sales Academy">
      <img className="public-mark" src={mark} alt="" width="32" height="32" />
      <span className="public-wordmark" aria-hidden="true">
        <span className="public-wordmark-text"><b>Sales</b> <span>Academy</span></span>
        <span className="public-wordmark-line" />
      </span>
    </a>
  );
}

function LangSwitch({ lang, copy, onChoose }) {
  return (
    <div className="public-lang" role="group" aria-label={copy.langLabel}>
      <button type="button" aria-pressed={lang === "es"} aria-label={copy.es} onClick={() => onChoose("es")}>ES</button>
      <button type="button" aria-pressed={lang === "en"} aria-label={copy.en} onClick={() => onChoose("en")}>EN</button>
    </div>
  );
}

export default function PublicHome({ api, onEnter, onGoogleSession }) {
  const [loan, setLoan] = useState({ ...DEMO_LOAN });
  const [goal, setGoal] = useState({ ...DEMO_GOAL, weeks: DEMO_GOAL.weeks });
  const [consent, setConsent] = useState(false);
  const [lang, setLang] = useState(() => readCoverLang(sessionStorage));
  const [route, setRoute] = useState(() => location.hash.slice(1));
  const robotRef = useRef(null);
  const demoView = isPublicDemoRoute(route);
  const openDemo = () => {
    location.hash = PUBLIC_DEMO_ROUTE;
  };
  const copy = coverCopy(lang);
  const quote = previewLoan(loan);
  const sheet = goalSnapshot(goal);
  const setLoanField = (key, value) => setLoan((current) => ({ ...current, [key]: value }));
  const chooseLang = (next) => setLang(rememberCoverLang(sessionStorage, next));

  useEffect(() => {
    const root = document.documentElement;
    const previous = root.getAttribute("lang");
    root.lang = lang;
    return () => {
      if (previous) root.setAttribute("lang", previous);
      else root.removeAttribute("lang");
    };
  }, [lang]);
  useEffect(() => {
    const sync = () => setRoute(location.hash.slice(1));
    addEventListener("hashchange", sync);
    return () => removeEventListener("hashchange", sync);
  }, []);
  useEffect(() => {
    const video = robotRef.current;
    if (demoView) return undefined;
    if (!video) return undefined;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => {
      if (motion.matches) {
        video.pause();
        return;
      }
      video.muted = true;
      video.play().catch(() => {});
    };
    sync();
    motion.addEventListener("change", sync);
    return () => motion.removeEventListener("change", sync);
  }, [demoView]);

  return (
    <div className={demoView ? "public-home public-home-demo" : "public-home"}>
      {demoView ? (
        <div className="public-top public-demo-bar">
          <button type="button" className="public-back" aria-label={copy.backLabel} onClick={() => { location.hash = "home"; }}>← {copy.back}</button>
          <LangSwitch lang={lang} copy={copy} onChoose={chooseLang} />
        </div>
      ) : (
      <header className="public-hero" id="inicio">
        <div className="public-top">
          <div className="public-brandbar">
            <Brand />
          </div>
          <LangSwitch lang={lang} copy={copy} onChoose={chooseLang} />
        </div>
        <div className="public-hero-grid">
          <div className="public-avatar">
            <span className="public-glow" />
            <span className="public-ring r1" />
            <span className="public-ring r2" />
            <video
              ref={robotRef}
              className="public-robot"
              autoPlay
              muted
              loop
              playsInline
              poster={robotPoster}
              width="560"
              height="610"
              aria-label={copy.robotLabel}
            >
              <source src={robotWebm} type="video/webm" />
              <source src={robotMp4} type="video/mp4" />
            </video>
            <img className="public-poster" src={robotPoster} alt={copy.robotLabel} width="560" height="610" />
          </div>
          <div className="public-copy">
            <ul className="public-features">
              {copy.features.map((item) => (
                <li key={item.title}>
                  <h2>{item.title}</h2>
                </li>
              ))}
            </ul>
            <p className="public-status"><span className="public-status-dot" aria-hidden="true" /><span className="public-status-prefix" aria-hidden="true">›_</span> {copy.heroStatus}<span className="public-cursor" aria-hidden="true" /></p>
            <button type="button" className="public-btn" onClick={openDemo}>{copy.practice} <span aria-hidden="true">→</span></button>
            <p className="public-have">{copy.have} <button type="button" onClick={() => onEnter("login")}>{copy.signIn}</button></p>
            <a className="public-scroll" href={"#" + PUBLIC_DEMO_ROUTE} onClick={(event) => { event.preventDefault(); openDemo(); }}>{copy.scroll}</a>
            <p className="public-by">{copy.by}</p>
          </div>
        </div>
      </header>
      )}

      {demoView && (
      <main className="public-demo" id="ejemplo">
        <div className="public-wrap">
          <div className="public-demo-head">
            <p className="public-kicker"><span aria-hidden="true">// </span>{copy.eyebrow}</p>
            <h2>{copy.demoTitle}</h2>
            <p>{copy.demoLead}</p>
            <div className="public-banner" role="note"><span className="public-tag">{copy.example}</span><div><b>{copy.bannerTitle}</b> {copy.bannerBody}</div></div>
          </div>

          <p className="public-sec"><span>1</span>{copy.secPanel}</p>
          <section className="public-card" aria-label={copy.panelLabel}>
            <div className="public-appbar"><i /><i /><i /><span>{copy.appbar}</span><span className="public-tag">{copy.example}</span></div>
            <div className="public-hello"><h3>{copy.hello} {copy.seller}</h3><p>{copy.greeting}</p></div>
            <div className="public-kpis">
              {copy.kpis.map(([label, value, note]) => (
                <div key={label}><small>{label}</small><strong>{value}</strong><span>{note}</span></div>
              ))}
            </div>
            <div className="public-dash">
              <div>
                <div className="public-card-h"><h3>{copy.agendaTitle} <small>{copy.agendaZone}</small></h3><span className="public-pill">{copy.tourCount}</span></div>
                <ul className="public-list">
                  {copy.agenda.map((item) => (
                    <li key={item.time}><time>{item.time}</time><div><b>{item.title}</b><small>{item.detail}</small></div><span className={item.warm ? "public-pill warm" : "public-pill"}>{item.status}</span></li>
                  ))}
                </ul>
              </div>
              <div>
                <div className="public-card-h"><h3>{copy.monthTitle} <small>{copy.monthUnit}</small></h3><strong className="public-mint">{DEMO_MONTH_PERCENT}%</strong></div>
                <div className="public-progress" role="presentation"><span style={{ width: DEMO_MONTH_PERCENT + "%" }} /></div>
                <div className="public-tools">
                  {copy.tools.map(([title, , text]) => <div key={title}><b>{title}</b><span>{text}</span></div>)}
                </div>
              </div>
            </div>
          </section>

          <div className="public-two">
            <section className="public-card" aria-label={copy.calcLabel}>
              <p className="public-sec"><span>2</span>{copy.secCalc}</p>
              <div className="public-card-h"><h3>{copy.calcTitle} <small>{copy.calcHint}</small></h3><span className="public-tag">{copy.example}</span></div>
              <label className="public-field">{copy.price}
                <input type="number" min="0.01" max="100000000" step="0.01" value={loan.price} onChange={(event) => setLoanField("price", event.target.value)} />
              </label>
              <label className="public-field">{copy.down}
                <input type="number" min="0" max="100" step="0.01" value={loan.down} onChange={(event) => setLoanField("down", event.target.value)} />
              </label>
              <label className="public-field">{copy.closing}
                <input type="number" min="0" max="100000000" step="0.01" value={loan.closing} onChange={(event) => setLoanField("closing", event.target.value)} />
              </label>
              <label className="public-field">{copy.rate}
                <input type="number" min="0" max="100" step="0.01" value={loan.rate} onChange={(event) => setLoanField("rate", event.target.value)} />
              </label>
              <div className="public-field">{copy.term}
                <div className="public-seg" role="group" aria-label={copy.termLabel}>
                  {LOAN_TERMS.map((months) => (
                    <button key={months} type="button" aria-pressed={Number(loan.months) === months} onClick={() => setLoanField("months", months)}>{months} m</button>
                  ))}
                </div>
              </div>
              {quote ? (
                <div className="public-result" aria-live="polite">
                  <div className="public-total"><small>{copy.due}</small><strong>{usd(quote.dueAtSigning, true)}</strong><p>{copy.dueNote}</p></div>
                  <dl>
                    <div><dt>{copy.downResult}</dt><dd>{usd(quote.downPayment, true)}</dd></div>
                    <div><dt>{copy.closingResult}</dt><dd>{usd(quote.closingCost, true)}</dd></div>
                    <div><dt>{copy.principal}</dt><dd>{usd(quote.principal, true)}</dd></div>
                    <div><dt>{copy.monthly}</dt><dd>{usd(quote.monthly, true)}</dd></div>
                  </dl>
                </div>
              ) : <p className="public-fine">{copy.invalid}</p>}
              <p className="public-fine">{copy.calcFine}</p>
            </section>

            <section className="public-card" aria-label={copy.goalLabel}>
              <p className="public-sec"><span>3</span>{copy.secGoal}</p>
              <div className="public-card-h"><h3>{copy.goalTitle} <small>{copy.goalHint}</small></h3><span className="public-tag">{copy.example}</span></div>
              <div className="public-gvals">
                <div><small>{copy.goalMeta}</small><strong>{usd(goal.meta)}</strong></div>
                <div><small>{copy.goalNow}</small><strong>{usd(sheet.volume)}</strong></div>
                <div><small>{copy.goalProgress}</small><strong className="public-mint">{sheet.percent}%</strong></div>
              </div>
              <div className="public-progress" role="progressbar" aria-label={copy.progressLabel} aria-valuenow={sheet.percent} aria-valuemin={0} aria-valuemax={100}><span style={{ width: sheet.percent + "%" }} /></div>
              <p className="public-fine">{copy.commission} <b>{usd(sheet.commission)}</b> {copy.rateNote}</p>
              <div className="public-kpis">
                <div><small>{copy.qualified}</small><strong>{sheet.tours}</strong><span>{copy.goalTours}</span></div>
                <div><small>{copy.sales}</small><strong>{sheet.sales}</strong><span>{copy.goalSales}</span></div>
                <div><small>{copy.close}</small><strong>{sheet.closing}%</strong><span>{copy.goalClose}</span></div>
                <div><small>VPG</small><strong>{usd(sheet.vpg)}</strong><span>{copy.vpgNote}</span></div>
              </div>
              <p className="public-weeks-label">{copy.weeksLabel}</p>
              <div className="public-bars" role="list" aria-label={copy.weeksAria}>
                {copy.weeks.map((label, index) => <div key={label} role="listitem" aria-label={label}><span style={{ height: DEMO_GOAL.weeks[index][1] + "%" }} aria-hidden="true" />{label}</div>)}
              </div>
              <div className="public-actions">
                <button type="button" onClick={() => setGoal((current) => addExampleSale(current, loan.price))}>{copy.addSale}</button>
                <button type="button" onClick={() => setGoal((current) => addExampleTour(current))}>{copy.addTour}</button>
                <button type="button" onClick={() => setGoal({ ...DEMO_GOAL, weeks: DEMO_GOAL.weeks })}>{copy.reset}</button>
              </div>
            </section>
          </div>

          <section className="public-card" aria-label={copy.coachLabel}>
            <p className="public-sec"><span>4</span>{copy.secCoach}</p>
            <div className="public-card-h"><img className="public-coach-avatar" src={robotAvatar} alt="" width="44" height="44" /><h3>{copy.coachTitle} <small>{copy.coachHint}</small></h3><span className="public-tag">{copy.example}</span></div>
            <div className="public-coach">
              <div className="public-chat">
                {copy.chat.map((item) => (
                  <div key={item.text} className={item.who === "user" ? "me" : ""}><small>{item.label}</small><p>{item.text}</p></div>
                ))}
              </div>
              <div className="public-score">
                <div><b>{copy.score}</b><p><b>{copy.scoreTitle}</b> {copy.scoreNote}</p></div>
                <button type="button" className="public-btn" onClick={() => onEnter("practice")}>{copy.practice} <span aria-hidden="true">→</span></button>
              </div>
            </div>
          </section>
        </div>
      </main>
      )}

      {!demoView && (
      <section className="public-cta" id="registro">
          <div className="public-wrap">
            <p className="public-kicker"><span aria-hidden="true">›_ </span>{copy.heroStatus}</p>
            <h2>{copy.ctaBefore} <em>{copy.ctaEm}</em></h2>
            <p>{copy.ctaLead}</p>
            <div className="public-cta-box">
              <button type="button" className="public-btn" onClick={() => onEnter("practice")}>{copy.practice} <span aria-hidden="true">→</span></button>
              <label className="pilot-consent">
                <input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} />
                <span>{copy.privacyBefore} <a href="/privacidad/" target="_blank" rel="noopener">{copy.privacyLink}</a> {copy.privacyAfter}</span>
              </label>
              <GoogleButton api={api} onSession={onGoogleSession} acceptPrivacy={consent} text="signup_with" note={consent ? copy.googleOn : copy.googleOff} />
              <p className="public-have">{copy.have} <button type="button" onClick={() => onEnter("login")}>{copy.signIn}</button></p>
            </div>
            <ul className="public-perks">{copy.perks.map((item) => <li key={item}>{item}</li>)}</ul>
          </div>
        </section>
      )}
      <footer className="public-foot">
        <Brand compact />
        <p>{copy.footPlace}</p>
        <p>{copy.footDemo}</p>
      </footer>
    </div>
  );
}
