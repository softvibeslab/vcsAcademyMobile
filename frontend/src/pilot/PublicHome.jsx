// Portada pública. Logos temporales en assets/brand: reemplazar ese folder cuando haya marca oficial.
import React, { useEffect, useRef, useState } from "react";
import GoogleButton from "./GoogleButton";
import mark from "./assets/brand/logo-sa-temporal.svg";
import robotWebm from "./assets/brand/robot-coach.webm";
import robotMp4 from "./assets/brand/robot-coach.mp4";
import robotPoster from "./assets/brand/robot-poster.jpg";
import {
  coverCopy,
  isLegacyDemoRoute,
  readCoverLang,
  rememberCoverLang,
} from "./public-home-model.mjs";
import "./public-home.css";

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
  const [consent, setConsent] = useState(false);
  const [lang, setLang] = useState(() => readCoverLang(sessionStorage));
  const robotRef = useRef(null);
  const copy = coverCopy(lang);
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
    // La demo pública ya no existe: #demo y #ejemplo caen en la portada.
    const sync = () => {
      if (isLegacyDemoRoute(location.hash.slice(1))) history.replaceState(null, "", location.pathname + location.search + "#home");
    };
    sync();
    addEventListener("hashchange", sync);
    return () => removeEventListener("hashchange", sync);
  }, []);
  useEffect(() => {
    const video = robotRef.current;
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
  }, []);

  return (
    <div className="public-home">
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
            <button type="button" className="public-btn" onClick={() => onEnter("practice")}>{copy.practice} <span aria-hidden="true">→</span></button>
            <p className="public-have">{copy.have} <button type="button" onClick={() => onEnter("login")}>{copy.signIn}</button></p>
            <p className="public-by">{copy.by}</p>
          </div>
        </div>
      </header>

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
      <footer className="public-foot">
        <Brand compact />
        <p>{copy.footPlace}</p>
      </footer>
    </div>
  );
}
