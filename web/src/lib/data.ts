import "server-only";
import provenanceData from "@/data/provenance.json";
import registryData from "@/data/registry.json";
import seriesData from "@/data/series.json";
import metaData from "@/data/meta.json";
import forecastData from "@/data/forecast.json";
import { changeOverMonth } from "./change";
import { formatDay, formatMonth, formatPeriod } from "./format";
import type {
  ForecastExport,
  ForecastPoint,
  Meta,
  ProvenanceRecord,
  Registry,
  SeriesPoint,
  SeriesSource,
} from "./types";

export const registry = registryData as Registry;
const provenance = provenanceData as ProvenanceRecord[];
export const meta = metaData as Meta;
export const forecast = forecastData as ForecastExport;

/** Whether a forecast has been published; if not, `forecast` is the empty
 * placeholder `export_forecast()` writes. */
export function hasForecast(): boolean {
  return forecast.points.length > 0;
}

/** When the published forecast was made and what it had seen, for captions. */
export function forecastIssued(): string {
  return `issued ${formatDay(forecast.generatedAt as string)} from data to ${formatMonth(forecast.forecastOrigin as string)}`;
}

/** A single series' forecast points, sorted by date — either one of the 12
 * divisions (only present when covered by that run, see
 * `forecast.coverage`) or the reconciled total (`forecast.totalUniqueId`).
 */
export function forecastFor(uniqueId: string): ForecastPoint[] {
  return forecast.points
    .filter((row) => row.unique_id === uniqueId)
    .sort((a, b) => a.ds.localeCompare(b.ds));
}

const seriesById = Map.groupBy(seriesData as SeriesPoint[], (row) => row.unique_id);
for (const points of seriesById.values()) points.sort((a, b) => a.ds.localeCompare(b.ds));

/** A series' observations, oldest first; empty if the latest vintage has none. */
export function seriesFor(uniqueId: string): SeriesPoint[] {
  return seriesById.get(uniqueId) ?? [];
}

export function latestPointFor(uniqueId: string): SeriesPoint | undefined {
  const points = seriesFor(uniqueId);
  return points[points.length - 1];
}

function sortByCoicop<T extends { coicop: string | null }>(items: T[]): T[] {
  return [...items].sort((a, b) => (a.coicop ?? "").localeCompare(b.coicop ?? ""));
}

export function divisionsSorted(): SeriesSource[] {
  return sortByCoicop(registry.divisions);
}

export function weightsSorted(): SeriesSource[] {
  return sortByCoicop(registry.weights);
}

export function divisionByCoicop(coicop: string): SeriesSource | undefined {
  return registry.divisions.find((d) => d.coicop === coicop);
}

export function weightByCoicop(coicop: string): SeriesSource | undefined {
  return registry.weights.find((w) => w.coicop === coicop);
}

export function subdivisionsSorted(): SeriesSource[] {
  return sortByCoicop(registry.subdivisions);
}

export function subdivisionWeightsSorted(): SeriesSource[] {
  return sortByCoicop(registry.subdivisionWeights);
}

export function subdivisionWeightByCoicop(coicop: string): SeriesSource | undefined {
  return registry.subdivisionWeights.find((w) => w.coicop === coicop);
}

/** Every category below division level, once each, as its 12-month rate series
 * — or its basket weight, for the few ONS publishes no rate for. */
export function categoriesSorted(): SeriesSource[] {
  const rated = new Set(registry.subdivisions.map((s) => s.coicop));
  return sortByCoicop([...registry.subdivisions, ...registry.subdivisionWeights.filter((w) => !rated.has(w.coicop))]);
}

export function categoryByCoicop(coicop: string): SeriesSource | undefined {
  return categoriesSorted().find((s) => s.coicop === coicop);
}

/** The categories one level down: a group's classes, a class's subclasses. */
export function categoriesUnder(parentCoicop: string): SeriesSource[] {
  return categoriesSorted().filter((s) => s.parent_coicop === parentCoicop);
}

export function subdivisionByCoicop(coicop: string): SeriesSource | undefined {
  return registry.subdivisions.find((s) => s.coicop === coicop);
}

export interface ChildSeries {
  coicop: string;
  name: string;
  uniqueId: string;
}

function toChildSeries(s: SeriesSource): ChildSeries {
  return { coicop: s.coicop as string, name: s.division_name ?? s.name, uniqueId: s.unique_id };
}

/** The 12 divisions, as drillable children of the "all items" root — their
 * own ppt contribution to headline CPI (the series the top-level
 * contributors chart stacks).
 */
export function topLevelContributionChildren(): ChildSeries[] {
  return divisionsSorted()
    .filter((d) => d.coicop !== null)
    .map(toChildSeries);
}

/** The 12 divisions' own basket weights, as drillable children of the "all
 * items" root — stacks validly (weights are additive shares of one total),
 * unlike rates.
 */
export function topLevelWeightChildren(): ChildSeries[] {
  return weightsSorted()
    .filter((w) => w.coicop !== null)
    .map(toChildSeries);
}

/** A division or subdivision's direct sub-categories' own 12-month rates —
 * NOT additive (each is an independent rate of change, not a
 * pre-weighted contribution), so these are compared as separate lines,
 * never stacked.
 */
export function childRateSeriesOf(parentCoicop: string): ChildSeries[] {
  return subdivisionsSorted()
    .filter((s) => s.parent_coicop === parentCoicop)
    .map(toChildSeries);
}

/** A division or subdivision's direct sub-categories' own basket weights —
 * additive, so these stack validly.
 */
export function childWeightSeriesOf(parentCoicop: string): ChildSeries[] {
  return subdivisionWeightsSorted()
    .filter((w) => w.parent_coicop === parentCoicop)
    .map(toChildSeries);
}

export interface Stat {
  name: string;
  value: number;
  /** The latest reading's period, formatted for its cadence. */
  period: string;
  sourceUrl: string;
  nextRelease: string | null;
  changeOverMonth: number | null;
}

/** The latest reading of a registry series, or undefined when this vintage has
 * no data for it (a Bank of England outage skips those series for the day). */
function statFor(sources: SeriesSource[], uniqueId: string): Stat | undefined {
  const source = sources.find((s) => s.unique_id === uniqueId);
  if (!source) throw new Error(`${uniqueId} is not in the registry`);
  const points = seriesFor(uniqueId);
  if (points.length === 0) return undefined;
  const latest = points[points.length - 1];
  const nextRelease = provenance.find((row) => row.unique_id === uniqueId)?.next_release_date;
  return {
    name: source.name,
    value: latest.y,
    period: formatPeriod(latest.ds, source.cadence),
    sourceUrl: source.source_url,
    nextRelease: nextRelease ? formatDay(nextRelease) : null,
    changeOverMonth: changeOverMonth(points),
  };
}

const isStat = (stat: Stat | undefined): stat is Stat => stat !== undefined;

export const cpiStat = () => statFor(registry.headline, "GB.CPI") as Stat;

/** CPI, CPIH and RPI. RPI is a legacy measure still used for rail fares, some
 * student loans and index-linked gilts; it runs structurally above CPI. */
export const inflationStats = () =>
  [...registry.headline.map((s) => statFor(registry.headline, s.unique_id)), statFor(registry.context, "GB.RPI")].filter(isStat);

/** Real regular pay growth: ONS's own calculation, not nominal pay minus CPI. */
export const realPayStat = () => statFor(registry.context, "GB.WAGE.REAL");

export const bankRateStat = () => statFor(registry.boe, "GB.BOE.RATE");

/** The Bank's zero-coupon 10-year inflation curve. Index-linked gilts pay RPI,
 * so this is RPI inflation plus a risk premium: not comparable with the 2% CPI target. */
export const breakevenStat = () => statFor(registry.boe, "GB.BOE.BREAKEVEN10Y");

export interface WeightRow {
  coicop: string;
  divisionName: string;
  weightPerMille: number;
  cdid: string;
  sourceUrl: string;
}

/** Each division's most recent basket-weight observation. Weight series
 * live in the same fetched `series` data as everything else
 * (registry.weights, unique_ids GB.W01..GB.W12) — nothing extra to load.
 */
export function latestWeights(): WeightRow[] {
  return weightsSorted()
    .map((source) => {
      const latest = latestPointFor(source.unique_id);
      if (!latest || !source.coicop || !source.division_name) return null;
      return {
        coicop: source.coicop,
        divisionName: source.division_name,
        weightPerMille: latest.y,
        cdid: source.cdid,
        sourceUrl: source.source_url,
      };
    })
    .filter((w): w is WeightRow => w !== null);
}
