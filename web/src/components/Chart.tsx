"use client";

import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ECElementEvent, ECharts } from "echarts";
import { chartOption, timeSpan, type ChartMode, type ChartSpec } from "@/lib/charts";
import { stackMemberAt } from "@/lib/stackHit";

// ECharts renders to a canvas sized off the container, so it's kept out of
// the server-rendered bundle — this also means reading the browser's
// color-scheme preference below carries no hydration-mismatch risk.
const ReactECharts = dynamic(() => import("echarts-for-react"), { ssr: false });

// A year expressed in ms rather than calendar arithmetic — close enough
// for a "last N years" preset (leap years wash out over any real range)
// and avoids pulling in a date library for one multiplication.
const YEAR_MS = 365.25 * 24 * 60 * 60 * 1000;

const RANGE_PRESETS: { label: string; years: number | "all" }[] = [
  { label: "1Y", years: 1 },
  { label: "5Y", years: 5 },
  { label: "10Y", years: 10 },
  { label: "All", years: "all" },
];
const DEFAULT_RANGE = "All";

function currentMode(): ChartMode {
  if (typeof window === "undefined") return "dark";
  return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
}

/** Any chart on the site. `spec` comes from `lib/chartSpec.ts`, on the server. */
export function Chart({ spec, height = "440px" }: { spec: ChartSpec; height?: string }) {
  const router = useRouter();
  const [mode, setMode] = useState<ChartMode>(currentMode);
  const [activeRange, setActiveRange] = useState(DEFAULT_RANGE);
  const unbindZrClick = useRef<(() => void) | null>(null);
  const instanceRef = useRef<ECharts | null>(null);

  useEffect(() => {
    const query = window.matchMedia("(prefers-color-scheme: light)");
    const onChange = () => setMode(query.matches ? "light" : "dark");
    onChange();
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);

  useEffect(() => () => unbindZrClick.current?.(), []);

  // Memoized so a re-render that has nothing to do with the chart's data —
  // clicking a range-preset button changes only `activeRange` state — doesn't
  // hand ReactECharts a new `option` object. With `notMerge` (below), any new
  // `option` reference makes it re-apply the whole option, which resets the
  // dataZoom set by `applyRange` in the same tick it takes effect.
  const option = useMemo(() => chartOption(spec, mode), [spec, mode]);
  const drillable = spec.kind !== "lines" || spec.series.some((line) => line.href);

  function applyRange(years: number | "all") {
    const instance = instanceRef.current;
    if (!instance) return;
    if (spec.kind === "treemap") return;
    if (years === "all") {
      instance.dispatchAction({ type: "dataZoom", start: 0, end: 100 });
      return;
    }
    // Counted back from the last published month, so "1Y" is a year of data plus any projection.
    const { first, lastActual, last } = timeSpan(spec);
    instance.dispatchAction({
      type: "dataZoom",
      startValue: Math.max(Date.parse(first), Date.parse(lastActual) - years * YEAR_MS),
      endValue: Date.parse(last),
    });
  }

  return (
    <>
      {spec.kind !== "treemap" && (
        <div className="chart-range-controls" role="group" aria-label="Time range">
          {RANGE_PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              className={preset.label === activeRange ? "range-btn active" : "range-btn"}
              onClick={() => {
                setActiveRange(preset.label);
                applyRange(preset.years);
              }}
            >
              {preset.label}
            </button>
          ))}
        </div>
      )}
      <ReactECharts
        option={option}
        style={{ width: "100%", height, cursor: drillable ? "pointer" : undefined }}
        notMerge
        lazyUpdate
        onChartReady={(instance: ECharts) => {
          instanceRef.current = instance;
          // React (dev Strict Mode, and any future remount) can call this more
          // than once for the same <Chart>; always unbind the previous
          // instance's listener before binding the newly-ready one, or a
          // dev-mode double-mount silently attaches to an instance that gets
          // disposed immediately after, leaving the live chart unclickable.
          unbindZrClick.current?.();
          unbindZrClick.current = null;
          if (spec.kind !== "stack") return;

          // The filled bands of a stack fire no click event of their own, so
          // read the raw click and work out which band it landed in.
          const dates = [...spec.dates, ...spec.projectedDates.slice(1)];
          const values = spec.members.map((m) => [...m.values, ...(m.projected?.slice(1) ?? [])]);
          const zr = instance.getZr();
          const onZrClick = (event: { offsetX: number; offsetY: number }) => {
            const pixel = [event.offsetX, event.offsetY];
            if (!instance.containPixel({ gridIndex: 0 }, pixel)) return;
            const [time, value] = instance.convertFromPixel({ xAxisIndex: 0, yAxisIndex: 0 }, pixel) as [number, number];
            const hit = stackMemberAt(dates, values, time, value);
            if (hit !== null) router.push(spec.members[hit].href);
          };
          zr.on("click", onZrClick);
          unbindZrClick.current = () => zr.off("click", onZrClick);
        }}
        onEvents={{
          click: (event: ECElementEvent) => {
            if (spec.kind === "treemap") {
              // A node with children zooms into them in place (ECharts' own
              // nodeClick); a leaf has nowhere deeper to go, so open its page.
              const node = event.data as { href?: string; children?: unknown[] } | undefined;
              if (node?.href && !node.children?.length) router.push(node.href);
            } else if (spec.kind === "lines") {
              const href = spec.series.find((line) => line.name === event.seriesName)?.href;
              if (href) router.push(href);
            }
          },
        }}
      />
    </>
  );
}
