import { shiftMonth } from "./lagCorr.ts";

/** Change since a month before the latest reading: the previous point of a
 * monthly series, or the last one on or before that day of a daily series.
 * Null when the series does not go back that far. `points` must be sorted. */
export function changeOverMonth(points: { ds: string; y: number }[]): number | null {
  const latest = points[points.length - 1];
  const monthBefore = shiftMonth(latest.ds, -1).slice(0, 8) + latest.ds.slice(8);
  const earlier = points.findLast((p) => p.ds <= monthBefore);
  return earlier ? latest.y - earlier.y : null;
}
