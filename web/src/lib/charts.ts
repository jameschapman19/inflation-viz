import type { EChartsOption, SeriesOption } from "echarts";
import { CHART_SURFACE, GRIDLINE, MUTED_TEXT, type DivisionColor } from "./colors";
import { formatPercent, formatPeriod, formatPpt, formatWeight } from "./format";

/**
 * Turns a `ChartSpec` into an ECharts option. This half runs in the browser, so
 * it must not import `data.ts`: that would ship every series on the site to
 * every page. `chartSpec.ts` picks out what one chart needs, on the server.
 */

export type ChartMode = "light" | "dark";
export type Unit = "rate" | "ppt" | "weight";
export type Point = [ds: string, y: number];

export interface LineSeries {
  name: string;
  color: DivisionColor;
  points: Point[];
  /** Page a click on the line opens. */
  href?: string;
}

/** A forecast as issued: `points` starts with the observation at its origin. */
export interface Projection {
  name: string;
  color: DivisionColor;
  points: Point[];
  /** Prediction intervals, narrowest first. */
  bands: { level: number; points: [ds: string, lo: number, hi: number][] }[];
}

export interface StackMember {
  name: string;
  color: DivisionColor;
  href: string;
  /** One value per entry of the spec's `dates`. */
  values: number[];
  /** One value per entry of `projectedDates`, or null if this member is not projected. */
  projected: number[] | null;
}

export interface TreemapNode {
  name: string;
  value: number;
  href: string;
  color: DivisionColor;
  children?: TreemapNode[];
}

export type ChartSpec =
  | {
      /** Independent series on one axis. Rates belong here: they do not add up, so never stack them. */
      kind: "lines";
      unit: Unit;
      axisName?: string;
      /** "area" fills to zero; "step" is for annual weights that hold between rebasings. */
      shape: "line" | "area" | "step";
      series: LineSeries[];
      projection: Projection | null;
    }
  | {
      /** Additive series only: contributions, which ONS pre-weights to sum to the headline, and basket weights. */
      kind: "stack";
      unit: Unit;
      axisName: string;
      dates: string[];
      members: StackMember[];
      /** Last actual month, then each projected month after it. Empty when nothing is projected. */
      projectedDates: string[];
    }
  | { kind: "treemap"; nodes: TreemapNode[] };

const UNITS: Record<Unit, { axis: string; format: (value: number) => string; cadence: string }> = {
  rate: { axis: "{value}%", format: formatPercent, cadence: "monthly" },
  ppt: { axis: "{value}", format: formatPpt, cadence: "monthly" },
  weight: { axis: "{value}", format: formatWeight, cadence: "annual" },
};

const FONT_FAMILY = "system-ui, -apple-system, 'Segoe UI', sans-serif";

// A forecast series is drawn at reduced opacity in addition to being
// dashed — distinguishing "actual" from "projected" by dash pattern
// alone is easy to miss at a glance; muting the color too is the
// standard way to read uncertain/projected data as visually secondary.
const FORECAST_OPACITY = 0.55;

// Marks a stack's forecast series for the tooltip: they share their real
// counterpart's name, so that the two share one legend entry.
const FORECAST_ID_SUFFIX = "-forecast";

interface TooltipParam {
  seriesName?: string;
  seriesId?: string;
  marker?: string;
  value?: [string, number];
}

/** Renders the period and every series' value in the chart's own unit;
 * ECharts' default prints the raw date and unrounded numbers. */
function axisTooltipFormatter(unit: Unit) {
  const { format, cadence } = UNITS[unit];
  return (raw: unknown): string => {
    const params = (Array.isArray(raw) ? raw : [raw]) as TooltipParam[];
    // Interval bands hold widths, not values, so they stay out of the tooltip.
    const visible = params.filter((p) => typeof p.value?.[1] === "number" && !p.seriesId?.startsWith("__"));
    if (visible.length === 0) return "";
    const header = formatPeriod((visible[0].value as [string, number])[0], cadence);
    const rows = visible
      .map((p) => {
        const value = (p.value as [string, number])[1];
        const isForecast = typeof p.seriesId === "string" && p.seriesId.endsWith(FORECAST_ID_SUFFIX);
        const label = isForecast ? `${p.seriesName} (projected)` : p.seriesName;
        return `<div>${p.marker ?? ""}${label}: <b>${format(value)}</b></div>`;
      })
      .join("");
    return `<div style="font-weight:600;margin-bottom:2px;">${header}</div>${rows}`;
  };
}

function baseOption(mode: ChartMode, unit: Unit, axisName?: string): EChartsOption {
  const textColor = mode === "dark" ? "#ffffff" : "#0b0b0b";
  const muted = MUTED_TEXT[mode];
  const grid = GRIDLINE[mode];
  return {
    backgroundColor: CHART_SURFACE[mode],
    textStyle: { fontFamily: FONT_FAMILY, color: textColor },
    tooltip: {
      trigger: "axis",
      backgroundColor: mode === "dark" ? "#202020" : "#ffffff",
      borderColor: grid,
      textStyle: { color: textColor, fontFamily: FONT_FAMILY },
      axisPointer: { type: "cross", label: { backgroundColor: mode === "dark" ? "#202020" : "#ffffff" } },
      formatter: axisTooltipFormatter(unit),
    },
    // "scroll" keeps the legend to a single row (paging with </> controls
    // once it overflows) instead of wrapping onto a second line — a
    // wrapped legend's height varies with how many children a chart has,
    // which pushed a second row into the fixed grid.top below on charts
    // with 8+ series (e.g. Food's 9-way sub-category breakdown).
    legend: {
      type: "scroll",
      top: 0,
      left: 0,
      icon: "circle",
      itemWidth: 8,
      itemHeight: 8,
      textStyle: { color: muted, fontFamily: FONT_FAMILY, fontSize: 12 },
      pageIconColor: muted,
      pageIconInactiveColor: grid,
      pageTextStyle: { color: muted, fontFamily: FONT_FAMILY, fontSize: 11 },
    },
    grid: { left: 48, right: 24, top: 40, bottom: 56, containLabel: true },
    xAxis: {
      type: "time",
      axisLine: { lineStyle: { color: muted } },
      axisLabel: { color: muted },
      splitLine: { show: false },
    },
    // "inside" gives scroll-wheel/pinch/drag zoom directly on the plot with
    // no visible chrome; the "slider" below it is the discoverable control —
    // most of this site's history is decades of monthly data, so a reader
    // who wants "just the last year or two" needs both a quick gesture and
    // something to actually see and drag. The treemap has no
    // time axis and builds its own option.
    dataZoom: [
      { type: "inside", xAxisIndex: 0 },
      {
        type: "slider",
        xAxisIndex: 0,
        height: 18,
        bottom: 6,
        borderColor: grid,
        backgroundColor: "transparent",
        fillerColor: mode === "dark" ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.05)",
        handleStyle: { color: muted, borderColor: muted },
        moveHandleStyle: { color: muted },
        textStyle: { color: muted, fontFamily: FONT_FAMILY, fontSize: 10 },
        dataBackground: { lineStyle: { color: grid }, areaStyle: { color: grid, opacity: 0.4 } },
        selectedDataBackground: { lineStyle: { color: muted }, areaStyle: { color: muted, opacity: 0.25 } },
      },
    ],
    yAxis: {
      type: "value",
      name: axisName,
      nameGap: 44,
      nameLocation: "middle",
      axisLabel: { color: muted, formatter: UNITS[unit].axis },
      axisLine: { show: false },
      splitLine: { lineStyle: { color: grid } },
    },
  };
}

/** Prediction intervals as nested shaded bands: for each level an invisible
 * lower-bound series with an area-only `hi - lo` series stacked on it, so the
 * fill spans exactly [lo, hi]. That needs stackStrategy "all": the default only
 * stacks values of the same sign, so a negative `lo` would be ignored. Each level has its own stack id so they do not
 * sum, and wider levels are fainter, the usual fan-chart convention. */
function bandSeries({ points, bands, color }: Projection, mode: ChartMode): SeriesOption[] {
  const [origin] = points;
  return bands.flatMap(({ level, points: interval }, i): SeriesOption[] => {
    const opacity = bands.length > 1 ? 0.3 - (0.2 * i) / (bands.length - 1) : 0.2;
    const shared = {
      type: "line" as const,
      stack: `band-${level}`,
      stackStrategy: "all" as const,
      showSymbol: false,
      silent: true,
      tooltip: { show: false },
      lineStyle: { opacity: 0 },
    };
    return [
      {
        ...shared,
        id: `__band-lower-${level}`,
        name: `__band-lower-${level}`,
        data: [origin, ...interval.map(([ds, lo]): Point => [ds, lo])],
        areaStyle: { opacity: 0 },
      },
      {
        ...shared,
        id: `__band-${level}`,
        name: `${level}% interval`,
        data: [[origin[0], 0], ...interval.map(([ds, lo, hi]): Point => [ds, hi - lo])],
        areaStyle: { color: color[mode], opacity },
        itemStyle: { color: color[mode], opacity },
      },
    ];
  });
}

function linesOption(spec: Extract<ChartSpec, { kind: "lines" }>, mode: ChartMode): EChartsOption {
  const base = baseOption(mode, spec.unit, spec.axisName);
  const series: SeriesOption[] = spec.series.map(({ name, color, points, href }) => ({
    type: "line",
    name,
    data: points,
    showSymbol: spec.shape === "step",
    symbolSize: 6,
    step: spec.shape === "step" ? "end" : undefined,
    lineStyle: { width: spec.series.length > 2 ? 1.5 : 2, color: color[mode] },
    itemStyle: { color: color[mode] },
    areaStyle: spec.shape === "area" ? { color: color[mode], opacity: 0.85 } : undefined,
    emphasis: href ? { focus: "series", lineStyle: { width: 3 } } : undefined,
  }));

  if (spec.projection) {
    const { name, color, points } = spec.projection;
    series.push(
      {
        type: "line",
        name,
        data: points,
        showSymbol: false,
        z: 4,
        lineStyle: { width: 2, color: color[mode], type: "dashed", opacity: FORECAST_OPACITY },
        itemStyle: { color: color[mode], opacity: FORECAST_OPACITY },
      },
      ...bandSeries(spec.projection, mode),
    );
  }

  return {
    ...base,
    legend: {
      ...base.legend,
      // A lone series is named by the chart's own heading.
      show: series.length > 1,
      data: series.map((s) => s.name as string).filter((name) => !name.startsWith("__")),
    },
    series,
  };
}

function stackOption(spec: Extract<ChartSpec, { kind: "stack" }>, mode: ChartMode): EChartsOption {
  const zip = (dates: string[], values: number[]) => dates.map((ds, i): Point => [ds, values[i]]);
  return {
    ...baseOption(mode, spec.unit, spec.axisName),
    series: [
      ...spec.members.map(
        ({ name, color, values }): SeriesOption => ({
          type: "line",
          name,
          data: zip(spec.dates, values),
          stack: "actual",
          showSymbol: false,
          lineStyle: { width: 0.5, color: color[mode] },
          itemStyle: { color: color[mode] },
          areaStyle: { color: color[mode], opacity: 1 },
          emphasis: { focus: "series" },
        }),
      ),
      // Its own stack id: both start at the last actual month, and ECharts
      // sums everything that shares a stack at a date.
      ...spec.members.flatMap(({ name, color, projected }, i): SeriesOption[] =>
        projected
          ? [
              {
                type: "line",
                id: `${i}${FORECAST_ID_SUFFIX}`,
                name,
                data: zip(spec.projectedDates, projected),
                stack: "projected",
                showSymbol: false,
                lineStyle: { width: 0.5, color: color[mode], type: "dashed", opacity: FORECAST_OPACITY },
                itemStyle: { color: color[mode], opacity: FORECAST_OPACITY },
                areaStyle: { color: color[mode], opacity: 0.35 },
                emphasis: { focus: "series" },
              },
            ]
          : [],
      ),
    ],
  };
}

function treemapOption(nodes: TreemapNode[], mode: ChartMode): EChartsOption {
  const textColor = mode === "dark" ? "#ffffff" : "#0b0b0b";
  const muted = MUTED_TEXT[mode];
  const accent = mode === "dark" ? "#6fa8ec" : "#2a78d6";
  const colored = ({ color, children, ...node }: TreemapNode): object => ({
    ...node,
    itemStyle: { color: color[mode] },
    children: children?.map(colored),
  });

  return {
    backgroundColor: CHART_SURFACE[mode],
    textStyle: { fontFamily: FONT_FAMILY, color: textColor },
    tooltip: {
      // enterable + a real <a> in the formatter: hovering any node — leaf
      // or a zoomed-in parent — offers a link to that node's own page,
      // without adding a second permanent click target on the tile
      // itself (which stays devoted to zooming, in vs. out).
      enterable: true,
      confine: true,
      backgroundColor: mode === "dark" ? "#202020" : "#ffffff",
      borderColor: GRIDLINE[mode],
      textStyle: { color: textColor, fontFamily: FONT_FAMILY },
      formatter: (params) => {
        const p = params as { name: string; value: number; data?: { href?: string } };
        const href = p.data?.href;
        const link = href
          ? `<div style="margin-top:4px"><a href="${href}" style="color:${accent};font-weight:600;">View page &rarr;</a></div>`
          : "";
        return `<div>${p.name}<br/><b>${formatWeight(p.value)}</b> of the basket</div>${link}`;
      },
    },
    series: [
      {
        type: "treemap",
        name: "All items",
        roam: false,
        // Show only the top level to start — a node with children zooms
        // into them in place on click (one level deeper each time,
        // matching leafDepth); a leaf has nothing to zoom into, so the
        // click handler navigates instead — see Chart.tsx. The
        // breadcrumb (styled as plain text, not a boxed chip) is the way
        // back out — it's the only such control, so it stays even though
        // it's minimal at the root.
        leafDepth: 1,
        nodeClick: "zoomToNode",
        breadcrumb: {
          show: true,
          left: "left",
          top: 0,
          height: 20,
          itemStyle: {
            color: "transparent",
            borderWidth: 0,
            textStyle: { color: muted, fontFamily: FONT_FAMILY, fontSize: 12 },
          },
          emphasis: { itemStyle: { textStyle: { color: accent } } },
        },
        upperLabel: {
          show: true,
          height: 26,
          color: "#ffffff",
          fontFamily: FONT_FAMILY,
          fontWeight: 600,
          fontSize: 13,
          textShadowColor: "rgba(0, 0, 0, 0.45)",
          textShadowBlur: 6,
          // Needs its own plain formatter — left unset, it falls back to
          // `label`'s formatter below and prints its "{b}\n{c}‰" content
          // as a two-line header, not the single-line strip this is.
          formatter: "{b}",
        },
        label: {
          show: true,
          position: ["50%", "50%"],
          align: "center",
          verticalAlign: "middle",
          color: "#ffffff",
          fontFamily: FONT_FAMILY,
          fontSize: 14,
          fontWeight: 600,
          lineHeight: 20,
          // A soft shadow (not a hard outline) keeps this legible against
          // any tile color without the chunky "stroked text" look.
          textShadowColor: "rgba(0, 0, 0, 0.45)",
          textShadowBlur: 6,
          // Built-in tokens ({b} name, {c} value — value is pre-rounded in
          // chartSpec.ts) instead of a custom rich-text formatter: a
          // richer per-line style map didn't reliably apply here, and a
          // plain centered two-line label reads cleaner anyway.
          formatter: "{b}\n{c}‰",
        },
        itemStyle: { borderColor: CHART_SURFACE[mode], borderWidth: 2, gapWidth: 2 },
        // level 0 is the invisible root itself — without this it draws its
        // own "All items" header strip in addition to the breadcrumb below,
        // duplicating the same label two different ways.
        levels: [
          { upperLabel: { show: false } },
          {},
          { itemStyle: { gapWidth: 1 } },
          { itemStyle: { gapWidth: 1 } },
        ],
        data: nodes.map(colored),
      },
    ],
  };
}

/** Where a time chart starts, where its published data ends, and where it ends
 * including any projection. */
export function timeSpan(spec: Exclude<ChartSpec, { kind: "treemap" }>): { first: string; lastActual: string; last: string } {
  const actual = (spec.kind === "stack" ? spec.dates : spec.series.flatMap((s) => s.points.map(([ds]) => ds))).toSorted();
  const projected = spec.kind === "stack" ? spec.projectedDates : (spec.projection?.points.map(([ds]) => ds) ?? []);
  const lastActual = actual[actual.length - 1];
  return { first: actual[0], lastActual, last: [lastActual, ...projected].toSorted().at(-1) as string };
}

export function chartOption(spec: ChartSpec, mode: ChartMode): EChartsOption {
  switch (spec.kind) {
    case "lines":
      return linesOption(spec, mode);
    case "stack":
      return stackOption(spec, mode);
    case "treemap":
      return treemapOption(spec.nodes, mode);
  }
}
