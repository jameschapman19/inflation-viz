import assert from "node:assert/strict";
import test from "node:test";
import { changeOverMonth } from "./change.ts";

test("a monthly series compares with the previous month", () => {
  const points = [
    { ds: "2025-12-01", y: 3 },
    { ds: "2026-01-01", y: 3.5 },
  ];
  assert.equal(changeOverMonth(points), 0.5);
});

test("a daily series compares with a month earlier, not with yesterday", () => {
  const points = [
    { ds: "2026-11-17", y: 4.25 },
    { ds: "2026-11-20", y: 4 },
    { ds: "2026-12-17", y: 4 },
    { ds: "2026-12-18", y: 4 },
  ];
  assert.equal(changeOverMonth(points), -0.25);
});

test("a short month falls back to its last day", () => {
  const points = [
    { ds: "2026-02-28", y: 1 },
    { ds: "2026-03-01", y: 9 },
    { ds: "2026-03-31", y: 3 },
  ];
  assert.equal(changeOverMonth(points), 2);
});

test("a series that starts within the month has no change", () => {
  assert.equal(changeOverMonth([{ ds: "2026-01-01", y: 3 }]), null);
});
