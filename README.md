# Radar

Two source-transparent data sites, each with its own pipeline, data vintages and
Vercel project:

| | Inflation Radar | Agriculture Radar |
| --- | --- | --- |
| Covers | UK CPI/CPIH through every COICOP category ONS publishes | Wheat, maize and rice by country, and world crop prices |
| Site | [inflation-viz.vercel.app](https://inflation-viz.vercel.app) | [agriculture-radar-omega.vercel.app](https://agriculture-radar-omega.vercel.app) |
| Code | repository root: `src/`, `web/`, `data/` | [`agriculture/`](agriculture/README.md) |

Every figure on both sites is one click from its official source. Forecasting code,
model choices, calibration and backtests live in a separate private repository; only
forecast outputs are published here. The rest of this file covers Inflation Radar and
what the two products share.

## How it works

The project is split at a JSON boundary:

- **Python pipeline** (`src/inflation_viz/`) fetches every series, stores it as an
  immutable vintage with provenance, and exports JSON to `web/src/data/`.
- **Next.js site** (`web/`) reads that JSON at build time and generates static pages.
  Vercel redeploys it whenever the pipeline commits to `main`.

| Path | What it does |
| --- | --- |
| `src/inflation_viz/ons_catalog.py` | Discovers every CPI series from the titles in ONS's bulk dataset, so new categories need no code change |
| `sources.yaml` | The few hand-picked series outside that tree: Bank of England, context series and external references |
| `src/inflation_viz/fetch.py`, `boe.py` | Fetch observations from ONS and the Bank of England |
| `src/inflation_viz/storage.py` | Writes `data/vintages/<timestamp>/` once, then points `data/latest/` at it |
| `src/inflation_viz/forecast.py`, `export.py` | Validate the published forecast and write the site's JSON |
| `src/inflation_viz/drivers.py` | Archives energy and road-fuel prices (see below) |
| `web/src/lib/data.ts` | The site's only reader of that JSON; server-only, so the full dataset never reaches the browser |
| `web/src/lib/chartSpec.ts` | Picks out what each chart draws, on the server |
| `web/src/lib/charts.ts` | Turns that into ECharts options, in the browser |

Design rules:

- **Point in time.** Vintages are write-once, so a backtest can read what was known on
  a given day.
- **Forecasts are drawn as issued.** A line chart anchors the projection where its data
  stopped and keeps it there as outturns arrive, so the two can be compared.
- **No hand-edited data.** Nothing in `web/src/data/` is typed in by hand.
- **Country-prefixed identifiers** (`GB.CP04`), so a second country is additive.

## Running it

```bash
uv sync
uv run python -m inflation_viz.refresh   # fetch -> data/, export -> web/src/data/
uv run ruff check . && uv run ruff format --check . && uv run mypy --strict && uv run pytest
```

```bash
cd web
npm ci
npm run dev     # http://localhost:3000
npm run lint && npm test && npm run build
```

## Automation

| Workflow | When | What it does |
| --- | --- | --- |
| `ci.yml`, `agriculture-ci.yml` | every push and pull request | lint, types, tests and builds for each product |
| `refresh.yml` | daily, 08:00 UTC | commits a new inflation vintage |
| `agriculture-refresh.yml` | daily, 08:00 UTC | commits new crop observations and the prices Inflation Radar compares with food CPI |
| `refresh-drivers.yml` | Tuesdays, 10:00 UTC | archives energy and fuel prices after the weekly release |

## Published forecasts

`data/forecast/` holds the published runs and the latest output. The v2 contract carries
issue time, data vintage, observation cutoff, horizon, interval levels, division coverage
and forecast points; `forecast.py` validates it and drops any other field. Legacy v1 files
are normalised on export.

## Energy and fuel archive

`data/drivers/vintages/<retrieval timestamp>/` holds `observations.parquet` and a
`manifest.json`: ONS gas, electricity and motor-fuel price indices with their basket
weights, DESNZ weekly pump prices, and Ofgem's average Direct Debit unit rates and
standing charges for Great Britain.

Each row keeps its observation date, effective end date where there is one, unit, source,
reuse terms, publication time where the source gives one, and retrieval time. Publication
dates are never reconstructed from a presumed schedule. For revision-safe use, **both the
snapshot and its retrieval time must precede the decision time**: an old publication date
does not make a newly retrieved revision historically available.

The daily refresh collects this after the main export. A source that fails is recorded in
that snapshot's manifest and left out, never copied forward. Run it alone with
`uv run python -m inflation_viz.drivers`.

## Pages built for sharing

Each has a generated share image, and any page takes `?embed=1` to hide the site chrome in
an iframe.

- **Inflation Radar**: `/replay` (drill through the basket month by month), `/stripes`,
  `/lifetime/[year]`, `/pound` (where £100 goes) and `/food` (UK food CPI against world
  crop prices, including how unstable the lag is).
- **Agriculture Radar**: a page per crop and country (`/wheat/india`) with a replay from
  1961, harvest stripes and a race of the leading producers, plus `/born/[crop]/[year]`.

## Shared code and data

- `packages/web-kit/` holds the front-end pieces both sites use. Edit it there, then run
  `node scripts/sync-web-kit.mjs` to copy it into each app's `src/kit/`; CI fails if the
  copies differ. Each Vercel project still builds from its own root.
- `packages/radar-contracts/` is the public forecast contract and brand assets, consumed as
  a pinned wheel from `vendor/`.
- `web/src/data/commodity-prices.json` is Agriculture Radar's benchmark prices, written by
  `node scripts/export-commodity-prices.mjs`; CI checks it is current.

See the [shared architecture](docs/SHARED_ARCHITECTURE.md) and the
[satellite extension roadmap](docs/SATELLITE_ROADMAP.md).

## Licence

MIT for the code. The data contains public sector information licensed under the
[Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/);
the methodology page gives the licence and source of every series.
