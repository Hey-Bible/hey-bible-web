# Verifying hey-bible-web

heybible.org is a static Astro site. Cloudflare serves it with a Worker over static assets
(`wrangler.jsonc`). Nothing here needs Docker, a database or secrets.

## Bring it up

The repository uses npm (`package-lock.json`). Run each command with `CI` unset, because Astro
and Wrangler behave differently when they think they are running in CI:

```sh
env -u CI npm ci
env -u CI npm run build          # writes the site to dist/
env -u CI npx --yes wrangler@4 dev --ip 0.0.0.0 --port <P>
```

Wrangler is not a dependency of the project, so `npx --yes` fetches it. Open `http://<host>:<P>/` once
it prints `Ready on`.

Serve the site with `wrangler dev`, not `astro preview`. Only Wrangler applies the settings in
`wrangler.jsonc`:

- `not_found_handling: "404-page"`: an unknown path gets `dist/404.html` with status 404.
  `astro preview` does the same, so a 404 is correct under either server.
- `run_worker_first: ["/video/*", "/ingest/*"]`: `worker/index.ts` answers Range requests for the
  videos with `206 Partial Content`, and forwards `/ingest/*` to PostHog (`worker/posthog.ts`).
  `astro preview` never runs the Worker.
- A page address without a trailing slash, such as `/features`, redirects with `307` to
  `/features/`, as it does in production. `astro preview` does not redirect.

`astro preview` (`npm run preview`, port 4321) is enough when a change only touches what a page
looks like. It is also the server the Playwright tests in `tests/e2e` start.

## Checks

- `npm test` runs Vitest against `dist/`, so build first.
- `npm run test:e2e` runs Playwright. It needs a browser (`npx playwright install chromium`).

## Things to know

- Light and dark mode follow the `data-theme` attribute on `<html>`. The page sets it from
  `localStorage.theme`, which is `light`, `dark` or `system`. To force dark mode, set
  `localStorage.setItem('theme', 'dark')` and reload. Emulating `prefers-color-scheme` only
  works while the stored choice is `system`.
- `/download` sends phones to the App Store or Google Play, based on the user agent. To check
  that, give the browser context a phone `userAgent` and stub requests to `apps.apple.com` and
  `play.google.com`. Add `?stay` to the address to keep the page from redirecting.
- Fonts come from Google Fonts. If the network refuses fonts.googleapis.com, the text falls back
  to system fonts; that is not a bug in the change. If the request hangs instead, every page but
  `/download` (the only one passing `asyncFonts` to BaseLayout) stalls before it paints and its
  theme script runs late. Abort or stub those requests, as `tests/e2e/download.spec.ts` does,
  rather than report the stall as a regression.
- PostHog analytics (`src/lib/analytics.ts`) start only when the page's host is `heybible.org`, so
  nothing is sent from `localhost` or a preview URL, and posthog-js is not even downloaded there.
  That is expected, not a bug. `tests/e2e/analytics.spec.ts` shows how to see it start: it serves
  the build as `https://heybible.org` with `page.route` and answers `/ingest` itself. Don't send
  events through `wrangler dev` to the real `/ingest` proxy: they land in the live PostHog project.
  Fetching `/ingest/static/array.js` through it is harmless and shows the proxy works.
- The HTML sources in `brand/` are not served, but `npm run brand` renders them into `public/`
  (`public/img/og-*.png`, `screenshots/`, `blog/`, `favicons/`), and those files can be checked in
  the browser. `npm run brand` needs zsh and ImageMagick 7; ffmpeg is only needed for
  `npm run brand:video`.
