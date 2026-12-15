import React from 'react';
import {ArrowLeft, Sun, Moon, Briefcase, Users, Building2, Check} from 'lucide-react';
import welcomeRobot from './assets/robot-avatar-welcome.webp';
import welcomeRobot360 from './assets/robot-avatar-welcome-360.webp';
import introRobot from './assets/robot-avatar-intro.webp';
import icon256 from './assets/robot-avatar-256.webp';
import icon128 from './assets/robot-avatar-128.webp';
import icon64 from './assets/robot-avatar-64.webp';
import icon40 from './assets/robot-avatar-40.png';
import { InstallButton } from "./Install";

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
export default function Onboarding({view,setView,role,setRole,destination,setDestination,choices,onGuest,loginFrom,theme,toggleTheme}) {
 const progress={intro:20,profile:45,start:75}[view];
 return <main className={'pilot-onboarding onboarding-'+view}>
  <div className="pilot-controls">{SHOW_ONBOARDING_LANGUAGE_SWITCH && <span className="pilot-languages"><b>ES</b><span title="La app está disponible en español">EN</span></span>}<div className="pilot-themes"><button aria-label="Tema claro" aria-pressed={theme==='light'} onClick={()=>theme!=='light'&&toggleTheme()}><Sun size={14}/></button><button aria-label="Tema oscuro" aria-pressed={theme==='dark'} onClick={()=>theme!=='dark'&&toggleTheme()}><Moon size={14}/></button></div></div>
  <header className="pilot-onboarding-brand">{view!=='welcome'&&<button className="pilot-back" aria-label="Volver" onClick={()=>setView({intro:'welcome',profile:'intro',start:'profile'}[view])}><ArrowLeft size={20}/></button>}<strong>Sales Academy</strong></header>
  {view==='welcome'?<><div className="pilot-coach-pill"><i/>AI Sales Coach</div><div className="pilot-welcome-art"><CoachIllustration/></div><section className="pilot-welcome-copy"><h1>Practica tus ventas.<br/>Gana confianza.</h1><p>Entrena objeciones y prepara tu próxima presentación.</p></section><div className="pilot-onboarding-actions"><button className="button" onClick={()=>setView('intro')}>Comenzar</button><button className="button secondary" onClick={()=>loginFrom('welcome','home')}>Ya tengo una cuenta</button><button className="text-button" onClick={()=>setView('register')}>Crear cuenta gratis</button><InstallButton className="onboarding"/></div></>:<>
   <div className="pilot-onboarding-progress" role="progressbar" aria-label="Progreso del onboarding" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}><span style={{width:progress+'%'}}/></div>
   {view==='intro'&&<><section className="pilot-intro-content"><div className="pilot-speech"><h1>Conoce a tu coach.</h1><p>¡Hola! Soy tu AI Sales Coach.<br/>Vamos a conocerte antes de comenzar.</p></div><CoachIllustration intro/></section><div className="pilot-onboarding-actions"><button className="button" onClick={()=>setView('profile')}>Continuar</button></div></>}
   {view==='profile'&&<><div className="pilot-question"><CoachIllustration icon/><div className="pilot-speech"><h1>¿Cuál es tu perfil?</h1><p>Selecciona cómo participas en el ciclo de ventas.</p></div></div><div className="pilot-role-list">{[['sales_rep','Representante de ventas','Entrena y lleva tu método a cada conversación.',Briefcase],['manager','Gerente o coach','Acompaña y desarrolla a tu equipo.',Users],['admin','Dirección y administración','Soluciones para tu organización.',Building2]].map(([id,label,copy,Icon])=><button key={id} className={'pilot-choice '+(role===id?'selected':'')} aria-label={label} aria-pressed={role===id} onClick={()=>setRole(id)}><Icon size={23}/><span><strong>{label}</strong><small>{copy}</small></span><span className="pilot-radio">{role===id&&<Check size={14}/>}</span></button>)}</div><div className="pilot-onboarding-actions"><button className="button" onClick={()=>setView(role==='sales_rep'?'start':role==='manager'?'manager':'direction')}>Continuar</button></div></>}
   {view==='start'&&<><div className="pilot-question"><CoachIllustration icon/><div className="pilot-speech"><h1>¿Por dónde prefieres empezar?</h1></div></div><div className="pilot-entry-list" role="radiogroup" aria-label="Punto de inicio">{choices.map(([number,title,description,target])=><label key={target} className={'pilot-choice '+(destination===target?'selected':'')}><span><strong>{title}</strong><small>{description}</small></span><input type="radio" name="entry" checked={destination===target} onChange={()=>setDestination(target)}/></label>)}</div><p className="pilot-choice-help">Podrás acceder a todas las secciones en cualquier momento.</p><div className="pilot-onboarding-actions"><button className="button" disabled={!choices.some(c=>c[3]===destination)} onClick={()=>onGuest(destination)}>Continuar al módulo</button><button className="text-button" onClick={()=>setView('account')}>Quiero guardar mi progreso</button></div></>}
  </>}
  <footer className="pilot-attribution">by AgenticOS</footer>
 </main>
}
