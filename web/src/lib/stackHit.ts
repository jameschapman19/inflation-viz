/**
 * Which member of a stacked area a click landed in, or null outside the stack.
 * ECharts only reports clicks on a line or symbol, not on the filled band, so
 * the chart converts the pixel to (date, value) and asks here. Positive and
 * negative values stack separately from zero, as ECharts draws them.
 */
export function stackMemberAt(dates: string[], values: number[][], time: number, value: number): number | null {
  const at = dates.findLastIndex((ds) => Date.parse(ds) <= time);
  if (at < 0 || value === 0) return null;
  const sign = Math.sign(value);
  let reached = 0;
  for (let i = 0; i < values.length; i++) {
    if (Math.sign(values[i][at]) !== sign) continue;
    reached += Math.abs(values[i][at]);
    if (Math.abs(value) <= reached) return i;
  }
  return null;
}
