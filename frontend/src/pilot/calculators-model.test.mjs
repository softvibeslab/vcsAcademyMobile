import test from "node:test";
import assert from "node:assert/strict";
import { anywayMoney, loanPayment } from "./calculators-model.mjs";

test("el gasto proyectado usa el gasto actual el primer año y con incremento 0 no divide entre cero", () => {
  assert.equal(anywayMoney(3000, 20, 4), 89334.24);
  assert.equal(anywayMoney(3000, 20, 0), 60000);
  assert.equal(anywayMoney(3000, 1, 4), 3000);
});

test("el gasto proyectado rechaza rangos y valores no finitos", () => {
  for (const args of [
    [-1, 20, 4],
    [3000, 0, 4],
    [3000, 2.5, 4],
    [3000, 20, 31],
    [Infinity, 20, 4],
  ])
    assert.throws(() => anywayMoney(...args));
});

test("la mensualidad usa tasa nominal mensual, tasa 0% y enganche total", () => {
  assert.deepEqual(loanPayment(20000, 20, 12, 48), {
    principal: 16000,
    monthly: 421.34,
    downPayment: 4000,
    closingCost: 0,
    dueAtSigning: 4000,
  });
  assert.deepEqual(loanPayment(20000, 20, 0, 48), {
    principal: 16000,
    monthly: 333.33,
    downPayment: 4000,
    closingCost: 0,
    dueAtSigning: 4000,
  });
  assert.equal(loanPayment(20000, 20, 0, 48).monthly, Math.round((16000 / 48) * 100) / 100);
  assert.deepEqual(loanPayment(20000, 100, 12, 48), {
    principal: 0,
    monthly: 0,
    downPayment: 20000,
    closingCost: 0,
    dueAtSigning: 20000,
  });
});

test("el enganche en USD y el total al firmar suman el costo de contrato sin financiar", () => {
  const base = loanPayment(20000, 20, 12, 48, 0);
  const withCost = loanPayment(20000, 20, 12, 48, 1500);
  assert.equal(withCost.downPayment, 4000);
  assert.equal(withCost.closingCost, 1500);
  assert.equal(withCost.dueAtSigning, 5500);
  assert.equal(withCost.principal, base.principal);
  assert.equal(withCost.monthly, base.monthly);
  assert.deepEqual(loanPayment(10000, 15.5, 0, 12, 250.25), {
    principal: 8450,
    monthly: 704.17,
    downPayment: 1550,
    closingCost: 250.25,
    dueAtSigning: 1800.25,
  });
  assert.equal(loanPayment(19999.99, 10, 0, 12, 0.004).downPayment, 2000);
  assert.equal(loanPayment(19999.99, 10, 0, 12, 0.004).closingCost, 0);
  assert.equal(loanPayment(19999.99, 10, 0, 12, 0.004).dueAtSigning, 2000);
});

test("el financiamiento rechaza plazo, enganche, tasa o costo de contrato inválidos", () => {
  for (const args of [
    [20000, 20, 12, 0],
    [20000, 101, 12, 48],
    [20000, 20, Infinity, 48],
    [20000, 20, 12, 1.5],
    [20000, 20, 12, 48, -1],
    [20000, 20, 12, 48, ""],
    [20000, 20, 12, 48, 100000001],
  ])
    assert.throws(() => loanPayment(...args));
});
