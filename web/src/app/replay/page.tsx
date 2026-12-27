import { EmbedCode } from "@/kit/EmbedCode";
import { ShareBar } from "@/kit/ShareBar";
import { Replay } from "@/components/Replay";
import { forecastIssued } from "@/lib/data";
import { buildReplayData, splitReplay } from "@/lib/replay";

export const metadata = { title: "Replay — Inflation Radar (UK)" };

export default function ReplayPage() {
  const { initial } = splitReplay(buildReplayData());
  return (
    <>
      <section className="page-header">
        <h1>Replay UK inflation</h1>
        <p className="lede">
          Press play, or drag through time: each bar is a division&apos;s percentage-point
          contribution to the headline 12-month CPI rate, as published by ONS, re-ranked every
          month since November 2003. Click a bar to drill into that division&apos;s sub-categories
          and keep scrubbing.
          {initial.projectedFrom !== null && (
            <>
              {" "}Past the last published month the bars fade: that is this project&apos;s own
              projection ({forecastIssued()}), not ONS data.
            </>
          )}
        </p>
      </section>
      <Replay data={initial} />
      <ShareBar title="Replay UK inflation" filename="uk-inflation-replay" />
      <EmbedCode path="/replay" height={980} title="Replay UK inflation" />
    </>
  );
}
