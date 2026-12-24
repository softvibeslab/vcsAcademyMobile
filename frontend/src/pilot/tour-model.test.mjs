import test from 'node:test';
import assert from 'node:assert/strict';
import { cancunParts, buildSmartDiaryPayload, buildVisitPayload, smartDiaryPrompt, visitEvents, recommendationLinks, shouldOfferTour, promptIsValid, DIARY_OPTIONAL_QUESTIONS, diaryAnswerList } from './tour-model.mjs';
const now = new Date('2026-11-23T02:30:00Z');
const fields = { title:' Visita mañana ', date:'2026-11-23', time:'10:00', context:'Contexto confirmado', happened:'Expuse la propuesta', worked:'Escuchar', improve_next:'Una pregunta abierta' };

test('calendar dates use Cancun instead of UTC or device timezone',()=>{
 assert.deepEqual(cancunParts(now),{date:'2026-11-22',time:'21:30'});
});
test('schedule requires an explicit future time and normalizes the offset',()=>{
 assert.throws(()=>buildVisitPayload({...fields,time:''},'schedule',null,now),/hora/i);
 assert.throws(()=>buildVisitPayload({...fields,date:'2026-11-22',time:'10:00'},'schedule',null,now),/futur/i);
 assert.deepEqual(buildVisitPayload(fields,'schedule',null,now),{intent:'schedule',title:'Visita mañana',context:'Contexto confirmado',scheduled_at:'2026-11-23T10:00:00-05:00'});
});
test('start never submits a client timestamp and reflects preserve their own date',()=>{
 assert.deepEqual(buildVisitPayload(fields,'start',null,now),{intent:'start',title:'Visita mañana',context:'Contexto confirmado'});
 const reflected=buildVisitPayload({...fields,date:'2026-11-22',time:'14:00'},'reflect',null,now);
 assert.equal(reflected.scheduled_at,'2026-11-22T14:00:00-05:00');
 assert.equal(reflected.feedback.happened,'Expuse la propuesta');
 const edited=buildVisitPayload(fields,'edit',{status:'completed',context:'Anterior',completed_at:'2026-11-20T15:00:00Z'},now);
 assert.equal(edited.action,'edit');assert.equal(edited.completed_at,undefined);assert.equal(edited.scheduled_at,undefined);
});
test('feedback enforces meaningful narrative, retention and complete payload budget',()=>{
 assert.throws(()=>buildVisitPayload({...fields,date:'2026-11-22',happened:' '},'reflect',null,now),/pasó/i);
 assert.throws(()=>buildVisitPayload({...fields,date:'2026-10-01'},'reflect',null,now),/30 días/);
 assert.throws(()=>buildVisitPayload({...fields,context:'a'.repeat(6000),happened:'b'.repeat(4000),worked:'c'},'reflect',null,now),/10.?000/);
});
test('tour prompts never duplicate a linked or dismissed context and validate server controls',()=>{
 assert.equal(shouldOfferTour('Tengo un tour mañana',false,false),true);
 assert.equal(shouldOfferTour('Tengo un tour mañana',true,false),false);
 assert.equal(shouldOfferTour('Tengo un tour mañana',false,true),false);
 assert.equal(shouldOfferTour('El tutorial me ayuda',false,false),false);
 assert.equal(promptIsValid({kind:'tour_registration',actions:['start','schedule','reflect']}),true);
 assert.equal(promptIsValid({kind:'tour_registration',actions:['delete']}),false);
});
test('visit events keep independent identities and never look like sales/Goal Sheet entries',()=>{
 const visits=[{id:'a',event_date:'2026-11-22',status:'in_progress',title:'Visita uno',started_at:'2026-11-22T17:00:00Z'}, {id:'b',event_date:'2026-11-22',status:'scheduled',title:'Visita dos',scheduled_at:'2026-11-22T20:00:00Z'}];
 const events=visitEvents(visits);assert.equal(events.length,2);assert.notEqual(events[0].id,events[1].id);
 assert.equal(events[0].kind,'visit-in_progress');assert.equal(events[0].amount,null);assert.equal(events[0].entry,undefined);
});
test('smart diary guarda el día, el apellido y el resultado sin hora ni referencia', () => {
  const captured = new Date('2026-12-15T18:00:00Z');
  const sold = buildSmartDiaryPayload({ date: '2026-12-15', lastName: ' López ', sold: 'yes' }, null, captured);
  assert.deepEqual(sold, { intent: 'reflect', title: 'López', context: '', diary: { event_date: '2026-12-15', client_last_name: 'López', sold: true, seller_why: '' } });
  assert.equal(sold.scheduled_at, undefined);
  const lost = buildSmartDiaryPayload({ date: '2026-12-14', lastName: 'Pérez', sold: 'no', reason: 'enganche', reply: 'pensar', why: ' El enganche se les hizo alto. ' }, null, captured);
  assert.equal(lost.diary.sold, false);
  assert.equal(lost.diary.no_sale_reason, 'enganche');
  assert.equal(lost.diary.client_reply, 'pensar');
  assert.equal(lost.diary.seller_why, 'El enganche se les hizo alto.');
  assert.match(smartDiaryPrompt(lost.diary), /familia Pérez/);
  assert.match(smartDiaryPrompt(lost.diary), /enganche/);
  assert.match(smartDiaryPrompt(lost.diary), /El enganche se les hizo alto/);
  assert.match(smartDiaryPrompt(sold.diary), /sí cerró la venta/);
  assert.throws(() => buildSmartDiaryPayload({ date: '2026-12-16', lastName: 'López', sold: 'yes' }, null, captured), /futuro/);
  assert.throws(() => buildSmartDiaryPayload({ date: '2026-12-15', lastName: 'López', sold: 'no' }, null, captured), /motivo/);
  assert.equal(buildSmartDiaryPayload({ date: '2026-12-15', lastName: 'López', sold: 'yes' }, { id: 'v' }, captured).action, 'reflect');
});

test('smart diary ya no pide el apellido del cliente', () => {
  const captured = new Date('2026-12-15T18:00:00Z');
  const sold = buildSmartDiaryPayload({ date: '2026-12-15', sold: 'yes' }, null, captured);
  assert.deepEqual(sold, { intent: 'reflect', title: 'Smart Diary', context: '', diary: { event_date: '2026-12-15', sold: true, seller_why: '' } });
  const lost = buildSmartDiaryPayload({ date: '2026-12-14', sold: 'no', reason: 'enganche', reply: 'pensar', why: 'El enganche se les hizo alto.' }, null, captured);
  assert.match(smartDiaryPrompt(lost.diary), /^Para tu próxima visita \(14 de diciembre de 2026\): /);
});

test('lesson links use current catalog and preserve plan/progress restrictions',()=>{
 const analysis={status:'ready',recommended_steps:[{step_id:'step_1',title:'inventado',reason:'Saludo'},{step_id:'step_4',title:'Discovery',reason:'Preguntas'},{step_id:'bogus',title:'Inventado',reason:'nada'}]};
 const result=recommendationLinks(analysis,[{id:'step_1',title:'Meet & Greet',allowed:true,status:'completed'},{id:'step_4',title:'Discovery',allowed:false,lock:'plan',level:'premium'}]);
 assert.equal(result[0].title,'Meet & Greet');assert.equal(result[0].href,'#lesson/step_1');
 assert.equal(result[1].href,'#roadmap');assert.match(result[1].notice,/Premium/i);
 assert.equal(result[2].href,'#roadmap');assert.equal(result[2].title,'Recomendación no disponible');
 assert.deepEqual(recommendationLinks({...analysis,status:'stale'},[]),[]);
});

test('finalizing a visit in its starting minute uses the actual confirmed instant',()=>{
 const confirmedNow=new Date('2026-11-23T02:30:45.250Z');
 const visit={id:'visit',status:'in_progress',context:'Contexto',started_at:'2026-11-23T02:30:15.100Z'};
 const result=buildVisitPayload({...fields,date:'2026-11-22',time:'21:30'},'reflect',visit,confirmedNow);
 assert.equal(Date.parse(result.completed_at),confirmedNow.getTime());
 assert(Date.parse(result.completed_at)>=Date.parse(visit.started_at));
});

test('an explicitly edited completion time is not silently replaced by now',()=>{
 assert.throws(()=>buildVisitPayload({...fields,date:'2026-11-22',time:'21:30',timeEdited:true},'reflect',{status:'in_progress',context:'',started_at:'2026-11-23T02:30:15Z'},new Date('2026-11-23T02:30:45Z')),/posterior al inicio/);
});

test('finalization at the exact starting minute preserves actual elapsed seconds',()=>{
 const visit={status:'in_progress',context:'',started_at:'2026-11-23T02:30:00Z'};
 const completed=buildVisitPayload({...fields,date:'2026-11-22',time:'21:30'},'reflect',visit,new Date('2026-11-23T02:30:45Z'));
 assert.equal(completed.completed_at,'2026-11-23T02:30:45.000Z');
 assert.throws(()=>buildVisitPayload({...fields,date:'2026-11-22',time:'21:30',timeEdited:true},'reflect',visit,new Date('2026-11-23T02:30:45Z')),/posterior al inicio/);
});

test('cuestionario único de smart diary manda las preguntas opcionales de A y B sólo si tienen texto', () => {
  const captured = new Date('2026-12-24T18:00:00Z');
  const empty = buildSmartDiaryPayload({ date: '2026-12-24', sold: 'yes', title: '  ', happened: '', worked: ' ', improve_next: '', learned: '', extra: '' }, null, captured);
  assert.deepEqual(empty, { intent: 'reflect', title: 'Smart Diary', context: '', diary: { event_date: '2026-12-24', sold: true, seller_why: '' } });
  const full = buildSmartDiaryPayload({ date: '2026-12-24', sold: 'no', reason: 'uso', reply: 'directo', why: 'No mostré el uso.', title: ' Tour de la mañana ', happened: ' Llegaron tarde. ', worked: 'El saludo', improve_next: 'Preguntar antes', learned: 'Escuchar más', extra: 'Traer folleto', lastName: '' }, null, captured);
  assert.equal(full.title, 'Tour de la mañana');
  assert.deepEqual(full.diary, { event_date: '2026-12-24', sold: false, seller_why: 'No mostré el uso.', no_sale_reason: 'uso', client_reply: 'directo', title: 'Tour de la mañana', happened: 'Llegaron tarde.', worked: 'El saludo', improve_next: 'Preguntar antes', learned: 'Escuchar más', extra: 'Traer folleto' });
  assert.equal(full.diary.client_last_name, undefined);
  assert.deepEqual(DIARY_OPTIONAL_QUESTIONS.map(([, label]) => label), ['Título', '¿Qué pasó?', '¿Qué funcionó?', '¿Qué mejorarías o harías después?', '¿Qué aprendiste hoy?', '¿Algo más que quieras aportar?']);
  assert.throws(() => buildSmartDiaryPayload({ date: '2026-12-24', sold: 'yes', title: 'x'.repeat(121) }, null, captured), /máximo 120/);
  assert.throws(() => buildSmartDiaryPayload({ date: '2026-12-24', sold: 'yes', happened: 'x'.repeat(4000), worked: 'y'.repeat(2000), improve_next: 'z'.repeat(2000), learned: 'w'.repeat(2000) }, null, captured), /demasiado largo/);
});

test('cuestionario único: la recomendación aprovecha lo que aprendiste hoy y el detalle lista lo registrado', () => {
  const sold = { event_date: '2026-12-24', sold: true, learned: 'Confirmar el valor antes de cerrar' };
  assert.match(smartDiaryPrompt(sold), /Lo que aprendiste hoy: Confirmar el valor antes de cerrar\. Llévalo contigo\.$/);
  const lost = { event_date: '2026-12-24', sold: false, no_sale_reason: 'enganche', client_reply: 'pensar', seller_why: 'Alto.', learned: 'Preguntar el presupuesto.' };
  assert.match(smartDiaryPrompt(lost), /Tu lectura: Alto\..*Lo que aprendiste hoy: Preguntar el presupuesto\./);
  assert.doesNotMatch(smartDiaryPrompt({ event_date: '2026-12-24', sold: true }), /aprendiste/);
  assert.deepEqual(diaryAnswerList({ diary_answers: { happened: 'Llegaron tarde.', worked: '', improve_next: '', learned: 'Escuchar más', extra: '' } }), [['¿Qué pasó?', 'Llegaron tarde.'], ['¿Qué aprendiste hoy?', 'Escuchar más']]);
  assert.deepEqual(diaryAnswerList({ diary_answers: null }), []);
  assert.deepEqual(diaryAnswerList({}), []);
});
