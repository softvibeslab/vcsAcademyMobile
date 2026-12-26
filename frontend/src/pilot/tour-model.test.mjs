import test from 'node:test';
import assert from 'node:assert/strict';
import { cancunParts, buildSmartDiaryPayload, buildVisitPayload, smartDiaryPrompt, visitEvents, recommendationLinks, shouldOfferTour, promptIsValid, diaryDetailRows, DIARY_TOUR_TYPES_NO_SALE } from './tour-model.mjs';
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

const saleFields = { date: '2026-12-15', sold: 'yes', channel: 'agency', volume: '12500.50', downPayment: '30', manager: ' Ana Ruiz ', followUp: '2026-12-20', spp: 'yes', sppAmount: '150', spiff: 'no', notes: ' Cierre en sala. ' };
const noSaleFields = { date: '2026-12-14', sold: 'no', tourType: 'CT', reason: 'enganche', why: ' El enganche se les hizo alto. ', notes: '' };

test('smart diary bifurcado: sin elegir Venta o No venta no se arma el registro', () => {
  const captured = new Date('2026-12-15T18:00:00Z');
  assert.throws(() => buildSmartDiaryPayload({ date: '2026-12-15', sold: '' }, null, captured), /venta o no venta/);
});

test('smart diary bifurcado · VENTA: guarda los campos de venta que pidió Roger', () => {
  const captured = new Date('2026-12-15T18:00:00Z');
  const sold = buildSmartDiaryPayload(saleFields, null, captured);
  assert.deepEqual(sold, { intent: 'reflect', title: 'Venta', context: '', diary: {
    event_date: '2026-12-15', sold: true, seller_why: '', tour_type: 'Q', channel: 'agency', volume_usd: 12500.5,
    down_payment_pct: 30, manager: 'Ana Ruiz', follow_up_date: '2026-12-20', spp_enabled: true, spp_amount: 150, spiff_enabled: false, notes: 'Cierre en sala.',
  } });
  assert.equal(sold.scheduled_at, undefined);
  assert.equal(sold.diary.client_last_name, undefined);
  // Si es venta es Q en automático, aunque llegue otro tipo de tour.
  const minimal = buildSmartDiaryPayload({ ...saleFields, tourType: 'sin_tour', spp: '', spiff: '', notes: '' }, null, captured);
  assert.equal(minimal.diary.tour_type, 'Q');
  assert.equal(buildSmartDiaryPayload({ ...saleFields, tourType: 'NQ' }, null, captured).diary.tour_type, 'Q');
  assert.equal(minimal.diary.spp_enabled, undefined);
  assert.equal(minimal.diary.notes, undefined);
  assert.equal(buildSmartDiaryPayload(saleFields, { id: 'v' }, captured).action, 'reflect');
  assert.match(smartDiaryPrompt({ ...sold.diary, diary_answers: sold.diary }), /sí cerró la venta.*follow up es el 20 de diciembre de 2026/);
});

test('smart diary bifurcado · VENTA: exige obligatorios y valida números', () => {
  const captured = new Date('2026-12-15T18:00:00Z');
  assert.throws(() => buildSmartDiaryPayload({ ...saleFields, channel: '' }, null, captured), /canal/);
  assert.throws(() => buildSmartDiaryPayload({ ...saleFields, volume: '' }, null, captured), /volumen/);
  assert.throws(() => buildSmartDiaryPayload({ ...saleFields, volume: '-5' }, null, captured), /número válido/);
  assert.throws(() => buildSmartDiaryPayload({ ...saleFields, downPayment: '120' }, null, captured), /mayor que 100/);
  assert.throws(() => buildSmartDiaryPayload({ ...saleFields, downPayment: '' }, null, captured), /enganche/);
  assert.throws(() => buildSmartDiaryPayload({ ...saleFields, manager: '  ' }, null, captured), /manager/);
  assert.throws(() => buildSmartDiaryPayload({ ...saleFields, followUp: '' }, null, captured), /follow up/);
  assert.throws(() => buildSmartDiaryPayload({ ...saleFields, sppAmount: '' }, null, captured), /cuánto fue de SPP/);
  assert.throws(() => buildSmartDiaryPayload({ ...saleFields, date: '2026-12-16' }, null, captured), /futura/);
  assert.throws(() => buildSmartDiaryPayload({ ...saleFields, date: '2026-11-01' }, null, captured), /30 días/);
  // El follow up sí puede ser futuro.
  assert.equal(buildSmartDiaryPayload({ ...saleFields, followUp: '2027-01-10' }, null, captured).diary.follow_up_date, '2027-01-10');
});

test('smart diary bifurcado · NO VENTA: guarda fecha, tipo de tour, motivo, por qué y nota', () => {
  const captured = new Date('2026-12-15T18:00:00Z');
  const lost = buildSmartDiaryPayload({ ...noSaleFields, notes: ' Llamar la próxima semana. ' }, null, captured);
  assert.deepEqual(lost, { intent: 'reflect', title: 'No venta', context: '', diary: {
    event_date: '2026-12-14', sold: false, seller_why: 'El enganche se les hizo alto.', tour_type: 'CT', no_sale_reason: 'enganche', notes: 'Llamar la próxima semana.',
  } });
  assert.equal(lost.diary.client_reply, undefined);
  assert.deepEqual(DIARY_TOUR_TYPES_NO_SALE.map(([, label]) => label), ['Q', 'CT', 'NQ']);
  assert.throws(() => buildSmartDiaryPayload({ ...noSaleFields, tourType: 'sin_tour' }, null, captured), /Q, CT o NQ/);
  assert.throws(() => buildSmartDiaryPayload({ ...noSaleFields, reason: '' }, null, captured), /motivo/);
  assert.throws(() => buildSmartDiaryPayload({ ...noSaleFields, why: ' ' }, null, captured), /por qué crees/);
  const prompt = smartDiaryPrompt({ ...lost.diary });
  assert.match(prompt, /^Para tu próxima visita \(14 de diciembre de 2026\): /);
  assert.match(prompt, /enganche/);
  assert.match(prompt, /Tu lectura: El enganche se les hizo alto\./);
  assert.doesNotMatch(prompt, /familia/);
});

test('smart diary bifurcado: «Lo que registraste» lista exactamente lo guardado por camino', () => {
  const sale = { event_date: '2026-12-15', sold: true, diary_answers: { form: 'bifurcado', tour_type: 'Q', channel: 'partners', volume_usd: 8000, down_payment_pct: 25, manager: 'Luis', follow_up_date: '2026-12-22', spp_enabled: true, spp_amount: 100, spiff_enabled: false, spiff_amount: null, notes: 'Ok' } };
  assert.deepEqual(diaryDetailRows(sale), [
    ['Resultado', 'Venta'], ['Fecha de venta', '15 de diciembre de 2026'], ['Tipo de tour', 'Q'], ['Canal', 'Socios'], ['Volumen USD', 'USD 8,000'],
    ['% Enganche', '25 %'], ['Manager', 'Luis'], ['Día de follow up', '22 de diciembre de 2026'], ['SPP', 'Sí · USD 100'], ['Spiff', 'No'], ['Notas', 'Ok'],
  ]);
  const lost = { event_date: '2026-12-14', sold: false, no_sale_reason: 'uso', seller_why: 'No mostré el uso.', diary_answers: { form: 'bifurcado', tour_type: 'Q' } };
  assert.deepEqual(diaryDetailRows(lost), [
    ['Resultado', 'No venta'], ['Fecha de tour', '14 de diciembre de 2026'], ['Tipo de tour', 'Q'], ['Motivo de no venta', 'Uso'], ['¿Por qué crees que no vendiste?', 'No mostré el uso.'],
  ]);
  // Registro anterior: se muestra lo que guardó, sin repetir.
  const old = { event_date: '2026-12-10', sold: false, no_sale_reason: 'desconfianza', client_reply: 'pensar', seller_why: 'Dudaron.', diary_answers: { learned: 'Escuchar más' } };
  const rows = diaryDetailRows(old);
  assert.deepEqual(rows.map(([label]) => label), ['Resultado', 'Día de la visita', 'Motivo de no venta', 'Respuesta del cliente', '¿Por qué crees que no vendiste?', '¿Qué aprendiste hoy?']);
  assert.equal(new Set(rows.map(([label]) => label)).size, rows.length);
  assert.deepEqual(diaryDetailRows({ sold: null }), []);
});

test('smart diary · VENTA: Nombre del rep junto a Manager (opcional, hasta 5, sin vacíos)', () => {
  const captured = new Date('2026-12-15T18:00:00Z');
  assert.equal(buildSmartDiaryPayload({ ...saleFields, repNames: [''] }, null, captured).diary.rep_names, undefined);
  assert.equal(buildSmartDiaryPayload(saleFields, null, captured).diary.rep_names, undefined);
  assert.deepEqual(buildSmartDiaryPayload({ ...saleFields, repNames: [' Ana López ', '', 'Luis Mora'] }, null, captured).diary.rep_names, ['Ana López', 'Luis Mora']);
  assert.throws(() => buildSmartDiaryPayload({ ...saleFields, repNames: ['a', 'b', 'c', 'd', 'e', 'f'] }, null, captured), /hasta 5/);
  assert.throws(() => buildSmartDiaryPayload({ ...saleFields, repNames: ['x'.repeat(121)] }, null, captured), /máximo 120/);
  // No venta no manda nombres de rep.
  assert.equal(buildSmartDiaryPayload({ ...noSaleFields, repNames: ['Ana'] }, null, captured).diary.rep_names, undefined);
  const one = { event_date: '2026-12-15', sold: true, diary_answers: { form: 'bifurcado', tour_type: 'Q', manager: 'Luis', rep_names: ['Ana López'] } };
  assert.deepEqual(diaryDetailRows(one).find(([label]) => label === 'Nombre del rep'), ['Nombre del rep', 'Ana López']);
  const two = { ...one, diary_answers: { ...one.diary_answers, rep_names: ['Ana López', 'Luis Mora'] } };
  const labels = diaryDetailRows(two).map(([label]) => label);
  assert.equal(labels.indexOf('Reps'), labels.indexOf('Manager') + 1);
  assert.deepEqual(diaryDetailRows(two).find(([label]) => label === 'Reps'), ['Reps', 'Ana López, Luis Mora']);
});
