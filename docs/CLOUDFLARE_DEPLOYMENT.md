# Cloudflare Workers deployment

GlucoNest is a browser-only Next.js application. All sections are reached through
hashes on the root page, and there are no server routes or API handlers. The
Cloudflare build serves a static export through Workers Static Assets: no Node
runtime, OpenNext adapter, database, or Worker script is required. Nightscout
requests continue to be made from the browser; this setup does not bypass CORS.

## Build and validate locally

Use Node.js 24 (the same major version as CI) and the committed package lock.

```sh
npm ci
npm run typecheck
npm run lint
npm test
npm run build:worker
npm run check:worker
npm run smoke:worker
```

The build explicitly exports `out/`, disables Next's server-only image
optimizer, and generates `out/_headers` from the shared production security
policy. It verifies that the exported page and offline assets exist, validates
referenced bundles and the asset size/count limits, and deletes partial output
if a build fails. `check:worker` invokes Wrangler with `--dry-run` only: no
Cloudflare token, account access or upload should be needed. The smoke check starts a loopback-only Worker, requests its generated files, verifies response headers and missing assets, then stops it. Use
`npm run preview:worker` to preview the built site locally; it does not deploy.
The ordinary `npm run build` + `npm start` workflow remains available for
a Node host. Rebuild normally before running `npm start` after a Worker export.

## Configure the existing Worker

In Cloudflare: **Workers & Pages → gluconest → Settings → Builds** (or Build).

| Setting | Value |
| --- | --- |
| Repository | `rproctor1729/GlucoNest` |
| Production branch | `main` |
| Root directory | repository root (`/`) |
| Build command | `npm run build` (automatically exports for Workers Builds) |
| Deploy command | `npx wrangler deploy` |
| Preview command | `npx wrangler preview` |
| Node.js version | `24` (set build variable `NODE_VERSION=24` if needed) |

Use the committed Wrangler version from `package-lock.json`. Workers Builds sets `WORKERS_CI=1`; the ordinary build command detects that variable and performs the Worker export. The explicit `npm run build:worker` command is also available if a custom build environment does not set it. The configuration
in `wrangler.json` names the existing `gluconest` Worker and points to
`./out`, and includes the required empty `previews` block for the preview command used by Workers Builds. Confirm that the Cloudflare project has exactly that name before
deploying. No additional runtime bindings or secrets are required for the
current browser-only app. Do not put health data, Nightscout credentials or
API secrets in build environment variables. Only the optional public feedback
email is supported.

The January 1, 2027 failed build completed Next.js successfully, then failed during `npx wrangler preview` because the Wrangler configuration lacked a `previews` block. The repository now includes that block and a static export that Wrangler can serve.

If the dashboard currently runs OpenNext, `next-on-pages`, or another adapter,
replace those commands with the ones above. If deploying a non-production
branch, use the dashboard's supported Preview command rather than the production
deploy command. Keep automatic previews disabled if they are not desired.

After reviewing CI and configuring the Worker, publish via the existing
Cloudflare Git integration. This repository's GitHub Actions workflow does not
publish or access Cloudflare credentials.

## Post-deployment checks

- Confirm the Worker deployment references the intended merged commit.
- Open the root and direct links such as `/#my-day`, `/#devices#doctor-report`
  and `/#privacy`.
- Verify images, fonts, CSS and JS load without calls to `/_next/image`.
- Check the root response includes CSP, HSTS, nosniff, frame and permissions
  policies. Verify `/sw.js` revalidates and a missing asset returns 404.
- Verify backup/restore, offline shell reload and Nightscout connection in
  a real browser using only test data. Never clear site storage to resolve a
  deployment problem; it can contain the user's personal records.
- If the build fails, open the build log and capture the first error and the
  failing command. A GitHub CI pass does not establish that Cloudflare settings,
  credentials or deployment succeeded.

References: [Workers Static Assets](https://developers.cloudflare.com/workers/static-assets/),
[Workers Builds configuration](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/),
[static asset headers](https://developers.cloudflare.com/workers/static-assets/headers/).
