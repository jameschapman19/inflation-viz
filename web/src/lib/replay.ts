import type { DivisionColor } from "./colors";
import { childColor, divisionColor } from "./colors";
import { bandForRate, type InflationBand } from "./bands";
import { forecast, forecastFor, hasForecast, registry, seriesFor } from "./data";
import { notYetPublished } from "./forecastSpan";

export const ROOT_ID = "root";

export interface ReplayChild {
  id: string;
  name: string;
  color: DivisionColor;
  /** Whether this child has a replay node of its own to drill into. */
  drillable: boolean;
}

/** One level of the basket: a parent's total and how its children split it,
 * month by month over the span where every child has data. */
export interface ReplayNode {
  id: string;
  name: string;
  parent: string | null;
  children: ReplayChild[];
  /** Inclusive range of indices into `ReplayData.dates` this node covers. */
  from: number;
  to: number;
  /** Parent total (ppt, or the headline % at the root) for months `from..to`. */
  total: number[];
  /** `[month - from][child]` ppt contribution, in `children` order. */
  values: number[][];
  /** `total - sum(values)` per month: chain-linking and rounding. Null at the root. */
  residual: number[] | null;
  /** Whether `total` is an ONS-published figure or derived as weight x rate. */
  totalPublished: boolean;
}

export interface ReplayData {
  rootId: string;
  /** First of each month, ISO date strings, actuals followed by projections. */
  dates: string[];
  /** Index of the first projected month, or null when no forecast is published. */
  projectedFrom: number | null;
  /** Index of the last month with ONS data. */
  lastActual: number;
  /** Banding of the root headline rate against the 2% target, per month. */
  bands: InflationBand[];
  nodes: Record<string, ReplayNode>;
}

const round3 = (v: number) => Math.round(v * 1000) / 1000;

function valuesByDate(uniqueId: string): Map<string, number> {
  const points = seriesFor(uniqueId);
  if (points.length === 0) throw new Error(`series.json has no rows for ${uniqueId}`);
  return new Map(points.map((p) => [p.ds, p.y]));
}

export function buildReplayData(): ReplayData {
  const divisions = [...registry.divisions].sort((a, b) => (a.coicop ?? "").localeCompare(b.coicop ?? ""));
  const divisionSeries = divisions.map((d) => valuesByDate(d.unique_id));
  const headlineActual = valuesByDate("GB.CPI");

  // Contributions start later than the headline, and every division must be
  // present for a month to be drawable.
  const dates = [...headlineActual.keys()].filter((ds) => divisionSeries.every((m) => m.has(ds))).sort();
  const lastActual = dates.length - 1;

  // Sub-division rates and weights, keyed by coicop.
  const rateOf = new Map(registry.subdivisions.map((s) => [s.coicop as string, valuesByDate(s.unique_id)]));
  const weightOf = new Map(registry.subdivisionWeights.map((w) => [w.coicop as string, valuesByDate(w.unique_id)]));
  const divisionContribution = new Map(divisions.map((d, i) => [d.coicop as string, divisionSeries[i]]));

  /** A sub-division's ppt contribution: last year's basket weight (per mille
   * of all spending) times its 12-month rate. ONS publishes no contributions
   * below division level; `null` when either input is missing that month. */
  function derived(coicop: string, ds: string): number | null {
    const rate = rateOf.get(coicop)?.get(ds);
    const weight = weightOf.get(coicop)?.get(`${Number(ds.slice(0, 4)) - 1}-01-01`);
    return rate === undefined || weight === undefined ? null : (weight * rate) / 1000;
  }

  const childrenOf = new Map<string, string[]>();
  for (const s of registry.subdivisions) {
    const parent = s.parent_coicop as string;
    childrenOf.set(parent, [...(childrenOf.get(parent) ?? []), s.coicop as string]);
  }
  const nameOf = new Map<string, string>([
    ...divisions.map((d) => [d.coicop as string, d.division_name as string] as const),
    ...registry.subdivisions.map((s) => [s.coicop as string, s.division_name ?? s.name] as const),
  ]);
  const parentOf = new Map(registry.subdivisions.map((s) => [s.coicop as string, s.parent_coicop as string]));
  for (const d of divisions) parentOf.set(d.coicop as string, ROOT_ID);

  const nodes: Record<string, ReplayNode> = {};

  function build(id: string, name: string, childIds: string[], totalAt: (ds: string) => number | null, published: boolean) {
    const childValue = (c: string, ds: string) =>
      divisionContribution.get(c)?.get(ds) ?? derived(c, ds);

    // Longest run of consecutive months, ending at the last actual month,
    // where the total and every child have a value.
    let from = lastActual + 1;
    while (from > 0) {
      const ds = dates[from - 1];
      if (totalAt(ds) === null || childIds.some((c) => childValue(c, ds) === null)) break;
      from--;
    }
    if (from > lastActual) return;

    const months = dates.slice(from, lastActual + 1);
    const total = months.map((ds) => totalAt(ds) as number);
    const values = months.map((ds) => childIds.map((c) => childValue(c, ds) as number));
    nodes[id] = {
      id,
      name,
      parent: id === ROOT_ID ? null : parentOf.get(id) ?? ROOT_ID,
      children: [],
      from,
      to: lastActual,
      total: total.map(round3),
      values: values.map((row) => row.map(round3)),
      residual: id === ROOT_ID ? null : total.map((t, i) => round3(t - values[i].reduce((a, b) => a + b, 0))),
      totalPublished: published,
    };
  }

  build(
    ROOT_ID,
    "All items",
    divisions.map((d) => d.coicop as string),
    (ds) => headlineActual.get(ds) ?? null,
    true,
  );
  for (const d of divisions) {
    const kids = childrenOf.get(d.coicop as string) ?? [];
    if (kids.length > 0) {
      build(d.coicop as string, d.division_name as string, kids, (ds) => divisionContribution.get(d.coicop as string)?.get(ds) ?? null, true);
    }
  }
  for (const [parent, kids] of childrenOf) {
    if (nodes[parent] || divisionContribution.has(parent)) continue;
    build(parent, nameOf.get(parent) ?? parent, kids, (ds) => derived(parent, ds), false);
  }

  // Wire up children now that every node's existence (drillability) is known.
  for (const node of Object.values(nodes)) {
    const ids = node.id === ROOT_ID ? divisions.map((d) => d.coicop as string) : (childrenOf.get(node.id) as string[]);
    node.children = ids.map((c, i) => ({
      id: c,
      name: nameOf.get(c) ?? c,
      color:
        node.id === ROOT_ID
          ? { light: divisionColor(c, "light"), dark: divisionColor(c, "dark") }
          : { light: childColor(c, i, ids.length, "light"), dark: childColor(c, i, ids.length, "dark") },
      drillable: c in nodes,
    }));
  }

  const root = nodes[ROOT_ID];
  let projectedFrom: number | null = null;
  const projections = notYetPublished(forecastFor(forecast.totalUniqueId), dates[lastActual]);
  if (hasForecast() && forecast.coverage.missing.length === 0 && projections.length > 0) {
    const perDivision = divisions.map((d) => new Map(forecastFor(d.unique_id).map((p) => [p.ds, p.yhat])));
    projectedFrom = dates.length;
    for (const { ds, yhat } of projections) {
      dates.push(ds);
      root.total.push(round3(yhat));
      root.values.push(
        perDivision.map((m, i) => {
          const value = m.get(ds);
          if (value === undefined) throw new Error(`${divisions[i].unique_id} has no forecast for ${ds}`);
          return round3(value);
        }),
      );
    }
    root.to = dates.length - 1;
  }

  return {
    rootId: ROOT_ID,
    dates,
    projectedFrom,
    lastActual,
    bands: root.total.map(bandForRate),
    nodes,
  };
}

/** The page ships only the root level; every other node is fetched when a
 * viewer drills into it, from `/replay/node/<slug>`. */
export function splitReplay(data: ReplayData): { initial: ReplayData; rest: ReplayNode[] } {
  const { [ROOT_ID]: root, ...others } = data.nodes;
  return { initial: { ...data, nodes: { [ROOT_ID]: root } }, rest: Object.values(others) };
}
