import { localDate } from "./model.mjs";

/** Valores guardados. Esta pantalla no tiene selector de idioma: Agencia y Socios (Agency / Partners). */
export const CHANNELS = [
  ["agency", "Agencia"],
  ["partners", "Socios"],
];

export function channelLabel(value) {
  if (value === "agency") return "Agencia";
  if (value === "partners") return "Socios";
  return "Sin canal";
}

export function outcomeShort(outcome) {
  return { qualified: "Q", close_today: "CT", not_qualified: "NQ", no_tour: "Sin tour" }[outcome] || "Tour";
}

export function entryHasSale(entry) {
  return entry?.tour_outcome !== "no_tour" && (entry?.sales_outcome === "sold" || Number(entry?.number_of_sales) > 0);
}

export function tourHeading(entry, index) {
  if (entry?.tour_outcome === "no_tour") return "Sin tour";
  return `Tour ${index + 1} · ${outcomeShort(entry?.tour_outcome)}`;
}

export function newRequestId() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  return `gsreq_${Date.now().toString(16)}${Math.random().toString(16).slice(2, 10)}`;
}

export function blankTour(date) {
  return {
    id: null,
    date,
    tour_outcome: "qualified",
    sales_outcome: "no_sale",
    sales_volume: 0,
    number_of_sales: 0,
    channel: null,
    manager_to_name: "",
    no_sale_reason: "",
    notes: "",
    follow_ups: [],
    request_id: newRequestId(),
  };
}

export function formFrom(entry) {
  return {
    id: entry.id,
    date: entry.date,
    tour_outcome: entry.tour_outcome || "qualified",
    sales_outcome: entry.sales_outcome || "no_sale",
    sales_volume: entry.sales_volume || 0,
    number_of_sales: Number(entry.number_of_sales) || 0,
    channel: entry.channel === "agency" || entry.channel === "partners" ? entry.channel : null,
    manager_to_name: entry.manager_to_name || "",
    no_sale_reason: entry.no_sale_reason || "",
    notes: entry.notes || "",
    follow_ups: entry.follow_ups || [],
    request_id: null,
  };
}

function shortPart(date, option) {
  return new Intl.DateTimeFormat("es-MX", option).format(date).replace(/\.$/, "");
}

/** "Lun 14 de dic": la inicial del día sigue el resto de la app; "de" y el mes van en minúscula. */
export function catchUpDayLabel(date) {
  const parsed = new Date(`${date}T12:00:00`);
  const weekday = shortPart(parsed, { weekday: "short" });
  const month = shortPart(parsed, { month: "short" }).toLocaleLowerCase("es-MX");
  const day = Number(String(date).slice(-2));
  const initial = weekday.slice(0, 1).toLocaleUpperCase("es-MX") + weekday.slice(1);
  return `${initial} ${day} de ${month}`;
}

export function catchUpDates(today, days = 14) {
  const dates = [];
  const cursor = new Date(`${today}T12:00:00`);
  for (let index = 0; index < days; index += 1) {
    dates.push(localDate(cursor));
    cursor.setDate(cursor.getDate() - 1);
  }
  return dates;
}

function whole(value) {
  const number = Number(value || 0);
  if (!Number.isInteger(number) || number < 0) throw Error("Las cantidades tienen que ser números enteros.");
  return number;
}

export function splitVolume(total, parts) {
  const cents = Math.round(Number(total) * 100);
  if (parts <= 0) return [];
  const base = Math.floor(cents / parts);
  let used = 0;
  return Array.from({ length: parts }, (_, index) => {
    const share = index === parts - 1 ? cents - used : base;
    used += share;
    return share / 100;
  });
}

export function recordsFromCatchUp({ date, channel, q = 0, ct = 0, nq = 0, sold = 0, volume = 0 }) {
  const counts = { q: whole(q), ct: whole(ct), nq: whole(nq), sold: whole(sold) };
  const total = counts.q + counts.ct + counts.nq;
  if (total === 0) return [];
  if (counts.sold > total) throw Error("Los tours vendidos no pueden ser más que los tours del día.");
  const amount = counts.sold > 0 ? Number(volume || 0) : 0;
  if (!Number.isFinite(amount) || amount < 0) throw Error("El volumen no puede ser negativo.");
  const kinds = [
    ...Array(counts.q).fill("qualified"),
    ...Array(counts.ct).fill("close_today"),
    ...Array(counts.nq).fill("not_qualified"),
  ];
  const shares = splitVolume(amount, counts.sold);
  return kinds.map((tour_outcome, index) => {
    const isSold = index < counts.sold;
    return {
      date,
      channel,
      tour_outcome,
      sales_outcome: isSold ? "sold" : "no_sale",
      sales_volume: isSold ? shares[index] : 0,
      number_of_sales: isSold ? 1 : 0,
      manager_to_name: null,
      no_sale_reason: null,
      notes: "",
      follow_ups: [],
    };
  });
}

export function buildCatchUpEntries(days, existingByDate = {}) {
  const entries = [];
  for (const day of days) {
    const made = [];
    for (const channel of ["agency", "partners"]) {
      const row = day[channel];
      if (!row) continue;
      made.push(...recordsFromCatchUp({ date: day.date, channel, ...row, volume: row.sold > 0 ? row.volume : 0 }));
    }
    const existing = existingByDate[day.date] || 0;
    if (day.noTour && made.length === 0) {
      if (existing > 0) throw Error("Sin tour solo cabe en un día vacío.");
      entries.push({
        date: day.date,
        channel: null,
        tour_outcome: "no_tour",
        sales_outcome: "no_sale",
        sales_volume: 0,
        number_of_sales: 0,
        manager_to_name: null,
        no_sale_reason: null,
        notes: "",
        follow_ups: [],
      });
    } else if (existing + made.length > 30) {
      throw Error("Un día no puede pasar de 30 tours.");
    } else {
      entries.push(...made);
    }
  }
  return entries;
}
