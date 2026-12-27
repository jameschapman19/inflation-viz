import { ImageResponse } from "next/og";
import { OgCard } from "@/kit/og";
import { cpiStat, seriesFor } from "@/lib/data";
import { formatDelta } from "@/lib/format";
import { notableFacts } from "@/lib/notable";
import { stripeColor } from "@/lib/stripeColor";

export const alt = "UK CPI inflation: the latest rate and the last three years, month by month";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const STRIPE_MONTHS = 36;

// Prerendered at build, and the site rebuilds whenever the data refresh
// commits new numbers, so this card always shows the latest rate. It is also
// the fallback preview for every page without its own image.
export default function Image() {
  const cpi = cpiStat();
  const all = seriesFor("GB.CPI");
  const recent = all.slice(-STRIPE_MONTHS);
  const notable = notableFacts(all)[0];
  return new ImageResponse(
    (
      <OgCard
        eyebrow={`UK inflation · ${cpi.period}`}
        hero={
          <>
            <span style={{ fontSize: 190, fontWeight: 700, lineHeight: 1 }}>{cpi.value.toFixed(1)}%</span>
            {cpi.changeOverMonth !== null && (
              <span style={{ fontSize: 38, marginLeft: 28, color: "#c3c2b7" }}>{formatDelta(cpi.changeOverMonth)} on last month</span>
            )}
          </>
        }
        subtitle={notable?.short}
        footerLeft="Last 3 years, one stripe per month · blue below the 2% target, red above"
        footerRight="Inflation Radar UK"
      >
        {recent.map((p) => (
          <div key={p.ds} style={{ flex: 1, background: stripeColor(p.y).dark }} />
        ))}
      </OgCard>
    ),
    size,
  );
}
