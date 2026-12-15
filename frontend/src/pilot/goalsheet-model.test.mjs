import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildCatchUpEntries, catchUpDates, catchUpDayLabel, recordsFromCatchUp, splitVolume } from "./goalsheet-model.mjs";

test("catch-up dates are today and the previous days, never the future", () => {
  const dates = catchUpDates("2026-12-14", 14);
  assert.equal(dates.length, 14);
  assert.equal(dates[0], "2026-12-14");
  assert.equal(dates[13], "2026-12-01");
  assert.ok(dates.every((date) => date <= "2026-12-14"));
});

test("catch-up headings keep a lowercase de and the weekday initial", () => {
  assert.equal(catchUpDayLabel("2026-12-14"), "Lun 14 de dic");
  assert.equal(catchUpDayLabel("2026-12-13"), "Dom 13 de dic");
  assert.equal(catchUpDayLabel("2026-12-16"), "Mié 16 de dic");
  assert.equal(catchUpDayLabel("2026-01-05"), "Lun 5 de ene");
  assert.match(catchUpDayLabel("2026-08-09"), / de /);
  assert.doesNotMatch(catchUpDayLabel("2026-08-09"), /\bDe\b/);
  const rule = readFileSync(new URL("./styles.css", import.meta.url), "utf8").match(/\.gs-catch-day h2 \{[^}]*\}/);
  assert.ok(rule, "falta la regla del encabezado");
  assert.doesNotMatch(rule[0], /text-transform:\s*capitalize/);
});

test("one sold tour keeps the volume and every new tour stores a single sale flag", () => {
  const records = recordsFromCatchUp({ date: "2026-12-09", channel: "agency", q: 3, sold: 1, volume: 4500 });
  assert.equal(records.length, 3);
  assert.equal(records.filter((row) => row.sales_outcome === "sold").length, 1);
  assert.equal(records[0].sales_volume, 4500);
  assert.equal(records[0].number_of_sales, 1);
  assert.deepEqual(records.slice(1).map((row) => row.number_of_sales), [0, 0]);
  assert.ok(records.every((row) => row.channel === "agency"));
});

test("volume is split across the tours that sold, including a not-qualified one", () => {
  assert.deepEqual(splitVolume(1, 3), [0.33, 0.33, 0.34]);
  const records = recordsFromCatchUp({ date: "2026-12-09", channel: "partners", q: 1, nq: 1, sold: 2, volume: 4500 });
  assert.equal(records[0].tour_outcome, "qualified");
  assert.equal(records[1].tour_outcome, "not_qualified");
  assert.equal(records[0].sales_volume + records[1].sales_volume, 4500);
  assert.equal(recordsFromCatchUp({ date: "2026-12-09", channel: "agency", q: 0, sold: 0, volume: 90 }).length, 0);
  assert.throws(() => recordsFromCatchUp({ date: "2026-12-09", channel: "agency", q: 1, sold: 2 }));
});

test("catch-up adds both channels and does not replace a day that already has tours", () => {
  const entries = buildCatchUpEntries([
    {
      date: "2026-12-09",
      agency: { q: 2, ct: 0, nq: 0, sold: 1, volume: 4500 },
      partners: { q: 1, ct: 0, nq: 0, sold: 0, volume: "" },
      noTour: true,
    },
  ], { "2026-12-09": 2 });
  assert.equal(entries.length, 3);
  assert.equal(entries.filter((row) => row.channel === "agency" && row.sales_outcome === "sold").length, 1);
  assert.equal(entries.filter((row) => row.channel === "partners").length, 1);
  assert.ok(entries.every((row) => row.tour_outcome !== "no_tour"));
  assert.throws(() => buildCatchUpEntries([
    { date: "2026-12-08", agency: { q: 0, ct: 0, nq: 0, sold: 0, volume: "" }, partners: { q: 0, ct: 0, nq: 0, sold: 0, volume: "" }, noTour: true },
  ], { "2026-12-08": 1 }));
});
