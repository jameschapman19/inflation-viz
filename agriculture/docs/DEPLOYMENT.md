# Deployment

Vercel's GitHub integration builds each site from this repository. Pushes to `main` release production; other branches get previews. The build reads committed observations only, so it needs no provider credentials, Python runtime or forecast code.

## Vercel project settings

| Setting | Inflation Radar | Agriculture Radar |
| --- | --- | --- |
| Project | `inflation-viz` | `agriculture-radar` |
| Root directory | `web` | `agriculture/web` |
| Framework | Next.js | Next.js |
| Install, build and output | automatic; leave overrides unset | same |
| Node.js | 24.x (CI uses 22) | same |
| Production branch | `main` | `main` |

## Outstanding: cut Agriculture Radar over to this repository

As of 27 December 2026, [agriculture-radar-omega.vercel.app](https://agriculture-radar-omega.vercel.app) still serves the old standalone `agriculture-viz` repository: its data vintage matches that repository's commits, and pages that exist only here (`/wheat`, `/born`) return 404. To finish the move:

1. In the `agriculture-radar` Vercel project, connect Git to this repository, branch `main`.
2. Set the root directory to `agriculture/web`.
3. Redeploy, then check that `/wheat/india` loads and `/data/manifest.json` shows the vintage named in `agriculture/data/latest.json` here.
4. Disable the refresh workflow in `agriculture-viz` and archive it.

Delete this section once that is done.

## Data and forecasts

- `agriculture-refresh.yml` commits new observations daily at 08:00 UTC and can be run by hand.
- Forecasts are published by the private repository's manual **Agriculture publish forecast** workflow, which opens an output-only pull request here. Merging it releases the forecast. The workflow needs the `RADAR_OPEN_PUSH_TOKEN` Actions secret there, with contents and pull-request write access to this repository.

## Manual release

From `agriculture/`, not `agriculture/web`, because the project's root directory is already set:

```sh
npx vercel link --project agriculture-radar
npx vercel deploy --prod
```

`.vercel/` is gitignored; keep credentials in the Vercel account.

After a release, check the crop selector, country values, source drawer, methodology, forecast toggle, CSV downloads and mobile layout.
