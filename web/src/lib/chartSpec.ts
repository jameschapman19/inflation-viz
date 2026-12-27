import type { ChartSpec, LineSeries, Point, Projection, TreemapNode } from "./charts";
import { coicopSlug } from "./coicopPath";
import { HEADLINE_COLOR, childColor, divisionColor, subdivisionColor, type DivisionColor } from "./colors";
import {
  childRateSeriesOf,
  childWeightSeriesOf,
  divisionByCoicop,
  forecast,
  forecastFor,
  hasForecast,
  registry,
  seriesFor,
  subdivisionByCoicop,
  subdivisionWeightByCoicop,
  topLevelContributionChildren,
  topLevelWeightChildren,
  weightByCoicop,
  type ChildSeries,
} from "./data";
import { notYetPublished, originPoint } from "./forecastSpan";
import type { SeriesPoint, SeriesSource } from "./types";

/** Picks out what each chart draws. Runs on the server; `charts.ts` renders the result. */

const toPoints = (points: SeriesPoint[]): Point[] => points.map((p) => [p.ds, p.y]);
const pageFor = (coicop: string) => `/${coicop.includes(".") ? "subdivision" : "division"}/${coicopSlug(coicop)}`;
const themed = (at: (mode: "light" | "dark") => string): DivisionColor => ({ light: at("light"), dark: at("dark") });

/** The 12 divisions keep their validated hues. Siblings below that level share
 * their division's hue, so they are spread over a lightness ramp of it. */
function siblingColor(children: ChildSeries[], i: number): DivisionColor {
  const { coicop } = children[i];
  return themed((mode) =>
    coicop.includes(".") ? childColor(coicop, i, children.length, mode) : divisionColor(coicop, mode),
  );
}

function projectionOf(actualId: string, forecastId: string, name: string, color: DivisionColor): Projection | null {
  const points = forecastFor(forecastId);
  if (points.length === 0) return null;
  const origin = originPoint(seriesFor(actualId), forecast.forecastOrigin);
  // A point carries either its own nested bands or a single interval at the run's level.
  const bands = new Map<number, Projection["bands"][number]>();
  for (const p of points) {
    const intervals = p.bands ?? (p.lo !== null && p.hi !== null ? [{ level: forecast.level as number, lo: p.lo, hi: p.hi }] : []);
    for (const { level, lo, hi } of intervals) {
      const band = bands.get(level) ?? { level, points: [] };
      band.points.push([p.ds, lo, hi]);
      bands.set(level, band);
    }
  }
  return {
    name,
    color,
    points: [[origin.ds, origin.y], ...points.map((p): Point => [p.ds, p.yhat])],
    bands: [...bands.values()].sort((a, b) => a.level - b.level),
  };
}

/** Only CPI is projected: the forecast is built from CPI division
 * contributions, which say nothing about CPIH's owner-occupier housing costs. */
export function headlineSpec(): ChartSpec {
  return {
    kind: "lines",
    unit: "rate",
    shape: "line",
    series: registry.headline.map((source) => ({
      name: source.name,
      color: source.unique_id === "GB.CPI" ? HEADLINE_COLOR : { light: "#898781", dark: "#898781" },
      points: toPoints(seriesFor(source.unique_id)),
    })),
    projection: hasForecast() ? projectionOf("GB.CPI", forecast.totalUniqueId, "CPI (projected)", HEADLINE_COLOR) : null,
  };
}

/** Sub-categories start and stop at different times, so every member is put on
 * the union of dates with 0 where it has no observation; ECharts would
 * otherwise tear a gap through the stack. Right for shares and contributions,
 * never for a rate, where "no data" and "0%" differ. */
function stackSpec(children: ChildSeries[], unit: "ppt" | "weight", axisName: string): ChartSpec {
  const byChild = children.map((c) => new Map(seriesFor(c.uniqueId).map((p) => [p.ds, p.y])));
  const dates = [...new Set(byChild.flatMap((m) => [...m.keys()]))].sort();
  const lastActual = dates[dates.length - 1];
  const projections = children.map((c) => notYetPublished(forecastFor(c.uniqueId), lastActual));
  const projected = projections.find((points) => points.length > 0);
  return {
    kind: "stack",
    unit,
    axisName,
    dates,
    members: children.map((child, i) => {
      const values = dates.map((ds) => byChild[i].get(ds) ?? 0);
      return {
        name: child.name,
        color: siblingColor(children, i),
        href: pageFor(child.coicop),
        values,
        projected: projections[i].length > 0 ? [values[values.length - 1], ...projections[i].map((p) => p.yhat)] : null,
      };
    }),
    projectedDates: projected ? [lastActual, ...projected.map((p) => p.ds)] : [],
  };
}

export const contributorsSpec = () => stackSpec(topLevelContributionChildren(), "ppt", "Percentage points");
export const divisionWeightsSpec = () => stackSpec(topLevelWeightChildren(), "weight", "Basket weight (‰)");
export const childWeightsSpec = (parent: string) => stackSpec(childWeightSeriesOf(parent), "weight", "Basket weight (‰)");

export function childRatesSpec(parent: string): ChartSpec {
  const children = childRateSeriesOf(parent);
  return {
    kind: "lines",
    unit: "rate",
    axisName: "12-month rate",
    shape: "line",
    series: children.map(
      (child, i): LineSeries => ({
        name: child.name,
        color: siblingColor(children, i),
        points: toPoints(seriesFor(child.uniqueId)),
        href: pageFor(child.coicop),
      }),
    ),
    projection: null,
  };
}

function singleSpec(
  source: SeriesSource,
  look: Pick<Extract<ChartSpec, { kind: "lines" }>, "unit" | "axisName" | "shape">,
  projected = false,
): ChartSpec {
  const color = themed((mode) => subdivisionColor(source.coicop as string, mode));
  return {
    kind: "lines",
    ...look,
    series: [{ name: source.division_name ?? source.name, color, points: toPoints(seriesFor(source.unique_id)) }],
    projection: projected ? projectionOf(source.unique_id, source.unique_id, "Projected", color) : null,
  };
}

const WEIGHT_LOOK = { unit: "weight", axisName: "Basket weight (‰)", shape: "step" } as const;

export const divisionContributionSpec = (coicop: string) =>
  singleSpec(
    divisionByCoicop(coicop) as SeriesSource,
    { unit: "ppt", axisName: "Contribution to CPI (ppt)", shape: "area" },
    true,
  );
export const divisionWeightSpec = (coicop: string) => singleSpec(weightByCoicop(coicop) as SeriesSource, WEIGHT_LOOK);
export const subdivisionRateSpec = (coicop: string) =>
  singleSpec(subdivisionByCoicop(coicop) as SeriesSource, { unit: "rate", axisName: "12-month rate", shape: "area" });
export const subdivisionWeightSpec = (coicop: string) =>
  singleSpec(subdivisionWeightByCoicop(coicop) as SeriesSource, WEIGHT_LOOK);

/** One node and, recursively, every sub-category ONS publishes a weight for. */
function treemapNode(children: ChildSeries[], i: number): TreemapNode {
  const { coicop, name, uniqueId } = children[i];
  const points = seriesFor(uniqueId);
  const kids = childWeightSeriesOf(coicop);
  return {
    name,
    // Rounded here so the chart's built-in "{c}‰" label needs no formatter.
    value: Math.round(points[points.length - 1].y * 10) / 10,
    href: pageFor(coicop),
    color: siblingColor(children, i),
    children: kids.length > 0 ? kids.map((_, k) => treemapNode(kids, k)) : undefined,
  };
}

export function basketSpec(): ChartSpec {
  const divisions = topLevelWeightChildren();
  return { kind: "treemap", nodes: divisions.map((_, i) => treemapNode(divisions, i)) };
}
