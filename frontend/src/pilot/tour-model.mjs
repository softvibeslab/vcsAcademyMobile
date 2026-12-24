import { isDateKey } from '../components/calendar/calendar-model.mjs';
import { stepAction } from './access-model.mjs';

export const TOUR_STATUS = Object.freeze({ scheduled: 'Programado', in_progress: 'En curso', completed: 'Finalizada', cancelled: 'Cancelada' });
export const TOUR_INTENTS = Object.freeze([['start', 'Iniciar visita'], ['schedule', 'Programar tour'], ['reflect', 'Smart Diary']]);
export const NO_SALE_REASONS = Object.freeze([['enganche', 'Enganche'], ['uso', 'Uso'], ['desconfianza', 'Desconfianza']]);
export const CLIENT_REPLIES = Object.freeze([['pensar', 'Pidió pensarlo'], ['directo', 'Dijo un no directo']]);
export const isVisitId = value => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
export function cancunParts(now = new Date()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Cancun', year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit', hourCycle:'h23' }).formatToParts(now).map(p => [p.type,p.value]));
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
}
export function shiftDate(date, days) { const d = new Date(`${date}T12:00:00Z`); d.setUTCDate(d.getUTCDate()+days); return d.toISOString().slice(0,10); }
export function visitInstant(visit) { return (visit?.status === 'scheduled' ? visit.scheduled_at : visit?.status === 'completed' ? visit.completed_at : visit?.started_at || visit?.scheduled_at || visit?.cancelled_at) || visit?.event_date; }
export function visitTime(visit) { const value = visitInstant(visit); return value && Number.isFinite(Date.parse(value)) ? cancunParts(new Date(value)).time : ''; }
export function visitLabel(visit) { return visit?.title?.trim() || `Visita ${visit?.event_date || ''}${visitTime(visit) ? ' · '+visitTime(visit) : ''}`; }
export function initialVisitFields(intent, context = '', visit = null, now = new Date()) {
  const current = cancunParts(now);
  const at = visitInstant(visit);
  const original = at && Number.isFinite(Date.parse(at)) ? cancunParts(new Date(at)) : current;
  const tomorrow = /\bmañana\b/i.test(context) && !/\b(?:por|en|de) la mañana\b/i.test(context);
  return { title: visit?.title || '', context: visit?.context || context, date: intent === 'schedule' ? (tomorrow ? shiftDate(current.date,1) : current.date) : intent === 'reflect' && !visit && /\bayer\b/i.test(context) ? shiftDate(current.date,-1) : intent === 'edit' ? original.date : current.date,
    time: intent === 'schedule' ? '' : intent === 'edit' ? original.time : current.time,
    happened: visit?.feedback?.happened || (intent === 'reflect' ? context : ''), worked: visit?.feedback?.worked || '', improve_next: visit?.feedback?.improve_next || '' };
}
function text(value, max, name) { const v=typeof value==='string'?value:''; if(v.length>max)throw Error(`${name}: máximo ${max} caracteres.`); return v; }
function timestamp(date,time) { if(!isDateKey(date))throw Error('Confirma una fecha válida.');if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(time||''))throw Error('Confirma la hora de la visita.');return `${date}T${time}:00-05:00`; }
export function buildVisitPayload(fields, intent, visit = null, now = new Date()) {
  const title=text(fields.title,120,'Referencia').trim(), context=text(fields.context,6000,'Contexto');
  const feedback={happened:text(fields.happened,4000,'Qué pasó'),worked:text(fields.worked,2000,'Qué funcionó'),improve_next:text(fields.improve_next,2000,'Qué mejorarías')};
  const withFeedback=intent==='reflect'||(intent==='edit'&&visit?.status==='completed');
  if(withFeedback&&!feedback.happened.trim())throw Error('Cuéntanos qué pasó en la visita.');
  const narrative=(intent==='reflect'&&visit?visit.context||'':context)+(withFeedback?Object.values(feedback).join(''):'');
  if(narrative.length>10000)throw Error('El contexto y el feedback juntos admiten hasta 10 000 caracteres.');
  if(new TextEncoder().encode(narrative).length>24000)throw Error('El texto es demasiado largo. Reduce un poco el contexto o feedback.');
  if(intent==='start')return{intent:'start',title,context};
  if(intent==='schedule') {const at=timestamp(fields.date,fields.time);if(Date.parse(at)<=now.getTime())throw Error('Selecciona una fecha y hora futuras.');return{intent:'schedule',title,context,scheduled_at:at};}
  if(intent==='reflect') {let at=timestamp(fields.date,fields.time); const current=cancunParts(now); if(!fields.timeEdited && visit?.started_at && fields.date===current.date && fields.time===current.time && Date.parse(at)<=Date.parse(visit.started_at) && Date.parse(visit.started_at)<=now.getTime()) at=now.toISOString(); const value=Date.parse(at);if(value>now.getTime())throw Error('La visita debe haber ocurrido; confirma una hora pasada o actual.');if(value<=now.getTime()-30*86400000)throw Error('Los registros vinculados deben ser de los últimos 30 días. Puedes usar tus notas personales anteriores.');if(visit?.started_at&&value<=Date.parse(visit.started_at))throw Error('La hora de finalización debe ser posterior al inicio.');return visit?{action:'reflect',completed_at:at,feedback}:{intent:'reflect',title,context,scheduled_at:at,feedback};}
  if(intent==='edit'&&visit){const result={action:'edit',title,context};if(visit.status==='scheduled'){const at=timestamp(fields.date,fields.time);if(Date.parse(at)<=now.getTime())throw Error('Selecciona una fecha y hora futuras.');result.scheduled_at=at;}if(visit.status==='completed')result.feedback=feedback;return result;}
  throw Error('Selecciona cómo quieres registrar la visita.');
}
const DIARY_MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const NO_SALE_PROMPT = {
  enganche: {
    pensar: 'el freno fue el enganche y pidieron pensarlo. Lleva dos caminos claros de enganche, confirma cuál les deja tranquilos y cierra con una pregunta de decisión.',
    directo: 'dijeron que no por el enganche. No repitas el mismo número. Pregunta qué monto sí podrían apartar y practica esa alternativa antes de volver a pedir la decisión.',
  },
  uso: {
    pensar: 'el freno fue el uso y quieren pensarlo. Haz que describan cómo lo usarían este año y ata ese uso a una fecha concreta.',
    directo: 'dijeron que no por el uso. Pregunta en qué sí lo usarían y escucha esa frase antes de explicar el producto otra vez.',
  },
  desconfianza: {
    pensar: 'la duda fue de confianza y quieren pensarlo. Lleva una sola prueba verificable y pide que te digan qué les faltó creer.',
    directo: 'dijeron que no por desconfianza. Reconoce la duda, muestra una prueba concreta y deja una pregunta abierta en lugar de un discurso.',
  },
};

export function diaryDayLabel(date) {
  const [year, month, day] = String(date || '').split('-').map(Number);
  if (!year || !month || !day) return '';
  return `${day} de ${DIARY_MONTHS[month - 1]} de ${year}`;
}

/** Recomendación local. No llama a un servicio externo: si no hay IA, el texto no queda vacío. */
export function smartDiaryPrompt(diary) {
  const name = String(diary?.client_last_name || '').trim();
  const intro = name ? `Para tu próxima visita con la familia ${name} (${diaryDayLabel(diary?.event_date)}): ` : `Para tu próxima visita (${diaryDayLabel(diary?.event_date)}): `;
  if (diary?.sold) return intro + 'repite lo que sí cerró la venta. Abre confirmando el valor que ya aceptaron y pide un siguiente paso concreto antes de despedirte.' + learnedSuffix(diary);
  const detail = NO_SALE_PROMPT[diary?.no_sale_reason]?.[diary?.client_reply];
  if (!detail) return '';
  return `${intro}${detail} Tu lectura: ${String(diary.seller_why || '').trim()} Úsala como la primera frase que vas a practicar.${learnedSuffix(diary)}`;
}

function learnedSuffix(diary) {
  let learned = String(diary?.learned || '').trim();
  if (!learned) return '';
  if (!/[.!?…]$/.test(learned)) learned += '.';
  return ` Lo que aprendiste hoy: ${learned} Llévalo contigo.`;
}

/** Preguntas opcionales del cuestionario único de Smart Diary (A + B), en el orden en que se muestran y se guardan. */
export const DIARY_OPTIONAL_QUESTIONS = Object.freeze([
  ['title', 'Título', 120],
  ['happened', '¿Qué pasó?', 4000],
  ['worked', '¿Qué funcionó?', 2000],
  ['improve_next', '¿Qué mejorarías o harías después?', 2000],
  ['learned', '¿Qué aprendiste hoy?', 2000],
  ['extra', '¿Algo más que quieras aportar?', 2000],
]);

/** Respuestas del cuestionario único guardadas en un registro, con su etiqueta, sólo las que tienen texto. */
export function diaryAnswerList(visit) {
  const answers = visit?.diary_answers;
  if (!answers || typeof answers !== 'object') return [];
  return DIARY_OPTIONAL_QUESTIONS.filter(([key]) => key !== 'title').map(([key, label]) => [label, typeof answers[key] === 'string' ? answers[key].trim() : '']).filter(([, value]) => value);
}

export function buildSmartDiaryPayload(fields, visit = null, now = new Date()) {
  if (!isDateKey(fields?.date)) throw Error('Confirma el día de la visita.');
  const today = cancunParts(now).date;
  if (fields.date > today) throw Error('El día de la visita no puede ser futuro.');
  if (fields.date < shiftDate(today, -30)) throw Error('Los registros son de los últimos 30 días.');
  // El apellido del cliente ya no se pide (Roger, 24-dic-2026). Se conserva si un registro viejo lo trae.
  const lastName = text(fields.lastName || '', 80, 'Apellido').trim();
  if (fields.sold !== 'yes' && fields.sold !== 'no') throw Error('Indica si vendiste o no.');
  const diary = { event_date: fields.date, ...(lastName ? { client_last_name: lastName } : {}), sold: fields.sold === 'yes', seller_why: '' };
  if (fields.sold === 'no') {
    if (!NO_SALE_PROMPT[fields.reason]) throw Error('Elige el motivo de no venta.');
    if (fields.reply !== 'pensar' && fields.reply !== 'directo') throw Error('Indica si pidió pensarlo o dijo un no directo.');
    const why = text(fields.why, 2000, 'Por qué no vendiste').trim();
    if (!why) throw Error('Cuéntanos por qué crees que no vendiste.');
    diary.no_sale_reason = fields.reason;
    diary.client_reply = fields.reply;
    diary.seller_why = why;
  }
  // Cuestionario único: las preguntas de texto libre son opcionales y sólo se envían si tienen texto.
  const optional = {};
  for (const [key, label, max] of DIARY_OPTIONAL_QUESTIONS) {
    const value = text(fields[key] || '', max, label.replace(/^¿|\?$/g, '')).trim();
    if (value) optional[key] = value;
  }
  Object.assign(diary, optional);
  // Mismo límite que el servidor: contexto + feedback hasta 10 000 caracteres y 24 000 bytes.
  const narrative = [fields.why || '', ...DIARY_OPTIONAL_QUESTIONS.filter(([key]) => key !== 'title').map(([key]) => optional[key] || '')].join('');
  if (narrative.length > 9000) throw Error('El texto es demasiado largo. Reduce un poco tus respuestas.');
  if (new TextEncoder().encode(narrative).length > 22000) throw Error('El texto es demasiado largo. Reduce un poco tus respuestas.');
  return visit ? { action: 'reflect', diary } : { intent: 'reflect', title: optional.title || lastName || 'Smart Diary', context: '', diary };
}

export function shouldOfferTour(message, linked, dismissed) { return !linked&&!dismissed&&/\b(tour|tours|visita|visitas)\b/i.test(message); }
export function promptIsValid(prompt) { return prompt?.kind==='tour_registration'&&Array.isArray(prompt.actions)&&prompt.actions.length===3&&TOUR_INTENTS.every(([intent],i)=>prompt.actions[i]===intent); }
export function visitEvents(visits) { return (Array.isArray(visits)?visits:[]).filter(v=>v&&isDateKey(v.event_date)&&Object.hasOwn(TOUR_STATUS,v.status)).map(visit=>({id:`visit:${visit.id}`,visitId:visit.id,date:visit.event_date,title:`${visitTime(visit)} ${visitLabel(visit)}`.trim(),kind:`visit-${visit.status}`,amount:null,note:TOUR_STATUS[visit.status],visit})); }
export function recommendationLinks(analysis, steps) {
  if(analysis?.status!=='ready')return[];
  return (Array.isArray(analysis.recommended_steps)?analysis.recommended_steps:[]).slice(0,3).map(rec=>{
    const step=(steps||[]).find(s=>s.id===rec.step_id);
    if(!step)return{step_id:rec.step_id,title:'Recomendación no disponible',reason:'El catálogo cambió. Consulta tus lecciones disponibles.',href:'#roadmap',notice:'Consulta el Roadmap.'};
    const action=stepAction(step);return{step_id:step.id,title:step.title,reason:typeof rec.reason==='string'?rec.reason:'',href:action.kind==='open'?`#lesson/${step.id}`:'#roadmap',notice:action.kind==='plan'?`Requiere ${action.level==='premium'?'Premium':'acceso a la lección'}.`:action.kind==='progress'?'Completa el paso anterior.':''};
  });
}
