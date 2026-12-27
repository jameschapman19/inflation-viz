import Link from "next/link";
import { Chart } from "@/components/Chart";
import { RateTile } from "@/components/RateTile";
import { Notable } from "@/kit/Notable";
import { bandForPay, bandForRate } from "@/lib/bands";
import { headlineSpec } from "@/lib/chartSpec";
import {
  bankRateStat,
  breakevenStat,
  forecastIssued,
  hasForecast,
  inflationStats,
  realPayStat,
  seriesFor,
} from "@/lib/data";
import { notableFacts } from "@/lib/notable";

export default function HomePage() {
  const pay = realPayStat();
  const bankRate = bankRateStat();
  const breakeven = breakevenStat();
  const notable = notableFacts(seriesFor("GB.CPI"));

  return (
    <>
      <section className="hero">
        <span className="pill">Live data</span>
        <h1>UK inflation, traced to its source</h1>
        <p className="lede">Every number on this site is one click from the official series that produced it.</p>
        <Notable items={notable.map((n) => n.text)} />

        <div className="stat-row">
          {inflationStats().map((stat) => (
            <RateTile key={stat.name} stat={stat} label={stat.name.replace(": All items", "")} band={bandForRate(stat.value)} />
          ))}
          {pay && <RateTile stat={pay} label="Pay vs prices" band={bandForPay(pay.value)} signed />}
        </div>
        <p className="muted">
          Colour bands each 12-month rate against the Bank of England&apos;s 2% target (blue below it,
          neutral near it, red above, as in the stripes), and pay against zero real growth.
        </p>
      </section>

      <section className="chart-section">
        <Chart spec={headlineSpec()} />
        {hasForecast() && (
          <p className="muted">
            Dashed line: this project&apos;s own projection, {forecastIssued()} and drawn as it was
            issued. It is not an ONS figure — see <Link href="/methodology">Methodology</Link>.
          </p>
        )}
      </section>

      {(bankRate || breakeven) && (
        <section>
          <h2>Interest rates &amp; markets</h2>
          <p className="lede">
            Bank Rate is the Bank of England&apos;s lever for bringing inflation back to target. The
            breakeven is the inflation the gilt market is pricing in, on average, over the next ten
            years. Index-linked gilts pay RPI, which runs above CPI, and the price includes a risk
            premium, so don&apos;t read it against the 2% target.
          </p>
          <div className="stat-row">
            {bankRate && <RateTile stat={bankRate} decimals={2} />}
            {breakeven && <RateTile stat={breakeven} label={`${breakeven.name} (RPI)`} decimals={2} />}
          </div>
        </section>
      )}
    </>
  );
}
