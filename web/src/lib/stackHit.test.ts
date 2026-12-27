import assert from "node:assert/strict";
import test from "node:test";
import { stackMemberAt } from "./stackHit.ts";

const dates = ["2026-01-01", "2026-02-01"];
const values = [
  [1, 1],
  [-0.5, 0.5],
  [2, 2],
  [-1, 0],
];
const january = Date.parse("2026-01-15");
const february = Date.parse("2026-02-15");

test("finds the band under a point, using the month the point falls in", () => {
  assert.equal(stackMemberAt(dates, values, january, 0.5), 0);
  assert.equal(stackMemberAt(dates, values, february, 1.2), 1);
});

test("negative members do not shift the positive stack", () => {
  assert.equal(stackMemberAt(dates, values, january, 2.9), 2);
});

test("negative values stack downwards from zero", () => {
  assert.equal(stackMemberAt(dates, values, january, -0.4), 1);
  assert.equal(stackMemberAt(dates, values, january, -1.4), 3);
});

test("a member with no value at a date is skipped", () => {
  assert.equal(stackMemberAt(dates, [[1, 1], [1], [1, 1]], february, 1.5), 2);
});

test("a point outside the stack hits nothing", () => {
  assert.equal(stackMemberAt(dates, values, january, 3.1), null);
  assert.equal(stackMemberAt(dates, values, Date.parse("2025-12-01"), 0.5), null);
});
