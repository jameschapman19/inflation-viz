import type { InflationBand } from "@/lib/bands";
import type { Stat } from "@/lib/data";
import { formatDelta, formatPercent } from "@/lib/format";

/** A homepage tile: the latest reading of one rate, its change and its source. */
export function RateTile({
  stat,
  label = stat.name,
  band,
  decimals = 1,
  signed = false,
}: {
  stat: Stat;
  label?: string;
  /** Colour signal; leave out for a rate that has no better or worse side. */
  band?: InflationBand | "rising" | "falling";
  decimals?: number;
  signed?: boolean;
}) {
  return (
    <div className={band ? `stat-tile band-${band}` : "stat-tile"}>
      <div className="stat-label">{label}</div>
      <div className="stat-value-row">
        <span className="stat-value">
          {signed && stat.value > 0 ? "+" : ""}
          {formatPercent(stat.value, decimals)}
        </span>
        {stat.changeOverMonth !== null && (
          <span className="stat-delta">{formatDelta(stat.changeOverMonth, decimals)} on the month</span>
        )}
      </div>
      <div className="stat-meta">
        {stat.period} &middot; <a href={stat.sourceUrl}>source</a>
        {stat.nextRelease && ` · next release ${stat.nextRelease}`}
      </div>
    </div>
  );
}
