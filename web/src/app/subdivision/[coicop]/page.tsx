import type { CSSProperties } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChartSection, StatTile, SubcategoryTable } from "@/components/DetailSections";
import { childRatesSpec, childWeightsSpec, subdivisionRateSpec, subdivisionWeightSpec } from "@/lib/chartSpec";
import { coicopFromSlug, coicopSlug } from "@/lib/coicopPath";
import { subdivisionColor } from "@/lib/colors";
import {
  categoriesSorted,
  categoriesUnder,
  categoryByCoicop,
  childRateSeriesOf,
  childWeightSeriesOf,
  divisionByCoicop,
  latestPointFor,
  subdivisionByCoicop,
  subdivisionWeightByCoicop,
} from "@/lib/data";
import { formatPercent, formatWeight } from "@/lib/format";

export function generateStaticParams() {
  return categoriesSorted().map((s) => {
    const coicop = s.coicop as string;
    if (coicop.includes("_")) throw new Error(`COICOP code ${coicop} contains "_", which the URL form reserves for "/"`);
    return { coicop: coicopSlug(coicop) };
  });
}

export async function generateMetadata({ params }: { params: Promise<{ coicop: string }> }) {
  const coicop = coicopFromSlug((await params).coicop);
  return { title: `${categoryByCoicop(coicop)?.division_name ?? coicop} — Inflation Radar (UK)` };
}

export default async function SubdivisionPage({ params }: { params: Promise<{ coicop: string }> }) {
  const coicop = coicopFromSlug((await params).coicop);
  const category = categoryByCoicop(coicop);
  if (!category) notFound();
  const rate = subdivisionByCoicop(coicop);
  const weight = subdivisionWeightByCoicop(coicop);

  const parentCoicop = category.parent_coicop as string;
  const parentDivision = divisionByCoicop(parentCoicop);
  const parentName = (parentDivision ?? categoryByCoicop(parentCoicop))?.division_name;
  const parentHref = parentDivision ? `/division/${parentCoicop}` : `/subdivision/${coicopSlug(parentCoicop)}`;

  const color = subdivisionColor(coicop);
  const children = categoriesUnder(coicop);
  const childRates = childRateSeriesOf(coicop);
  const childWeights = childWeightSeriesOf(coicop);

  return (
    <>
      <section className="page-header">
        <span className="pill" style={{ "--accent": color } as CSSProperties}>
          COICOP {coicop}
        </span>
        <h1>{category.division_name}</h1>
        <p className="lede">
          A sub-category within <Link href={parentHref}>{parentName}</Link>.{" "}
          {rate ? (
            <>
              This is the sub-category&apos;s own 12-month rate of change — a different thing from
              the ppt contribution shown on the top-level division pages, since ONS only publishes
              that contribution measure at the 2-digit division level.
            </>
          ) : (
            <>ONS publishes a basket weight for this sub-category but no 12-month rate of its own.</>
          )}
        </p>
      </section>

      <div className="stat-row">
        {rate && (
          <StatTile
            label="12-month rate"
            point={latestPointFor(rate.unique_id)}
            format={formatPercent}
            source={rate}
          />
        )}
        {weight && (
          <StatTile
            label="Basket weight"
            point={latestPointFor(weight.unique_id)}
            format={formatWeight}
            source={weight}
          />
        )}
      </div>

      {rate && <ChartSection heading="12-month rate" spec={subdivisionRateSpec(coicop)} height="360px" />}

      {weight && (
        <ChartSection heading="Basket weight over time" spec={subdivisionWeightSpec(coicop)} height="320px" />
      )}

      {childWeights.length > 0 && (
        <ChartSection
          heading="Basket weight by sub-category"
          lede={
            <>
              {category.division_name}&apos;s basket weight, broken down further — additive, so
              this stacks validly (unlike rates, below).
            </>
          }
          spec={childWeightsSpec(coicop)}
          height="320px"
        />
      )}

      {childRates.length > 0 && (
        <ChartSection
          heading="Sub-category 12-month rates"
          lede="Each sub-category's own rate of change, compared side by side rather than stacked —
            see the division page for why."
          spec={childRatesSpec(coicop)}
          height="320px"
        />
      )}

      {children.length > 0 && <SubcategoryTable rows={children} showCoicopColumn={false} />}

      <nav className="division-pager">
        <Link href={parentHref}>&larr; Back to {parentName}</Link>
        <Link href="/contributors">All divisions</Link>
      </nav>
    </>
  );
}
