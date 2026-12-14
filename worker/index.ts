/**
 * Cloudflare Worker for heybible.org.
 *
 * The site is static assets. wrangler.jsonc routes only /video/* and /ingest/*
 * here (run_worker_first), so every other path is served by the asset layer
 * as before. The Worker answers Range requests for the videos, and passes the
 * site's analytics on to PostHog.
 */
import { isIngestPath, proxyToPostHog, type WaitUntil } from './posthog';
import { withRangeSupport } from './range';

interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
}

export default {
  async fetch(request: Request, env: Env, ctx: WaitUntil): Promise<Response> {
    if (isIngestPath(new URL(request.url).pathname)) return proxyToPostHog(request, ctx);

    // Fetch the whole file; a Range header passed through would be ignored
    // anyway. Always with GET, so a HEAD request can be told the size too.
    return withRangeSupport(request, await env.ASSETS.fetch(new Request(request.url)));
  },
};
