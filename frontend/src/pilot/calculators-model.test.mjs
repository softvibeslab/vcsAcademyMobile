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
  });
  assert.deepEqual(loanPayment(20000, 20, 0, 48), {
    principal: 16000,
    monthly: 333.33,
  });
  assert.equal(loanPayment(20000, 20, 0, 48).monthly, Math.round((16000 / 48) * 100) / 100);
  assert.deepEqual(loanPayment(20000, 100, 12, 48), {
    principal: 0,
    monthly: 0,
  });
});

test("el financiamiento rechaza plazo, enganche o tasa inválidos", () => {
  for (const args of [
    [20000, 20, 12, 0],
    [20000, 101, 12, 48],
    [20000, 20, Infinity, 48],
    [20000, 20, 12, 1.5],
  ])
    assert.throws(() => loanPayment(...args));
});
