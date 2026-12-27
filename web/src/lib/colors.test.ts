import assert from "node:assert/strict";
import { test } from "node:test";
import { DIVISION_COLORS } from "./colors.ts";

const codes = Array.from({ length: 12 }, (_, i) => `GB.CP${String(i + 1).padStart(2, "0")}`);

test("every CPI division has a color", () => {
  assert.deepEqual(Object.keys(DIVISION_COLORS), codes);
});

for (const mode of ["light", "dark"] as const) {
  test(`division colors are distinct hex values in ${mode} mode`, () => {
    const colors = Object.values(DIVISION_COLORS).map((c) => c[mode]);
    assert.equal(new Set(colors).size, colors.length);
    for (const color of colors) assert.match(color, /^#[0-9a-f]{6}$/);
  });
}
