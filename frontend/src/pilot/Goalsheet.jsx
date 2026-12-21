import React, { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, CheckCircle2, Plus, Trash2 } from "lucide-react";
import { ActionStatus, Back, Button, Card, Field, Header, useAction } from "./ui";
import { LicenseBanner } from "./License";
import { goalPayload, localDate, money } from "./model.mjs";
import {
  CHANNELS,
  blankTour,
  buildCatchUpEntries,
  catchUpDates,
  catchUpDayLabel,
  channelLabel,
  entryHasSale,
  formFrom,
  newRequestId,
  tourHeading,
} from "./goalsheet-model.mjs";
import { clearGuestDraft, draftHasContent, formIsPristine, readGuestDraft, saveGuestDraft } from "./guest-goalsheet-model.mjs";

const OUTCOMES = [
  ["qualified", "Q · Calificado"],
  ["close_today", "CT · Cierra hoy"],
  ["not_qualified", "NQ · No calificado"],
  ["no_tour", "Sin tour"],
];

export function GoalSheet({ api, data, refresh, initialDate, recordId, followupDate, lockOf, onLicense, guest = false, guestBanner = null, guestStorage }) {
  const locked = Boolean(lockOf?.("goalsheet"));
  const routeDate = /^\d{4}-\d{2}-\d{2}$/.test(initialDate || "") ? initialDate : localDate();
  const store = guestStorage || (typeof localStorage !== "undefined" ? localStorage : null);
  const [form, setForm] = useState(() => {
    // Invitado: recupera lo que escribió y no alcanzó a guardar (sobrevive a recargar o a ir a crear cuenta).
    if (guest && (!recordId || recordId === "nuevo")) {
      const draft = readGuestDraft(store);
      if (draft?.form && (!recordId || draft.form.date === routeDate) && draftHasContent(draft)) return { ...blankTour(routeDate), ...draft.form, id: draft.form.id || null };
    }
    return blankTour(routeDate);
  });
  const draftReady = useRef(false);
  const [followDate, setFollowDate] = useState(() => (guest && (!recordId || recordId === "nuevo") ? readGuestDraft(store)?.followDate || "" : ""));
  const [followNote, setFollowNote] = useState(() => (guest && (!recordId || recordId === "nuevo") ? readGuestDraft(store)?.followNote || "" : ""));
  const [blocker, setBlocker] = useState(null);
  const followupInput = useRef(null);
  const saving = useRef(false);
  const action = useAction();
  const set = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const dayTours = (data.entries || [])
    .filter((entry) => entry.date === form.date)
    .sort((a, b) => (a.seq || 0) - (b.seq || 0));

  useEffect(() => {
    if (recordId && recordId !== "nuevo") {
      const found = (data.entries || []).find((entry) => entry.id === recordId);
      if (!found) return;
      setForm((current) => (current.id === found.id ? current : formFrom(found)));
      return;
    }
    setForm((current) => {
      if (guest && !initialDate && (current.id ? (data.entries || []).some((e) => e.id === current.id) : current.date !== routeDate)) return current; // borrador del invitado
      return current.id || current.date !== routeDate ? blankTour(routeDate) : current;
    });
  }, [recordId, routeDate, data.entries]);

  // Invitado: guarda el borrador en este navegador mientras escribe.
  useEffect(() => {
    if (!guest) return;
    if (!draftReady.current) {
      draftReady.current = true;
      return;
    }
    if (formIsPristine(form, data.entries || [], blankTour(form.date)) && !followNote.trim()) clearGuestDraft(store);
    else saveGuestDraft(store, { form, followDate, followNote });
  }, [guest, form, followDate, followNote]);

  useEffect(() => {
    if (/^\d{4}-\d{2}-\d{2}$/.test(followupDate || "")) {
      setFollowDate(followupDate);
      followupInput.current?.focus();
    }
  }, [followupDate]);

  async function persist(andAnother) {
    if (saving.current) return;
    saving.current = true;
    setBlocker(null);
    try {
      const payload = goalPayload(form);
      if (followNote.trim()) {
        if (!followDate) throw Error("Selecciona una fecha para el seguimiento.");
        payload.follow_ups = [...payload.follow_ups, { follow_up_date: followDate, note: followNote.trim() }];
      }
      const saved = form.id
        ? (await api(`/api/goalsheet/${form.id}`, { method: "PATCH", body: JSON.stringify(payload) })).entry
        : (await api("/api/goalsheet", { method: "POST", body: JSON.stringify(payload) })).entry;
      setFollowDate("");
      setFollowNote("");
      if (guest) clearGuestDraft(store);
      refresh();
      if (andAnother) {
        setForm(blankTour(saved.date));
        location.hash = `goalsheet/${saved.date}/nuevo`;
      } else {
        setForm(formFrom(saved));
        location.hash = `goalsheet/${saved.date}/${saved.id}`;
      }
    } catch (error) {
      if (error.code === "day_marked_no_tour") setBlocker(error);
      throw error;
    } finally {
      saving.current = false;
    }
  }

  function submit(andAnother) {
    return action.run(() => persist(andAnother), andAnother ? "Tour guardado. Puedes capturar otro." : guest ? "Tour guardado en este navegador." : "Tour guardado.");
  }

  async function removeTour() {
    if (!form.id || !window.confirm("¿Eliminar este tour? Dejará de contar en tus métricas.")) return;
    await action.run(async () => {
      await api(`/api/goalsheet/${form.id}`, { method: "DELETE" });
      if (guest) clearGuestDraft(store);
      setForm(blankTour(form.date));
      location.hash = `goalsheet/${form.date}/nuevo`;
      refresh();
    }, "Tour eliminado.");
  }

  async function replaceNoTour() {
    if (!blocker?.entry_id) return;
    await action.run(async () => {
      await api(`/api/goalsheet/${blocker.entry_id}`, { method: "DELETE" });
      setBlocker(null);
      await persist(false);
    }, "Se quitó Sin tour y se guardó este tour.");
  }

  return (
    <div className={"gs-page" + (guest ? " gs-page--guest" : "")}>
      {guest ? guestBanner : <Back to="vault">Bóveda</Back>}
      <Header
        eyebrow="SMART GOAL SHEET"
        title="Cada tour cuenta."
        subtitle="Registra uno por uno. Si vendió, anota el volumen. Puedes agregar varios el mismo día."
        action={<a className="button secondary" href="#goalsheet/ponerse-al-dia">Ponerte al día</a>}
      />
      {locked && <LicenseBanner onActivate={onLicense} />}
      <div className="form-layout">
        <Card>
          <form onSubmit={(event) => { event.preventDefault(); if (locked) { onLicense?.(); return; } submit(false); }}>
            <fieldset className="pilot-license-fieldset" disabled={locked}>
            <Field label="Fecha" type="date" required max={localDate()} value={form.date} onChange={(event) => {
              const value = event.target.value;
              if (form.id) set("date", value);
              else location.hash = `goalsheet/${value}/nuevo`;
            }} />
            <div className="gs-day-head">
              <h2>Tours de este día</h2>
              <small>{dayTours.length} {dayTours.length === 1 ? "registrado" : "registrados"}</small>
            </div>
            <ul className="gs-tour-list">
              {dayTours.map((tour, index) => (
                <li key={tour.id}>
                  <a className={tour.id === form.id ? "is-current" : ""} href={`#goalsheet/${tour.date}/${tour.id}`} aria-current={tour.id === form.id ? "true" : undefined}>
                    <span>{index + 1}</span>
                    <span>
                      <strong>{tourHeading(tour, index)}</strong>
                      <small>{entryHasSale(tour) ? `Venta · ${money(tour.sales_volume)}` : "Sin venta"} · {channelLabel(tour.channel)}</small>
                    </span>
                  </a>
                </li>
              ))}
              {!form.id && <li className="gs-tour-draft">Nuevo tour · todavía sin guardar</li>}
            </ul>
            <a className="button secondary gs-add" href={`#goalsheet/${form.date}/nuevo`}><Plus size={16} /> Nuevo tour</a>
            {Number(form.number_of_sales) > 1 && (
              <div className="notice">Este registro antiguo indica {form.number_of_sales} ventas. Se conserva así hasta que lo guardes. En las métricas ya cuenta como una sola venta, con su volumen completo.</div>
            )}
            <Field label="Tipo de tour">
              <div className="segmented wrap">
                {OUTCOMES.map(([value, label]) => (
                  <button type="button" key={value} className={form.tour_outcome === value ? "selected" : ""} onClick={() => set("tour_outcome", value)}>{label}</button>
                ))}
              </div>
            </Field>
            <Field label="Canal · opcional">
              <div className="segmented" role="group" aria-label="Canal de origen">
                {CHANNELS.map(([value, label]) => (
                  <button type="button" key={value} aria-pressed={form.channel === value} className={form.channel === value ? "selected" : ""} onClick={() => set("channel", form.channel === value ? null : value)}>{label}</button>
                ))}
              </div>
              <p className="fine-print">{form.channel ? channelLabel(form.channel) : "Sin canal. Este tour no se atribuye a Agencia ni a Socios."}</p>
            </Field>
            <Field label="¿Hubo venta?">
              <div className="segmented">
                <button type="button" className={form.sales_outcome === "sold" ? "selected" : ""} onClick={() => set("sales_outcome", "sold")}>Sí</button>
                <button type="button" className={form.sales_outcome === "no_sale" ? "selected" : ""} onClick={() => { set("sales_outcome", "no_sale"); set("sales_volume", 0); }}>No</button>
              </div>
            </Field>
            {form.sales_outcome === "sold" ? (
              <Field label="Volumen · USD" type="number" min="0" step="0.01" inputMode="decimal" required value={form.sales_volume} onChange={(event) => set("sales_volume", event.target.value)} />
            ) : (
              <Field label="Motivo de no venta">
                <textarea value={form.no_sale_reason || ""} onChange={(event) => set("no_sale_reason", event.target.value)} placeholder="¿Cuál fue la principal objeción?" />
              </Field>
            )}
            <Field label="Manager / T.O. · opcional" value={form.manager_to_name || ""} onChange={(event) => set("manager_to_name", event.target.value)} />
            <Field label="Notas">
              <textarea value={form.notes || ""} onChange={(event) => set("notes", event.target.value)} placeholder="Qué pasó en este tour" />
            </Field>
            <h3>Próximo seguimiento</h3>
            <Field label="Acción">
              <input ref={followupInput} value={followNote} onChange={(event) => setFollowNote(event.target.value)} placeholder="Confirmar el siguiente paso" />
            </Field>
            <Field label="Fecha de seguimiento" type="date" value={followDate} onChange={(event) => setFollowDate(event.target.value)} />
            {form.follow_ups.map((item, index) => (
              <div className="list-row" key={`${item.follow_up_date}-${index}`}>
                <div>{item.note}<small>{item.follow_up_date}</small></div>
                <button type="button" className="text-button" onClick={() => set("follow_ups", form.follow_ups.filter((_, itemIndex) => itemIndex !== index))}>Quitar</button>
              </div>
            ))}
            {blocker && <button type="button" className="button secondary" onClick={replaceNoTour}>Quitar «Sin tour» y guardar este</button>}
            <ActionStatus action={action} />
            <div className="gs-actions">
              <Button disabled={action.busy}>{action.busy ? "Guardando…" : "Guardar"}<CheckCircle2 size={18} /></Button>
              <button type="button" className="button secondary" disabled={action.busy} onClick={() => submit(true)}>Guardar y agregar otro</button>
              {form.id && <button type="button" className="button secondary gs-delete" disabled={action.busy} onClick={removeTour}><Trash2 size={16} /> Eliminar este tour</button>}
            </div>
            </fieldset>
          </form>
        </Card>
        <Card className="aside-card">
          <h2>Un tour, una venta.</h2>
          <p>Q, CT y un NQ que sí vendió cuentan como tour calificado. El cierre es ventas entre esos tours.</p>
          <p className="fine-print">Agencia o Socios es opcional. Sin canal no se reparte entre los dos.</p>
          {guest ? <p className="fine-print">Tus tours quedan guardados en este navegador hasta que crees tu cuenta.</p> : <a className="inline-link" href="#home">Ver mi desempeño <ArrowRight size={16} /></a>}
        </Card>
      </div>
    </div>
  );
}

function Counter({ label, value, onChange, max }) {
  return (
    <div className="gs-counter">
      <span>{label}</span>
      <button type="button" aria-label={`Menos ${label}`} disabled={value <= 0} onClick={() => onChange(value - 1)}>−</button>
      <strong>{value}</strong>
      <button type="button" aria-label={`Más ${label}`} disabled={max != null && value >= max} onClick={() => onChange(value + 1)}>+</button>
    </div>
  );
}

function emptyCatchRow() {
  return { q: 0, ct: 0, nq: 0, sold: 0, volume: "" };
}

export function CatchUp({ api, data, refresh, lockOf, onLicense, guest = false, guestBanner = null }) {
  const locked = Boolean(lockOf?.("goalsheet"));
  const dates = useMemo(() => catchUpDates(localDate()), []);
  const [rows, setRows] = useState(() => Object.fromEntries(dates.map((date) => [date, { agency: emptyCatchRow(), partners: emptyCatchRow(), noTour: false }])));
  const requestId = useRef(newRequestId());
  const action = useAction();
  const existingByDate = useMemo(() => {
    const counts = {};
    for (const entry of data.entries || []) counts[entry.date] = (counts[entry.date] || 0) + 1;
    return counts;
  }, [data.entries]);
  const pending = useMemo(() => {
    try {
      return buildCatchUpEntries(dates.map((date) => ({ date, ...rows[date] })), existingByDate);
    } catch {
      return [];
    }
  }, [dates, rows, existingByDate]);

  function setCount(date, channel, key, value) {
    setRows((current) => {
      const row = { ...current[date][channel], [key]: key === "volume" ? value : Math.max(0, value) };
      const tours = row.q + row.ct + row.nq;
      if (row.sold > tours) row.sold = tours;
      return { ...current, [date]: { ...current[date], [channel]: row, noTour: false } };
    });
  }

  async function save(event) {
    event.preventDefault();
    await action.run(async () => {
      const entries = buildCatchUpEntries(dates.map((date) => ({ date, ...rows[date] })), existingByDate);
      if (!entries.length) throw Error("Agrega al menos un tour.");
      await api("/api/goalsheet/batch", { method: "POST", body: JSON.stringify({ request_id: requestId.current, entries }) });
      requestId.current = newRequestId();
      setRows(Object.fromEntries(dates.map((date) => [date, { agency: emptyCatchRow(), partners: emptyCatchRow(), noTour: false }])));
      refresh();
    }, "Tours agregados. Ya cuentan en tus métricas.");
  }

  return (
    <div className={"gs-page" + (guest ? " gs-page--guest" : "")}>
      {guest ? guestBanner : <Back to="agenda">Agenda</Back>}
      <Header eyebrow="GOAL SHEET" title="Ponerte al día" subtitle="Los últimos 14 días. Cuántos tours hubo y cuántos de ellos vendieron. Se agregan; no reemplazan lo ya registrado." />
      {locked && <LicenseBanner onActivate={onLicense} />}
      <form onSubmit={(event) => { if (locked) { event.preventDefault(); onLicense?.(); return; } save(event); }}>
        <fieldset className="pilot-license-fieldset" disabled={locked}>
        {dates.map((date) => {
          const day = rows[date];
          const existing = existingByDate[date] || 0;
          const busy = day.agency.q + day.agency.ct + day.agency.nq + day.partners.q + day.partners.ct + day.partners.nq > 0;
          return (
            <article className="gs-catch-day" key={date}>
              <header>
                <h2>{catchUpDayLabel(date)}</h2>
                <small>{existing ? `${existing} ya ${existing === 1 ? "registrado" : "registrados"}` : "Sin registros"}</small>
              </header>
              {CHANNELS.map(([channel, label]) => {
                const row = day[channel];
                const tours = row.q + row.ct + row.nq;
                return (
                  <div className="gs-catch-channel" key={channel}>
                    <strong>{label}</strong>
                    <div className="gs-counters">
                      <Counter label="Q" value={row.q} onChange={(value) => setCount(date, channel, "q", value)} />
                      <Counter label="CT" value={row.ct} onChange={(value) => setCount(date, channel, "ct", value)} />
                      <Counter label="NQ" value={row.nq} onChange={(value) => setCount(date, channel, "nq", value)} />
                      <Counter label="Vendieron" value={row.sold} max={tours} onChange={(value) => setCount(date, channel, "sold", value)} />
                    </div>
                    <label className="gs-volume">Volumen USD
                      <input type="number" min="0" step="0.01" inputMode="decimal" disabled={row.sold === 0} value={row.volume} onChange={(event) => setCount(date, channel, "volume", event.target.value)} aria-label={`Volumen de ${label} el ${date}`} />
                    </label>
                  </div>
                );
              })}
              <label className="gs-notour"><input type="checkbox" checked={day.noTour} disabled={existing > 0 || busy} onChange={(event) => setRows((current) => ({ ...current, [date]: { agency: emptyCatchRow(), partners: emptyCatchRow(), noTour: event.target.checked } }))} /> Sin tour</label>
            </article>
          );
        })}
        <p className="fine-print">El volumen es el total de los que vendieron. Si vendieron varios, se reparte entre esos tours. No se guardan fechas futuras.</p>
        <ActionStatus action={action} />
        <div className="gs-actions">
          <Button disabled={action.busy || pending.length === 0}>{action.busy ? "Guardando…" : `Guardar ${pending.length || ""}`.trim()}<CheckCircle2 size={18} /></Button>
        </div>
        </fieldset>
      </form>
    </div>
  );
}
