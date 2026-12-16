import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Target, CalendarDays, Bot, Drama, Route, GraduationCap, MessageSquareText, NotebookPen, Calculator,
  BookOpen, ScrollText, Headphones, ClipboardCheck, LayoutGrid, Users, ShieldCheck, Library,
  Lock, ArrowUp, ArrowDown, GripVertical, LayoutDashboard, RotateCcw, Check, X,
} from "lucide-react";
import { LevelTag } from "./Access";
import { VISITOR_COPY, VISITOR_CTA } from "./visitor-model.mjs";
import {
  tierOf, visibleGadgets, gadgetAccess, lockLabel, readOrder, saveOrder, resetOrder, moveItem,
} from "./gadgets-model.mjs";
import "./gadgets.css";

const ICONS = { Target, CalendarDays, Bot, Drama, Route, GraduationCap, MessageSquareText, NotebookPen, Calculator, BookOpen, ScrollText, Headphones, ClipboardCheck, LayoutGrid, Users, ShieldCheck, Library };
const LONG_PRESS_MS = 320;

function readNotes(userId, diary) {
  if (!userId) return 0;
  try {
    const list = JSON.parse(localStorage.getItem("sa.pilot.notes." + userId + (diary ? ".diary" : "")) || "[]");
    return Array.isArray(list) ? list.length : 0;
  } catch {
    return 0;
  }
}

/**
 * Mini-métrica de cada gadget. Sin datos: 00 / $00 / 00% en rojo, igual que el resto del Home.
 * metric = { value, label, zero } o null si la función no tiene un dato propio.
 */
export function gadgetMetric(id, { model, data, user, visitor }) {
  const count = (n, label, has) => ({ value: has ? String(n || 0) : "00", label, zero: !has });
  const money = (n, label, has) => ({ value: has ? "$" + Math.round(n || 0).toLocaleString("en-US") : "$00", label, zero: !has });
  const period = Boolean(model?.hasPeriodData) && !visitor;
  const m = model?.metrics || {};
  switch (id) {
    case "goalsheet":
      return count(model?.monthEntries?.length ?? model?.heatmap?.records, "registros del mes", Boolean(model?.hasMonthData) && !visitor);
    case "agenda": {
      const n = data?.reminders?.length || 0;
      return count(n, n === 1 ? "seguimiento pendiente" : "seguimientos pendientes", !visitor && n > 0);
    }
    case "roleplay": {
      const n = data?.submissions?.length || 0;
      return count(n, n === 1 ? "práctica enviada" : "prácticas enviadas", !visitor && n > 0);
    }
    case "roadmap": {
      const steps = data?.steps || [];
      const done = steps.filter((s) => s.status === "completed").length;
      return count(done, "de " + (steps.length || 11) + " módulos", !visitor && steps.length > 0);
    }
    case "diary":
      return count(model?.qualifiedTours ?? m.qualifiedTours, "tours del periodo", period);
    case "notebook": {
      const n = readNotes(user?.id, false);
      return count(n, n === 1 ? "nota guardada" : "notas guardadas", !visitor && n > 0);
    }
    case "calculators":
      return money(model?.vpg ?? m.vpg, "VPG · USD", period);
    case "feedback": {
      const n = data?.submissions?.length || 0;
      return count(n, n === 1 ? "evaluación" : "evaluaciones", !visitor && n > 0);
    }
    default:
      return { value: "", label: SHORT[id] || "", zero: false };
  }
}
const SHORT = {
  coach: "Practica tu conversación",
  courses: "Contenido de tu academia",
  pitchbook: "Manuales del método",
  scripts: "Pitches y objeciones",
  audio: "Materiales de audio",
  vault: "Todas tus herramientas",
  team: "Tu organización",
  admin: "Gestión de la academia",
  cms: "Contenido de cursos",
};

/** Hoja para un gadget bloqueado. Visitante: CTA existente. Cuenta gratis: hoja de licencia existente (onLicense). */
function GadgetLockSheet({ gadget, level, tier, onClose, onVisitorSignIn, onLicense, onLocked }) {
  const license = level === "premium";
  const visitor = tier === "visitante";
  const title = visitor
    ? license ? VISITOR_COPY.lockedLicenseTitle : VISITOR_COPY.lockedAccountTitle
    : license ? "Este gadget es Premium." : "Este gadget se abre con tu cuenta.";
  const body = visitor
    ? license ? VISITOR_COPY.lockedLicenseBody : VISITOR_COPY.lockedAccountBody
    : "Activa tu licencia con el código de tu academia para abrirlo.";
  return (
    <div className="pilot-sheet-backdrop" role="presentation" onClick={onClose}>
      <section className="pilot-sheet gd-sheet" role="dialog" aria-modal="true" aria-labelledby="gd-sheet-title" onClick={(e) => e.stopPropagation()}>
        <button className="pilot-sheet-close" aria-label="Cerrar" onClick={onClose}><X size={20} /></button>
        <LevelTag level={level === "publico" ? "gratis" : level} allowed={false} />
        <h2 id="gd-sheet-title">{gadget.title}</h2>
        <p><strong>{title}</strong> {body}</p>
        {visitor ? (
          <button type="button" className="button" onClick={() => { onClose(); onVisitorSignIn?.(gadget.href.slice(1)); }}>
            {license ? VISITOR_CTA.label : "Crear cuenta gratis"}
          </button>
        ) : (
          <button type="button" className="button" onClick={() => { onClose(); if (onLicense) onLicense(); else onLocked?.(level); }}>
            Activar licencia
          </button>
        )}
      </section>
    </div>
  );
}

export function GadgetPanel({ model, data, user, visitor = false, canManage = false, cmsEdit = false, onVisitorSignIn, onLicense, onLocked }) {
  const tier = tierOf(user, { visitor });
  const ownerId = visitor || !user ? null : user.id;
  const gadgets = useMemo(() => visibleGadgets(user, { visitor, canManage, cmsEdit }), [user, visitor, canManage, cmsEdit]);
  const ids = useMemo(() => gadgets.map((g) => g.id), [gadgets]);
  const [order, setOrder] = useState(() => readOrder(typeof localStorage === "undefined" ? null : localStorage, ownerId, ids));
  const [editing, setEditing] = useState(false);
  const [sheet, setSheet] = useState(null);
  const [dragId, setDragId] = useState(null);
  const [announce, setAnnounce] = useState("");
  const gridRef = useRef(null);
  const press = useRef(null);
  const idsKey = ids.join(",");
  useEffect(() => {
    setOrder(readOrder(typeof localStorage === "undefined" ? null : localStorage, ownerId, ids));
  }, [ownerId, idsKey]);

  const byId = Object.fromEntries(gadgets.map((g) => [g.id, g]));
  const commit = (next) => {
    setOrder(next);
    saveOrder(typeof localStorage === "undefined" ? null : localStorage, ownerId, next);
  };
  const moveTo = (id, to) => {
    const from = order.indexOf(id);
    const next = moveItem(order, from, to);
    if (next !== order) {
      commit(next);
      setAnnounce(byId[id].title + " ahora está en la posición " + (next.indexOf(id) + 1) + " de " + next.length);
    }
  };

  // Mantener presionado + arrastrar (solo en modo edición).
  const clearPress = () => {
    if (press.current?.timer) clearTimeout(press.current.timer);
    press.current = null;
  };
  const onPointerDown = (e, id) => {
    if (!editing) return;
    if (e.target.closest(".gd-move button")) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const el = e.currentTarget;
    const pointerId = e.pointerId;
    press.current = { id, x: e.clientX, y: e.clientY, active: false, timer: null };
    const begin = () => {
      if (!press.current) return;
      press.current.active = true;
      try { el.setPointerCapture(pointerId); } catch {}
      setDragId(id);
      try { navigator.vibrate?.(15); } catch {}
    };
    if (e.pointerType === "mouse") begin();
    else press.current.timer = setTimeout(begin, LONG_PRESS_MS);
  };
  const onPointerMove = (e) => {
    const p = press.current;
    if (!p) return;
    if (!p.active) {
      if (Math.hypot(e.clientX - p.x, e.clientY - p.y) > 8) clearPress();
      return;
    }
    e.preventDefault();
    const under = document.elementFromPoint(e.clientX, e.clientY)?.closest?.("[data-gadget]");
    const targetId = under?.getAttribute("data-gadget");
    if (targetId && targetId !== p.id) {
      const to = order.indexOf(targetId);
      if (to >= 0) moveTo(p.id, to);
    }
  };
  const onPointerUp = () => {
    clearPress();
    setDragId(null);
  };

  const lockedCount = order.filter((id) => gadgetAccess(byId[id], tier, data?.catalog).locked).length;

  return (
    <section className={"gd" + (editing ? " gd-editing" : "")} aria-label="Panel de gadgets" data-tier={tier} data-editing={editing ? "1" : "0"}>
      <div className="gd-head">
        <div>
          <h2><LayoutDashboard size={16} aria-hidden="true" /> Mis gadgets</h2>
          <p>{editing ? "Mantén presionado y arrastra, o usa las flechas." : lockedCount ? lockedCount + (lockedCount === 1 ? " gadget bloqueado" : " gadgets bloqueados") + " · se abren según tu nivel" : "Toca un gadget para abrir su función"}</p>
        </div>
        <button type="button" className={"gd-edit-btn" + (editing ? " on" : "")} aria-pressed={editing} onClick={() => { setEditing((v) => !v); setDragId(null); }}>
          {editing ? <><Check size={14} /> Listo</> : "Acomodar"}
        </button>
      </div>
      {editing && (
        <div className="gd-edit-bar">
          <span>Modo edición</span>
          <button type="button" className="gd-reset" onClick={() => { setOrder(resetOrder(typeof localStorage === "undefined" ? null : localStorage, ownerId, ids)); setAnnounce("Orden restablecido"); }}>
            <RotateCcw size={13} /> Restablecer orden
          </button>
        </div>
      )}
      <ul className="gd-grid" ref={gridRef}>
        {order.map((id, index) => {
          const g = byId[id];
          if (!g) return null;
          const Icon = ICONS[g.icon] || LayoutGrid;
          const access = gadgetAccess(g, tier, data?.catalog);
          const metric = gadgetMetric(g.id, { model, data, user, visitor });
          const lock = access.locked ? lockLabel(access.level, tier) : "";
          const label = g.title + (access.locked ? ", bloqueado: " + lock : "") + (metric?.value ? ", " + metric.value + " " + metric.label : "");
          const open = () => {
            if (editing) return;
            if (access.locked) setSheet({ gadget: g, level: access.level === "publico" ? "gratis" : access.level });
            else location.hash = g.href.slice(1);
          };
          return (
            <li
              key={id}
              data-gadget={id}
              className={"gd-item" + (access.locked ? " locked" : "") + (dragId === id ? " dragging" : "")}
              onPointerDown={(e) => onPointerDown(e, id)}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
              onContextMenu={(e) => { if (editing) e.preventDefault(); }}
            >
              <button type="button" className="gd-card" onClick={open} aria-label={label} aria-disabled={editing || undefined}>
                <span className="gd-icon"><Icon size={20} aria-hidden="true" />{access.locked && <span className="gd-lock"><Lock size={11} aria-hidden="true" /></span>}</span>
                <span className="gd-title">{g.title}</span>
                {metric?.value ? (
                  <span className="gd-metric"><b className={metric.zero ? "gd-zero" : ""}>{metric.value}</b><small>{metric.label}</small></span>
                ) : (
                  <span className="gd-metric gd-desc"><small>{metric?.label}</small></span>
                )}
                {access.locked && <span className="gd-lock-label"><Lock size={10} aria-hidden="true" /> {lock}</span>}
              </button>
              {editing && (
                <div className="gd-move">
                  <button type="button" aria-label={"Subir " + g.title} disabled={index === 0} onClick={() => moveTo(id, index - 1)}><ArrowUp size={15} /></button>
                  <span className="gd-grip" aria-hidden="true"><GripVertical size={14} /></span>
                  <button type="button" aria-label={"Bajar " + g.title} disabled={index === order.length - 1} onClick={() => moveTo(id, index + 1)}><ArrowDown size={15} /></button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <p className="gd-sr" aria-live="polite">{announce}</p>
      {sheet && (
        <GadgetLockSheet gadget={sheet.gadget} level={sheet.level} tier={tier} onClose={() => setSheet(null)} onVisitorSignIn={onVisitorSignIn} onLicense={onLicense} onLocked={onLocked} />
      )}
    </section>
  );
}
