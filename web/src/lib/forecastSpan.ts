/**
 * A published forecast keeps the origin it was issued from while ONS carries
 * on publishing, so its early months are overtaken by actuals. The two helpers
 * here are the two honest ways to draw one in that state.
 */

/** The observation the forecast was made from. Line charts anchor the forecast
 * here and draw it whole, as issued, so it can be read against what happened. */
export function originPoint<T extends { ds: string }>(actual: T[], origin: string | null): T {
  const point = actual.find((p) => p.ds === origin);
  if (!point) throw new Error(`Forecast origin ${origin} is not in the published series`);
  return point;
}

/** The forecast months with no actual yet. Stacks and the replay hold one value
 * per month, so there the actual replaces the forecast. */
export function notYetPublished<T extends { ds: string }>(points: T[], lastActual: string): T[] {
  return points.filter((p) => p.ds > lastActual);
}
