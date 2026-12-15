import React, { useState } from "react";
import { Back, Card, Field, Header } from "./ui";
import { money } from "./model.mjs";
import { anywayMoney, loanPayment } from "./calculators-model.mjs";

const tabs = [
  ["close", "Cierre y VPG"],
  ["loan", "Enganche y mensualidades"],
  ["spend", "Gasto proyectado"],
];

const money2 = (value) =>
  new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: "USD",
    currencyDisplay: "narrowSymbol",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(value) || 0);

function estimate(fn, args) {
  try {
    return fn(...args);
  } catch {
    return null;
  }
}

export function Calculators() {
  const [tab, setTab] = useState("close");
  return (
    <div className="gs-page calc-page">
      <Back to="vault">Bóveda</Back>
      <Header
        eyebrow="SMART CALCULADORAS"
        title="Entiende tus números."
        subtitle="Explora el cierre, un financiamiento o el gasto en vacaciones. Nada de esto se guarda en el Goal Sheet."
      />
      <div className="segmented wrap calc-tabs" role="tablist" aria-label="Calculadoras">
        {tabs.map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            className={tab === id ? "selected" : ""}
            onClick={() => setTab(id)}
          >
            {label}
          </button>
        ))}
      </div>
      {tab === "close" && <CloseCalculator />}
      {tab === "loan" && <LoanCalculator />}
      {tab === "spend" && <SpendCalculator />}
    </div>
  );
}

function CloseCalculator() {
  const [tours, setTours] = useState(""),
    [sales, setSales] = useState(""),
    [volume, setVolume] = useState("");
  const t = Number(tours),
    s = Number(sales),
    v = Number(volume);
  return (
    <Card>
      <div className="three-col">
        <Field label="Tours calificados" type="number" min="0" value={tours} onChange={(e) => setTours(e.target.value)} />
        <Field label="Ventas" type="number" min="0" value={sales} onChange={(e) => setSales(e.target.value)} />
        <Field label="Volumen · USD" type="number" min="0" value={volume} onChange={(e) => setVolume(e.target.value)} />
      </div>
      <div className="metrics-grid">
        <div className="metric-block">
          <span>Cierre</span>
          <strong>{t > 0 && s >= 0 ? Math.round((s / t) * 100) + "%" : "—"}</strong>
          <small>Ventas / tours calificados</small>
        </div>
        <div className="metric-block">
          <span>VPG</span>
          <strong>{t > 0 && v >= 0 ? money(v / t) : "—"}</strong>
          <small>Volumen / tours calificados</small>
        </div>
      </div>
      <p className="fine-print">Cálculos exploratorios. No se guardan en Goal Sheet.</p>
    </Card>
  );
}

function LoanCalculator() {
  const [form, setForm] = useState({ price: "20000", down: "20", closing: "0", rate: "12", months: "48" });
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });
  const result = estimate(loanPayment, [form.price, form.down, form.rate, form.months, form.closing]);
  return (
    <Card>
      <div className="two-col">
        <Field label="Precio · USD" type="number" min="0.01" max="100000000" step="0.01" value={form.price} onChange={set("price")} />
        <Field label="Enganche · %" type="number" min="0" max="100" step="0.01" value={form.down} onChange={set("down")} />
        <Field label="Costo de contrato · USD" type="number" min="0" max="100000000" step="0.01" value={form.closing} onChange={set("closing")} />
        <Field label="Tasa nominal anual · %" type="number" min="0" max="100" step="0.01" value={form.rate} onChange={set("rate")} />
        <Field label="Plazo · meses" type="number" min="1" max="600" step="1" value={form.months} onChange={set("months")} />
      </div>
      {result ? (
        <div className="metrics-grid">
          <div className="metric-block">
            <span>Saldo a financiar</span>
            <strong>{money2(result.principal)}</strong>
          </div>
          <div className="metric-block">
            <span>Mensualidad estimada</span>
            <strong>{money2(result.monthly)}</strong>
          </div>
          <div className="metric-block">
            <span>Enganche</span>
            <strong>{money2(result.downPayment)}</strong>
          </div>
          <div className="metric-block">
            <span>Costo de contrato</span>
            <strong>{money2(result.closingCost)}</strong>
          </div>
          <div className="metric-block calc-due">
            <span>Total a pagar al firmar</span>
            <strong>{money2(result.dueAtSigning)}</strong>
          </div>
        </div>
      ) : (
        <p className="muted">Revisa los valores. El precio, el enganche, el costo de contrato, la tasa y el plazo tienen un rango permitido.</p>
      )}
      <p className="fine-print">Pagos iguales al final de cada mes. La tasa nominal anual se divide entre 12. Con tasa 0% la mensualidad es el saldo entre los meses. El costo de contrato se paga al firmar junto con el enganche y no se financia. Es una estimación, no una cotización.</p>
    </Card>
  );
}

function SpendCalculator() {
  const [form, setForm] = useState({ amount: "3000", years: "20", inflation: "4" });
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });
  const result = estimate(anywayMoney, [form.amount, form.years, form.inflation]);
  return (
    <Card>
      <div className="three-col">
        <Field label="Gasto anual actual · USD" type="number" min="0.01" max="10000000" step="0.01" value={form.amount} onChange={set("amount")} />
        <Field label="Número de años" type="number" min="1" max="50" step="1" value={form.years} onChange={set("years")} />
        <Field label="Incremento anual supuesto · %" type="number" min="0" max="30" step="0.01" value={form.inflation} onChange={set("inflation")} />
      </div>
      {result == null ? (
        <p className="muted">Revisa los valores. El gasto, los años y el incremento tienen un rango permitido.</p>
      ) : (
        <div className="metric-block">
          <span>Gasto proyectado</span>
          <strong>{money2(result)}</strong>
          <small>{form.years} años</small>
        </div>
      )}
      <p className="fine-print">El primer año usa tu gasto actual. El aumento anual aplica desde el segundo año. Es un supuesto que puedes cambiar, no un pronóstico.</p>
    </Card>
  );
}
