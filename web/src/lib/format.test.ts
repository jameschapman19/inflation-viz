import assert from "node:assert/strict";
import test from "node:test";
import { formatDay, formatDelta } from "./format.ts";

test("a change is signed and shown at the precision of the rate it belongs to", () => {
  assert.equal(formatDelta(0.3), "+0.3pt");
  assert.equal(formatDelta(3.6 - 3.7), "-0.1pt");
  assert.equal(formatDelta(-0.25, 2), "-0.25pt");
});

test("a change that rounds away reads as no change", () => {
  assert.equal(formatDelta(0), "No change");
  assert.equal(formatDelta(0.03), "No change");
  assert.equal(formatDelta(-0.03), "No change");
  assert.equal(formatDelta(0.03, 2), "+0.03pt");
});

test("days format from a date or a full timestamp", () => {
  assert.equal(formatDay("2026-12-17"), "17 Dec 2026");
  assert.equal(formatDay("2026-10-04T15:29:09.814358+00:00"), "4 Oct 2026");
});
