import assert from "node:assert/strict";
import test from "node:test";
import { notYetPublished, originPoint } from "./forecastSpan.ts";

const months = (...names: string[]) => names.map((m) => ({ ds: `${m}-01` }));
const actual = months("2026-08", "2026-09", "2026-10", "2026-11");
const forecast = months("2026-09", "2026-10", "2026-11", "2026-12", "2027-01");

test("a forecast is anchored to its own origin, not to the latest actual", () => {
  assert.equal(originPoint(actual, "2026-08-01").ds, "2026-08-01");
});

test("an origin outside the published series is an error", () => {
  assert.throws(() => originPoint(actual, "2026-07-01"), /2026-07-01/);
  assert.throws(() => originPoint(actual, null));
});

test("months overtaken by actuals are dropped, so no month appears twice", () => {
  assert.deepEqual(notYetPublished(forecast, "2026-11-01"), months("2026-12", "2027-01"));
  assert.deepEqual(notYetPublished(forecast, "2026-08-01"), forecast);
  assert.deepEqual(notYetPublished(forecast, "2027-01-01"), []);
});
