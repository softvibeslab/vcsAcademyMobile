import React, { useEffect, useMemo, useRef, useState } from "react";
import { CalendarDays, ChartNoAxesColumnIncreasing, Clock3, GraduationCap, Plus, Search, Menu, ChevronLeft, X } from "lucide-react";
import { MonthlyCalendar } from "../components/calendar/MonthlyCalendar";
import { formatCalendarDate } from "../components/calendar/calendar-model.mjs";
import { agendaEvents, compactTourChip, followupOriginDate, summaryFor } from "./smart-agenda-model.mjs";
import { TourVisitDetail, useTourVisit, useTourVisits } from "./TourVisits";
import { cancunParts, shiftDate, TOUR_STATUS, visitEvents, visitLabel } from "./tour-model.mjs";
import "./smart-agenda.css";

const NARROW_CALENDAR = "(max-width: 599px)";
const amount = (value, compact = false) => new Intl.NumberFormat("en-US", { notation: compact ? "compact" : "standard", maximumFractionDigits: compact ? 1 : 2 }).format(value).replace("K", "k");

function useNarrowCalendar() {
  const [narrow, setNarrow] = useState(() => window.matchMedia(NARROW_CALENDAR).matches);
  useEffect(() => {
    const media = window.matchMedia(NARROW_CALENDAR);
    const apply = () => setNarrow(media.matches);
    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, []);
  return narrow;
}

const dayTitle = (date) => `${formatCalendarDate(date, "es-MX", { weekday: "long" })}, ${Number(date.slice(-2))} ${formatCalendarDate(date, "es-MX", { month: "short" }).replace(/\.$/, "")}`;

function EntryCard({ event, onOpenVisit }) {
  if (!event) return <div className="sa-detail-card sa-empty-day"><p>Sin registros para este día.</p></div>;
  if (event.visitId) return <article className="sa-detail-card sa-visit-card"><button type="button" onClick={click => { click.currentTarget.focus({ preventScroll: true }); onOpenVisit(event.visitId); }} aria-label={`Ver visita ${visitLabel(event.visit)}`}><span><strong>{event.title}</strong><small>{TOUR_STATUS[event.visit.status]}{event.visit.analysis_status === "ready" ? " · Análisis disponible" : ""}</small></span><span>Ver detalle →</span></button></article>;
  const followup = event.kind === "followup";
  const followHref = followup && event.entryDate ? `#goalsheet/${event.entryDate}${event.reminder?.entry_id ? `/${event.reminder.entry_id}` : ""}` : null;
  const editHref = !followup && event.entry?.id ? `#goalsheet/${event.date}/${event.entry.id}` : null;
  return <article className="sa-detail-card">
    <header className="sa-detail-title"><span className={`sa-detail-dot ${followup ? "is-followup" : event.kind === "sale" ? "is-sale" : ""}`} /><strong>{followup ? (followHref ? <a href={followHref}>Seguimiento</a> : "Seguimiento") : event.title}</strong><span className="sa-detail-amount">{event.amount === null ? "—" : `USD ${amount(event.amount)}`}</span></header>
    {!followup && event.detail && <p className="sa-tour-meta">{event.detail}</p>}
    <footer className="sa-detail-note"><span>Nota: <em>{event.note || (followup ? event.title : "Sin notas")}</em></span>{editHref && <a className="sa-tour-edit" href={editHref}>Editar</a>}<time dateTime={event.date}>{Number(event.date.slice(-2))} {formatCalendarDate(event.date, "es-MX", { month: "short" }).replace(/\.$/, "")}</time></footer>
  </article>;
}

function AgendaVisitDialog({ children, onClose }) {
  const dialog = useRef(null), closeButton = useRef(null);
  useEffect(() => {
    const element = dialog.current;
    const trigger = document.activeElement;
    if (!element.open) element.showModal();
    closeButton.current?.focus({ preventScroll: true });
    return () => {
      element.close();
      // Deep links have no card trigger; return to the selected calendar day.
      if (location.hash.split("/")[0] !== "#agenda") return;
      const target = trigger instanceof HTMLElement && trigger !== document.body && trigger.isConnected
        ? trigger : document.querySelector(".sa-month-day.is-selected");
      if (target?.isConnected) target.focus({ preventScroll: true });
    };
  }, []);
  return <dialog ref={dialog} className="sa-visit-dialog" aria-label="Detalle de visita" onCancel={event => {
    if (event.target !== event.currentTarget) return;
    event.preventDefault(); event.stopPropagation(); onClose();
  }}>
    <header className="sa-visit-dialog-header"><h2>Detalle de visita</h2><button ref={closeButton} type="button" className="sa-visit-dialog-close" aria-label="Cerrar detalle de visita" onClick={onClose}><X size={22} aria-hidden="true" /></button></header>
    <div className="sa-visit-dialog-content" role="region" aria-label="Contenido de la visita" tabIndex={0}>{children}</div>
  </dialog>;
}

export function SmartAgenda({ api, data, revision, refresh, visitId, onAddFollowup }) {
  const today = cancunParts().date;
  const [selectedDate, setSelectedDate] = useState(today);
  const [filter, setFilter] = useState("all");
  const [listView, setListView] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [collapsed, setCollapsed] = useState(false);
  const [monthOpen, setMonthOpen] = useState(false);
  const [monthValue, setMonthValue] = useState(today.slice(0, 7));
  const [openVisitId, setOpenVisitId] = useState(visitId || null);
  const selectedVisit = useTourVisit(api, visitId, revision);
  const monthStart = selectedDate.slice(0, 7) + "-01";
  const visitList = useTourVisits(api, shiftDate(monthStart, -7), shiftDate(monthStart, 42), revision, !data.goalsheetLocked);
  useEffect(() => { setOpenVisitId(visitId || null); }, [visitId]);
  useEffect(() => { if (selectedVisit.visit) setSelectedDate(selectedVisit.visit.event_date); }, [selectedVisit.visit?.id, selectedVisit.visit?.event_date]);
  const scrollArea = useRef(null), monthTrigger = useRef(null), monthInput = useRef(null), searchInput = useRef(null), monthDialog = useRef(null);
  const narrowCalendar = useNarrowCalendar();
  const events = useMemo(() => [...agendaEvents(data.entries, data.reminders), ...visitEvents(visitList.visits)], [data.entries, data.reminders, visitList.visits]);
  const filtered = events.filter((event) => (filter === "all" || (filter === "sales" && event.kind === "sale")) && `${event.title} ${event.note || ""}`.toLocaleLowerCase("es").includes(query.trim().toLocaleLowerCase("es")));
  const dayEvents = filtered.filter((event) => event.date === selectedDate);
  const monthEvents = filtered.filter((event) => event.date.slice(0, 7) === selectedDate.slice(0, 7)).sort((a, b) => a.date.localeCompare(b.date));
  const month = summaryFor(data.entries, selectedDate.slice(0, 7)), day = summaryFor(data.entries, selectedDate);

  useEffect(() => { if (searchOpen) searchInput.current?.focus(); }, [searchOpen]);
  useEffect(() => { if (monthOpen) { monthDialog.current?.showModal(); monthInput.current?.focus(); } }, [monthOpen]);

  function selectDate(date) { setSelectedDate(date); setOpenVisitId(null); if (visitId) location.hash = "agenda"; }
  function goToday() { selectDate(today); scrollArea.current?.scrollTo({ top: 0 }); }
  function openVisit(id) { setOpenVisitId(id); location.hash = `agenda/${id}`; }
  function closeVisit() { setOpenVisitId(null); location.hash = "agenda"; }
  function closeMonth() {
    monthDialog.current?.close();
    setMonthOpen(false);
    monthTrigger.current?.focus();
  }
  const renderChip = (event, selected) => <span className={`sa-event-chip sa-event-${event.kind}${selected ? " selected" : ""}`} title={event.title}>
    {event.visitId ? `◷ ${event.title}` : event.kind === "sale" ? `🟢 ${event.title}${event.amount !== null ? ` $${amount(event.amount, true)}` : ""}` : event.kind === "followup" ? `↗ ${event.title}` : event.kind === "no-sale" ? `🔴 ${event.title}` : `⚪ ${event.title}`}
  </span>;

  return <div className="smart-agenda-route">
    <section className="sa-device" aria-label="Calendario mensual">
      <header className="sa-calendar-header" data-purpose="calendar-top-header">
        <div className="sa-top-controls">
          <button className="sa-year-button" ref={monthTrigger} type="button" aria-label="Elegir mes y año" onClick={() => { setMonthValue(selectedDate.slice(0, 7)); setMonthOpen(true); }}><ChevronLeft size={22} aria-hidden="true" /><span>{selectedDate.slice(0, 4)}</span></button>
          <div className="sa-utilities">
            <button className="sa-view-button" type="button" aria-label="Cambiar vista" aria-pressed={listView} onClick={() => setListView(!listView)}><Menu size={17} aria-hidden="true" /></button>
            <button type="button" aria-label="Buscar eventos" aria-expanded={searchOpen} onClick={() => { setSearchOpen(!searchOpen); setQuery(""); }}><Search size={22} aria-hidden="true" /></button>
            <a href={`#goalsheet/${followupOriginDate(selectedDate, today)}/nuevo`} aria-label="Nuevo registro de venta o tour"><Plus size={27} aria-hidden="true" /></a>
          </div>
        </div>
        <div className="sa-month-heading"><h1>{formatCalendarDate(selectedDate, "es-MX", { month: "long" })}</h1><span className="sa-month-kpi"><i />{month.tours} {month.tours === 1 ? "tour" : "tours"} · USD {amount(month.volume, true)}</span></div>
        {visitList.error && <p className="sa-visit-load-error" role="alert">No pudimos cargar las visitas. <button type="button" onClick={visitList.retry}>Reintentar</button></p>}
        {searchOpen && <div className="sa-search"><input ref={searchInput} type="search" aria-label="Buscar en el mes" placeholder="Buscar eventos" value={query} onChange={(event) => setQuery(event.target.value)} /><button type="button" aria-label="Cerrar búsqueda" onClick={() => { setSearchOpen(false); setQuery(""); }}><X size={18} /></button></div>}
        <div className="sa-weekdays" aria-hidden="true">{["D", "L", "M", "M", "J", "V", "S"].map((letter, i) => <span key={i}>{letter}</span>)}</div>
      </header>
      <div className={"sa-month-scroll" + (listView ? " is-list-view" : "")} ref={scrollArea} data-purpose="calendar-month-grid">
        {listView ? <div className="sa-history-list" aria-label="Historial del mes">{monthEvents.length ? monthEvents.map((event) => <button key={event.id} type="button" onClick={() => { selectDate(event.date); setListView(false); }}><time>{dayTitle(event.date)}</time>{renderChip(event, event.date === selectedDate)}</button>) : <p>No hay registros en este mes.</p>}</div> : <MonthlyCalendar maxVisibleEvents={1} selectedDate={selectedDate} today={today} events={filtered} onSelectDate={selectDate} renderEvent={renderChip} dayChipLabel={narrowCalendar ? compactTourChip : undefined} />}
      </div>
      <section className="sa-day-sheet" data-purpose="selected-day-preview-sheet" aria-label="Detalle del día">
        <button type="button" className="sa-sheet-handle" aria-label={collapsed ? "Expandir detalle del día" : "Contraer detalle del día"} aria-expanded={!collapsed} onClick={() => setCollapsed(!collapsed)}><span /></button>
        <div className="sa-sheet-content">
          <header className="sa-selected-day">
            <span className="sa-selected-number">{Number(selectedDate.slice(-2))}</span>
            <div className="sa-selected-summary"><div><h2>{dayTitle(selectedDate)}</h2><span className="sa-pending" title="Estado no registrado">—</span></div><p>{day.tours} {day.tours === 1 ? "tour" : "tours"} · {day.sales} {day.sales === 1 ? "venta cerrada" : "ventas cerradas"} · USD {amount(day.volume)}</p><a className="sa-catchup-link" href="#goalsheet/ponerse-al-dia">Ponerte al día</a></div>
            <div className="sa-commission"><span>Comisión</span><strong>—</strong></div>
          </header>
          {!collapsed && <div className="sa-detail-scroll">{dayEvents.length ? dayEvents.map((event) => <EntryCard key={event.id} event={event} onOpenVisit={openVisit} />) : <EntryCard />}</div>}
        </div>
        <div className="sa-sheet-toolbar">
          <button type="button" className="sa-today" onClick={goToday}><i />Hoy</button>
          <div className="sa-filters" role="group" aria-label="Filtrar registros">{[["all", "Todos"], ["sales", "Ventas"], ["spiffs", "⭐ Spiffs"]].map(([value, label]) => <button key={value} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)}>{label}</button>)}</div>
          <button type="button" className="sa-followup-fab" aria-label="Agregar seguimiento" title="Agregar seguimiento" onClick={() => onAddFollowup(selectedDate)}><Plus size={23} aria-hidden="true" /></button>
        </div>
      </section>
      <nav className="sa-app-nav" aria-label="Navegación de agenda" data-purpose="app-bottom-navbar">
        <a href="#home"><CalendarDays size={22} aria-hidden="true" /><span>Hoy</span></a>
        <button type="button" className={!listView ? "is-active" : ""} aria-current={!listView ? "page" : undefined} onClick={() => setListView(false)}><span className="sa-nav-icon"><ChartNoAxesColumnIncreasing size={22} aria-hidden="true" /></span><span>GoalSheet</span></button>
        <button type="button" className={listView ? "is-active" : ""} aria-current={listView ? "page" : undefined} onClick={() => setListView(true)}><span className="sa-nav-icon"><Clock3 size={22} aria-hidden="true" /></span><span>Historial</span></button>
        <a href="#coach"><GraduationCap size={23} aria-hidden="true" /><span>Coaching</span></a>
      </nav>
      <div className="sa-home-indicator" aria-hidden="true" />
      {monthOpen && <dialog className="sa-month-dialog" ref={monthDialog} aria-labelledby="sa-month-dialog-title" onCancel={(event) => { event.preventDefault(); closeMonth(); }}>
        <form onSubmit={(event) => { event.preventDefault(); if (/^\d{4}-\d{2}$/.test(monthValue)) { selectDate(`${monthValue}-01`); scrollArea.current?.scrollTo({ top: 0 }); closeMonth(); } }}>
          <h2 id="sa-month-dialog-title">Elegir mes y año</h2><label>Mes<input ref={monthInput} type="month" required min="0001-01" max="9998-12" value={monthValue} onChange={(event) => setMonthValue(event.target.value)} /></label><div><button type="button" onClick={closeMonth}>Cancelar</button><button type="submit">Ver mes</button></div>
        </form>
      </dialog>}
      {openVisitId && <AgendaVisitDialog key={openVisitId} onClose={closeVisit}><TourVisitDetail api={api} visitId={openVisitId} revision={revision} onChanged={refresh} onDeleted={closeVisit} /></AgendaVisitDialog>}
    </section>
  </div>;
}
