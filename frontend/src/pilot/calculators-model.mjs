// Fórmulas de la versión A (pilot-v5/model.mjs). Con tasa 0% no se divide entre la tasa:
// la mensualidad es el saldo entre el número de meses, y el gasto proyectado es el gasto anual por los años.
const valid = (value, min, max, integer = false) => {
  const n = Number(value);
  if (
    value === "" ||
    !Number.isFinite(n) ||
    n < min ||
    n > max ||
    (integer && !Number.isInteger(n))
  )
    throw new Error("invalid_number");
  return n;
};
const round = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

export function anywayMoney(amount, years, rate) {
  const a = valid(amount, 0.01, 10000000),
    n = valid(years, 1, 50, true),
    g = valid(rate, 0, 30) / 100;
  return round(g === 0 ? a * n : (a * Math.expm1(n * Math.log1p(g))) / g);
}

export function loanPayment(price, down, annual, months, closing = 0) {
  const p = valid(price, 0.01, 100000000),
    d = valid(down, 0, 100) / 100,
    r = valid(annual, 0, 100) / 1200,
    n = valid(months, 1, 600, true),
    cost = valid(closing, 0, 100000000);
  const principal = p * (1 - d);
  const downPayment = round(p * d);
  const closingCost = round(cost);
  return {
    principal: round(principal),
    monthly: round(
      r === 0
        ? principal / n
        : (principal * r) / -Math.expm1(-n * Math.log1p(r)),
    ),
    downPayment,
    closingCost,
    dueAtSigning: round(downPayment + closingCost),
  };
}
