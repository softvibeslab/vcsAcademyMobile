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
// Cuestionario bifurcado (25-dic-2026): ya no se pregunta si pidió pensarlo o dijo un no directo.
const NO_SALE_REASON_PROMPT = {
  enganche: 'el freno fue el enganche. No repitas el mismo número: pregunta qué monto sí podrían apartar y practica esa alternativa antes de volver a pedir la decisión.',
  uso: 'el freno fue el uso. Pregunta en qué sí lo usarían y escucha esa frase antes de explicar el producto otra vez.',
  desconfianza: 'la duda fue de confianza. Reconoce la duda, muestra una prueba concreta y deja una pregunta abierta en lugar de un discurso.',
};

/** Tipo de tour y canal: mismos valores y etiquetas que el Goal Sheet. */
// Venta: el tipo de tour es Q en automático (Roger, 25-dic-2026); ya no se pregunta.
export const DIARY_SALE_TOUR_TYPE = 'Q';
export const DIARY_TOUR_TYPES_NO_SALE = Object.freeze([['Q', 'Q'], ['CT', 'CT'], ['NQ', 'NQ']]);
export const DIARY_CHANNELS = Object.freeze([['agency', 'Agencia'], ['partners', 'Socios']]);
const TOUR_TYPE_LABEL = Object.freeze({ Q: 'Q', CT: 'CT', NQ: 'NQ', sin_tour: 'Sin tour' });
const CHANNEL_LABEL = Object.freeze({ agency: 'Agencia', partners: 'Socios' });
const REASON_LABEL = Object.freeze(Object.fromEntries(NO_SALE_REASONS));
const REPLY_LABEL = Object.freeze(Object.fromEntries(CLIENT_REPLIES));

export function diaryDayLabel(date) {
  const [year, month, day] = String(date || '').split('-').map(Number);
  if (!year || !month || !day) return '';
  return `${day} de ${DIARY_MONTHS[month - 1]} de ${year}`;
}

function answersOf(diary) { return diary?.diary_answers && typeof diary.diary_answers === 'object' ? diary.diary_answers : diary || {}; }

/** Recomendación local. No llama a un servicio externo: si no hay IA, el texto no queda vacío. */
export function smartDiaryPrompt(diary) {
  const name = String(diary?.client_last_name || '').trim();
  const intro = name ? `Para tu próxima visita con la familia ${name} (${diaryDayLabel(diary?.event_date)}): ` : `Para tu próxima visita (${diaryDayLabel(diary?.event_date)}): `;
  const answers = answersOf(diary);
  if (diary?.sold) {
    let follow = '';
    if (answers.follow_up_date) follow = ` Tu follow up es el ${diaryDayLabel(answers.follow_up_date)}: confírmalo antes de ese día.`;
    return intro + 'repite lo que sí cerró la venta. Abre confirmando el valor que ya aceptaron y pide un siguiente paso concreto antes de despedirte.' + follow + learnedSuffix(diary);
  }
  const why = String(diary?.seller_why || '').trim();
  const detail = NO_SALE_PROMPT[diary?.no_sale_reason]?.[diary?.client_reply]
    || (why ? NO_SALE_REASON_PROMPT[diary?.no_sale_reason] : '');
  if (!detail) return '';
  return `${intro}${detail} Tu lectura: ${why} Úsala como la primera frase que vas a practicar.${learnedSuffix(diary)}`;
}

function learnedSuffix(diary) {
  let learned = String(diary?.learned || diary?.diary_answers?.learned || '').trim();
  if (!learned) return '';
  if (!/[.!?…]$/.test(learned)) learned += '.';
  return ` Lo que aprendiste hoy: ${learned} Llévalo contigo.`;
}

/** Preguntas opcionales del cuestionario único anterior (A + B), sólo para leer registros viejos. */
export const DIARY_OPTIONAL_QUESTIONS = Object.freeze([
  ['title', 'Título', 120],
  ['happened', '¿Qué pasó?', 4000],
  ['worked', '¿Qué funcionó?', 2000],
  ['improve_next', '¿Qué mejorarías o harías después?', 2000],
  ['learned', '¿Qué aprendiste hoy?', 2000],
  ['extra', '¿Algo más que quieras aportar?', 2000],
]);

const money = value => `USD ${Number(value).toLocaleString('es-MX', { maximumFractionDigits: 2 })}`;
const percent = value => `${Number(value).toLocaleString('es-MX', { maximumFractionDigits: 2 })} %`;
function bonus(enabled, amount) {
  if (enabled === true) return amount == null ? 'Sí' : `Sí · ${money(amount)}`;
  if (enabled === false) return 'No';
  return '';
}

/**
 * «Lo que registraste»: filas [etiqueta, valor] del registro guardado, según sea Venta o No venta.
 * Los registros del cuestionario bifurcado traen diary_answers.form === 'bifurcado'.
 * Los registros anteriores muestran lo que guardaron, sin repetir el contexto.
 */
export function diaryDetailRows(visit) {
  if (!visit || visit.sold == null) return [];
  const a = visit.diary_answers && typeof visit.diary_answers === 'object' ? visit.diary_answers : {};
  const rows = [];
  const add = (label, value) => { if (value !== '' && value != null) rows.push([label, String(value)]); };
  if (a.form === 'bifurcado') {
    if (visit.sold) {
      add('Resultado', 'Venta');
      add('Fecha de venta', diaryDayLabel(visit.event_date));
      add('Tipo de tour', TOUR_TYPE_LABEL[a.tour_type] || DIARY_SALE_TOUR_TYPE);
      add('Canal', CHANNEL_LABEL[a.channel]);
      if (a.volume_usd != null) add('Volumen USD', money(a.volume_usd));
      if (a.down_payment_pct != null) add('% Enganche', percent(a.down_payment_pct));
      add('Manager', a.manager);
      add('Nombre del rep', typeof a.rep_name === 'string' ? a.rep_name.trim() : '');
      if (a.follow_up_date) add('Día de follow up', diaryDayLabel(a.follow_up_date));
      add('SPP', bonus(a.spp_enabled, a.spp_amount));
      add('Spiff', bonus(a.spiff_enabled, a.spiff_amount));
      add('Notas', typeof a.notes === 'string' ? a.notes.trim() : '');
    } else {
      add('Resultado', 'No venta');
      add('Fecha de tour', diaryDayLabel(visit.event_date));
      add('Tipo de tour', TOUR_TYPE_LABEL[a.tour_type]);
      add('Motivo de no venta', REASON_LABEL[visit.no_sale_reason]);
      add('¿Por qué crees que no vendiste?', String(visit.seller_why || '').trim());
      add('Nota', typeof a.notes === 'string' ? a.notes.trim() : '');
    }
    return rows;
  }
  // Registros anteriores al cuestionario bifurcado.
  add('Resultado', visit.sold ? 'Venta' : 'No venta');
  add('Día de la visita', diaryDayLabel(visit.event_date));
  if (visit.client_last_name) add('Apellido del cliente', String(visit.client_last_name).trim());
  if (!visit.sold) {
    add('Motivo de no venta', REASON_LABEL[visit.no_sale_reason]);
    add('Respuesta del cliente', REPLY_LABEL[visit.client_reply]);
    add('¿Por qué crees que no vendiste?', String(visit.seller_why || '').trim());
  }
  for (const [key, label] of DIARY_OPTIONAL_QUESTIONS) {
    if (key === 'title') continue;
    add(label, typeof a[key] === 'string' ? a[key].trim() : '');
  }
  return rows;
}

/** Compatibilidad: respuestas opcionales del cuestionario único anterior, con su etiqueta. */
export function diaryAnswerList(visit) {
  const answers = visit?.diary_answers;
  if (!answers || typeof answers !== 'object') return [];
  return DIARY_OPTIONAL_QUESTIONS.filter(([key]) => key !== 'title').map(([key, label]) => [label, typeof answers[key] === 'string' ? answers[key].trim() : '']).filter(([, value]) => value);
}

function numberField(value, label, { min = 0, max = Infinity, required = true } = {}) {
  const raw = typeof value === 'number' ? String(value) : String(value ?? '').trim().replace(',', '.');
  if (!raw) { if (required) throw Error(`Captura ${label}.`); return null; }
  if (!/^\d+(\.\d+)?$/.test(raw)) throw Error(`${label}: escribe un número válido.`);
  const n = Number(raw);
  if (!Number.isFinite(n) || n < min) throw Error(`${label} no puede ser menor que ${min}.`);
  if (n > max) throw Error(`${label} no puede ser mayor que ${max}.`);
  return Math.round(n * 100) / 100;
}

function yesNo(value) { return value === 'yes' ? true : value === 'no' ? false : null; }

/** Cuestionario bifurcado: la primera pregunta (Venta / No venta) define los campos que se guardan. */
export function buildSmartDiaryPayload(fields, visit = null, now = new Date()) {
  if (fields?.sold !== 'yes' && fields?.sold !== 'no') throw Error('Indica si fue venta o no venta.');
  const sold = fields.sold === 'yes';
  if (!isDateKey(fields?.date)) throw Error(sold ? 'Confirma la fecha de venta.' : 'Confirma la fecha de tour.');
  const today = cancunParts(now).date;
  if (fields.date > today) throw Error(sold ? 'La fecha de venta no puede ser futura.' : 'La fecha de tour no puede ser futura.');
  if (fields.date < shiftDate(today, -30)) throw Error('Los registros son de los últimos 30 días.');
  // El apellido del cliente ya no se pide (Roger, 24-dic-2026). Se conserva si un registro viejo lo trae.
  const lastName = text(fields.lastName || '', 80, 'Apellido').trim();
  const diary = { event_date: fields.date, ...(lastName ? { client_last_name: lastName } : {}), sold, seller_why: '' };
  if (sold) {
    if (!DIARY_CHANNELS.some(([value]) => value === fields.channel)) throw Error('Elige el canal: Agencia o Socios.');
    const volume = numberField(fields.volume, 'el volumen en USD');
    const down = numberField(fields.downPayment, 'el % de enganche', { max: 100 });
    const manager = text(fields.manager || '', 120, 'Manager').trim();
    if (!manager) throw Error('Captura el manager.');
    if (!isDateKey(fields.followUp)) throw Error('Confirma el día de follow up.');
    diary.tour_type = DIARY_SALE_TOUR_TYPE;
    diary.channel = fields.channel;
    diary.volume_usd = volume;
    diary.down_payment_pct = down;
    diary.manager = manager;
    diary.follow_up_date = fields.followUp;
    const repName = text(fields.repName || '', 120, 'Nombre del rep').trim();
    if (repName) diary.rep_name = repName;
    for (const [flag, amount, label, key] of [['spp', 'sppAmount', 'SPP', 'spp'], ['spiff', 'spiffAmount', 'Spiff', 'spiff']]) {
      const enabled = yesNo(fields[flag]);
      if (enabled !== null) diary[`${key}_enabled`] = enabled;
      if (enabled === true) diary[`${key}_amount`] = numberField(fields[amount], `cuánto fue de ${label}`);
    }
  } else {
    if (!DIARY_TOUR_TYPES_NO_SALE.some(([value]) => value === fields.tourType)) throw Error('Elige el tipo de tour: Q, CT o NQ.');
    if (!NO_SALE_REASON_PROMPT[fields.reason]) throw Error('Elige el motivo de no venta.');
    const why = text(fields.why, 2000, 'Por qué no vendiste').trim();
    if (!why) throw Error('Cuéntanos por qué crees que no vendiste.');
    diary.tour_type = fields.tourType;
    diary.no_sale_reason = fields.reason;
    diary.seller_why = why;
  }
  const notes = text(fields.notes || '', 2000, sold ? 'Notas' : 'Nota').trim();
  if (notes) diary.notes = notes;
  return visit ? { action: 'reflect', diary } : { intent: 'reflect', title: lastName || (sold ? 'Venta' : 'No venta'), context: '', diary };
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

const DIARY_MONTHS_SHORT = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const cleanText = value => typeof value === 'string' ? value.trim() : '';

/** Día legible y compacto para las tarjetas tipo nota: «25 dic 2026». */
export function diaryNoteDay(date) {
  const [year, month, day] = String(date || '').split('-').map(Number);
  if (!year || !month || !day || month < 1 || month > 12) return '';
  return day + ' ' + DIARY_MONTHS_SHORT[month - 1] + ' ' + year;
}

/** Volumen protagonista de una venta: «$25,000 USD». */
export function diaryVolumeLabel(value) {
  if (value == null || value === '') return '';
  const n = Number(value);
  if (!Number.isFinite(n)) return '';
  const cents = Math.round(n * 100) % 100 !== 0;
  return '$' + n.toLocaleString('es-MX', { minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 }) + ' USD';
}

/**
 * Tarjeta tipo nota del historial de Smart Diary.
 * «summary» es el elemento de GET /api/tour-visits (sólo resumen: id, title, status, event_date…).
 * «detail» es GET /api/tour-visits/{id}, que trae sold, no_sale_reason, seller_why y diary_answers
 * (volume_usd, down_payment_pct, channel, tour_type, manager, rep_name, follow_up_date, notes).
 */
export function diaryNoteCard(summary, detail = null) {
  const visit = detail && typeof detail === 'object' ? { ...summary, ...detail } : (summary || {});
  const a = visit.diary_answers && typeof visit.diary_answers === 'object' ? visit.diary_answers : {};
  const title = cleanText(visit.title);
  const generic = /^(venta|no venta|smart diary)$/i.test(title);
  const custom = title && !generic ? title : '';
  let sold = visit.sold === true ? true : visit.sold === false ? false : null;
  if (sold == null && /^venta$/i.test(title)) sold = true;
  if (sold == null && /^no venta$/i.test(title)) sold = false;
  const day = diaryNoteDay(visit.event_date);
  const notes = cleanText(a.notes);
  const family = cleanText(visit.client_last_name);
  const loaded = !!detail;
  if (sold === true) {
    const chips = [];
    if (a.down_payment_pct != null && a.down_payment_pct !== '') chips.push(Number(a.down_payment_pct).toLocaleString('es-MX', { maximumFractionDigits: 2 }) + '% enganche');
    if (CHANNEL_LABEL[a.channel]) chips.push(CHANNEL_LABEL[a.channel]);
    const rep = cleanText(a.rep_name), manager = cleanText(a.manager);
    if (rep) chips.push('Rep ' + rep);
    if (manager) chips.push('Manager ' + manager);
    if (a.follow_up_date) chips.push('Follow-up ' + diaryNoteDay(a.follow_up_date));
    if (family) chips.push('Familia ' + family);
    const volume = diaryVolumeLabel(a.volume_usd ?? visit.volume_usd);
    return { kind: 'sale', pill: 'Venta', tourType: '', day, headline: volume || custom || 'Venta', volume: !!volume, chips, preview: notes, pending: !loaded };
  }
  if (sold === false) {
    const why = cleanText(visit.seller_why);
    const reason = REASON_LABEL[visit.no_sale_reason] || '';
    const tourType = ['Q', 'CT', 'NQ'].includes(a.tour_type) ? a.tour_type : a.tour_type === 'sin_tour' ? 'Sin tour' : '';
    return { kind: 'nosale', pill: 'No venta', tourType, day, headline: reason ? 'Motivo: ' + reason : custom || 'No venta', volume: false, chips: family ? ['Familia ' + family] : [], preview: why || notes, pending: !loaded };
  }
  return { kind: 'unknown', pill: 'Registro', tourType: '', day, headline: custom || 'Registro de visita', volume: false, chips: [], preview: notes, pending: !loaded };
}

/**
 * ¿El registro es una Venta? (Roger, 25-dic-2026: la lista de Smart Diary sólo muestra ventas.)
 * true = venta, false = no venta, null = todavía no se sabe (hay que esperar el detalle).
 * El resumen de GET /api/tour-visits no trae «sold»; el título por defecto es «Venta» / «No venta».
 */
export function diaryIsSale(summary, detail = null) {
  if (detail && typeof detail === 'object') {
    if (detail.sold === true) return true;
    if (detail.sold === false) return false;
  }
  if (summary?.sold === true) return true;
  if (summary?.sold === false) return false;
  const title = cleanText(summary?.title);
  if (/^venta$/i.test(title)) return true;
  if (/^no venta$/i.test(title)) return false;
  if (detail && typeof detail === 'object') return false;
  return null;
}

/** Registros completados que se muestran en la lista: sólo ventas ya identificadas. */
export function diarySaleList(visits, details = {}) {
  return (Array.isArray(visits) ? visits : []).filter(visit => visit && visit.status === 'completed' && diaryIsSale(visit, details?.[visit.id]) === true);
}
