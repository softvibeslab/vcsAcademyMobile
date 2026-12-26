import React, { useState } from 'react';
import {ArrowLeft, Sun, Moon, Briefcase, Users, Check, Target} from 'lucide-react';
import welcomeRobot from './assets/robot-avatar-welcome.webp';
import welcomeRobot360 from './assets/robot-avatar-welcome-360.webp';
import introRobot from './assets/robot-avatar-intro.webp';
import fullRobot from './assets/robot-coach-full.webp';
import fullRobot360 from './assets/robot-coach-full-360.webp';
import './onboarding-intro.css';
import { SIGNUP_ROLES, SHOW_REGISTER_SCREEN, SKIP_AUTH_AFTER_PROFILE, AFTER_PROFILE_VIEW } from './signup-role-model.mjs';

const ROLE_ICONS = { sales_rep: Briefcase, manager: Users };
import icon256 from './assets/robot-avatar-256.webp';
import icon128 from './assets/robot-avatar-128.webp';
import icon64 from './assets/robot-avatar-64.webp';
import icon40 from './assets/robot-avatar-40.png';
import { InstallButton } from "./Install";
import { DEFAULT_MONTHLY_GOAL, readPendingGoal, savePendingGoal } from "./control-model.mjs";

// Decorativo: no traduce la app. Pasar a true cuando el onboarding sea bilingüe.
export const SHOW_ONBOARDING_LANGUAGE_SWITCH = false;

const COACH_ALT = {
  welcome: 'Retrato del AI Sales Coach',
  intro: 'AI Sales Coach, de hombros hacia arriba',
  icon: 'Rostro del AI Sales Coach',
};

export function CoachIllustration({intro=false, icon=false, className='', alt, sizes}) {
  const kind = icon ? 'icon' : intro ? 'intro' : 'welcome';
  const classNames = ['pilot-robot', kind === 'intro' && 'pilot-robot-intro', kind === 'icon' && 'pilot-robot-icon', className].filter(Boolean).join(' ');
  const label = alt ?? COACH_ALT[kind];
  if (kind === 'icon') {
    return <img className={classNames} src={icon128} srcSet={`${icon40} 40w, ${icon64} 64w, ${icon128} 128w, ${icon256} 256w`} sizes={sizes || '48px'} width={128} height={128} alt={label}/>;
  }
  if (kind === 'intro') {
    return <img className={classNames} src={introRobot} width={560} height={679} alt={label}/>;
  }
  return <img className={classNames} src={welcomeRobot} srcSet={`${welcomeRobot360} 360w, ${welcomeRobot} 720w`} sizes={sizes || '(max-width: 600px) 160px, 210px'} width={720} height={744} alt={label}/>;
}
// Presentación del AI Coach: robot de cuerpo completo, de pie dentro de la pantalla.
export function CoachFullBody() {
  return <div className="pilot-robot-stage"><span className="pilot-robot-aura" aria-hidden="true"/><span className="pilot-robot-floor" aria-hidden="true"/><img className="pilot-robot-full" src={fullRobot} srcSet={fullRobot360+' 360w, '+fullRobot+' 720w'} sizes="(max-width: 600px) 260px, 400px" width={720} height={1280} alt="AI Sales Coach, un robot de cuerpo completo que te saluda"/></div>;
}
// Núcleo agéntico: avatar del coach con anillos y nodos orbitando (solo CSS, sin rectángulo).
export function AgentCore() {
  return <div className="pilot-agent-core" aria-hidden="true"><span className="pilot-core-pulse"/><span className="pilot-core-pulse p2"/><span className="pilot-core-ring r1"/><span className="pilot-core-ring r2"/><span className="pilot-core-orbit"><i/></span><span className="pilot-core-orbit o2"><i/></span><span className="pilot-core-orbit o3"><i/></span><img className="pilot-core-img" src={icon256} srcSet={icon128+' 128w, '+icon256+' 256w'} sizes="(min-width: 900px) 124px, 108px" width={256} height={256} alt=""/></div>;
}
const GOAL_PRESETS = [25000, 50000, 100000];

export default function Onboarding({view,setView,role,setRole,loginFrom,goHome,theme,toggleTheme,onVisitor}) {
 const [goalAmount, setGoalAmount] = useState(() => String(readPendingGoal() || DEFAULT_MONTHLY_GOAL));
 const [goalError, setGoalError] = useState('');
 const finishOnboarding = () => SKIP_AUTH_AFTER_PROFILE&&onVisitor?onVisitor():AFTER_PROFILE_VIEW==='login'?loginFrom('profile'):setView('register');
 const saveGoalAndContinue = (e) => {
  e.preventDefault();
  const parsed = Number(goalAmount);
  if (!(parsed > 0) || !Number.isFinite(parsed)) { setGoalError('Escribe una meta mensual mayor a cero.'); return; }
  setGoalError('');
  savePendingGoal(parsed);
  finishOnboarding();
 };
 const skipGoal = () => { setGoalError(''); savePendingGoal(0); finishOnboarding(); };
 const backAction = view==='goal' ? ()=>setView('profile') : view==='profile' ? ()=>setView('intro') : goHome;
 return <main className={'pilot-onboarding onboarding-'+view}>
  <div className="pilot-controls">{SHOW_ONBOARDING_LANGUAGE_SWITCH && <span className="pilot-languages"><b>ES</b><span title="La app está disponible en español">EN</span></span>}<div className="pilot-themes"><button aria-label="Tema claro" aria-pressed={theme==='light'} onClick={()=>theme!=='light'&&toggleTheme()}><Sun size={14}/></button><button aria-label="Tema oscuro" aria-pressed={theme==='dark'} onClick={()=>theme!=='dark'&&toggleTheme()}><Moon size={14}/></button></div></div>
  <header className="pilot-onboarding-brand">{view!=='welcome'&&<button className="pilot-back" aria-label="Volver" onClick={backAction}><ArrowLeft size={20}/></button>}<strong>Sales Academy</strong></header>
  {view==='welcome'?<><div className="pilot-coach-pill"><i/>AI Sales Coach</div><div className="pilot-welcome-art"><CoachIllustration/></div><section className="pilot-welcome-copy"><h1>Practica tus ventas.<br/>Gana confianza.</h1><p>Entrena objeciones y prepara tu próxima presentación.</p></section><div className="pilot-onboarding-actions"><button className="button" onClick={()=>setView('intro')}>Comenzar</button><button className="button secondary" onClick={()=>loginFrom('welcome','home')}>Ya tengo una cuenta</button>{SHOW_REGISTER_SCREEN && <button className="text-button" onClick={()=>setView('register')}>Crear cuenta gratis</button>}<InstallButton className="onboarding"/></div></>:<>
   {view==='intro'&&<><section className="pilot-intro-content pilot-intro-full"><div className="pilot-speech"><h1>Conoce a tu coach.</h1><p>¡Hola! Soy tu AI Sales Coach.<br/>Vamos a crear tu cuenta para empezar.</p></div><CoachFullBody/></section><div className="pilot-onboarding-actions"><button className="button" onClick={()=>setView('profile')}>Continuar</button></div></>}
   {view==='profile'&&<><AgentCore/><div className="pilot-profile-head"><h1>¿Cuál es tu perfil?</h1><p>Selecciona cómo participas en el ciclo de ventas.</p></div><div className="pilot-role-list">{SIGNUP_ROLES.map(({id,label,description})=>{const Icon=ROLE_ICONS[id];return <button key={id} className={'pilot-choice '+(role===id?'selected':'')} aria-label={label} aria-pressed={role===id} onClick={()=>setRole(id)}><Icon size={23}/><span><strong>{label}</strong><small>{description}</small></span><span className="pilot-radio">{role===id&&<Check size={14}/>}</span></button>;})}</div><div className="pilot-onboarding-actions"><button className="button" onClick={()=>setView('goal')}>Continuar</button></div></>}
   {view==='goal'&&<form className="pilot-goal-step" onSubmit={saveGoalAndContinue}><span className="pilot-goal-badge" aria-hidden="true"><Target size={28}/></span><div className="pilot-profile-head"><h1>Define tu meta del mes</h1><p>Con cada venta que registres en Smart Diary calcularemos tu avance en automático.</p></div><div className="pilot-goal-presets" role="group" aria-label="Metas sugeridas">{GOAL_PRESETS.map(v=><button type="button" key={v} className={'pilot-goal-chip'+(Number(goalAmount)===v?' selected':'')} onClick={()=>{setGoalAmount(String(v));setGoalError('');}}>{'$' + v.toLocaleString('en-US')}</button>)}</div><label className="pilot-goal-field"><span>Meta mensual de volumen (USD)</span><input type="number" min="1" step="any" inputMode="decimal" required value={goalAmount} onChange={e=>{setGoalAmount(e.target.value);setGoalError('');}} placeholder="50000"/></label>{goalError&&<p className="pilot-goal-error" role="alert">{goalError}</p>}<div className="pilot-onboarding-actions"><button type="submit" className="button">Guardar meta y continuar</button><button type="button" className="text-button" onClick={skipGoal}>Omitir por ahora</button></div></form>}
  </>}
  <footer className="pilot-attribution">by AgenticOS</footer>
 </main>
}
