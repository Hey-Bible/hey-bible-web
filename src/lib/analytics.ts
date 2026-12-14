/**
 * PostHog web analytics for heybible.org: page views, referrers and clicks,
 * sent to the "Hey Bible" PostHog project (US cloud).
 *
 * Cookieless: posthog-js keeps nothing in cookies or browser storage, and
 * PostHog counts visitors with a daily hash it works out on its own servers.
 * Nothing identifies a visitor, so the site needs no consent banner. The
 * privacy page (src/pages/privacy.astro) says so; keep the two in step.
 *
 * Events go to heybible.org/ingest, which the Worker forwards to PostHog
 * (worker/posthog.ts), so ad blockers that block PostHog's own domains let
 * them through.
 */
import type { PostHog, PostHogConfig } from 'posthog-js';

/** The project's public key. PostHog means it to be put in pages: it can only send events. */
export const POSTHOG_KEY = 'phc_Aw3Xr2sR8jCB7BNQKX8eaazkbciVCXgvMFSkAnFX4Nj6';

/**
 * The only host that sends events. `astro dev`, `astro preview`, `wrangler dev`
 * and the Workers preview URLs (wrangler.jsonc has `preview_urls`) all serve the
 * same build from other hosts, and send nothing.
 */
export const PRODUCTION_HOST = 'heybible.org';

export const POSTHOG_CONFIG = {
  api_host: '/ingest',
  // The proxy hides PostHog's address, so links back to the app need it spelled out
  ui_host: 'https://us.posthog.com',
  defaults: '2026-08-30',
  cookieless_mode: 'always',
  // No person profiles, and identify() does nothing. Never identify a visitor here.
  person_profiles: 'never',
  // Every page load, and any later change of path
  capture_pageview: 'history_change',
  capture_pageleave: true,
  autocapture: true,
  disable_session_recording: true,
  disable_surveys: true,
  capture_heatmaps: false,
  capture_dead_clicks: false,
  // The site reads no feature flags, so skip the /flags request on every page. The project is
  // shared with the app, which may define flags. Remote config (/ingest/array/) still loads.
  advanced_disable_feature_flags: true,
} satisfies Partial<PostHogConfig>;

export function shouldCapture(hostname: string): boolean {
  return hostname === PRODUCTION_HOST;
}

type LoadPostHog = () => Promise<{ default: Pick<PostHog, 'init'> }>;

/**
 * Starts PostHog on the live site and does nothing anywhere else. posthog-js is
 * loaded only once the host is known to be production, so other hosts never
 * download it. Resolves to whether it started.
 */
export async function startAnalytics(
  hostname: string = window.location.hostname,
  load: LoadPostHog = () => import('posthog-js'),
): Promise<boolean> {
  if (!shouldCapture(hostname)) return false;
  // Ad blockers, a lost connection or a chunk gone stale after a deploy can stop
  // posthog-js loading. That only means no analytics, so don't throw.
  let posthog: Pick<PostHog, 'init'>;
  try {
    ({ default: posthog } = await load());
  } catch {
    return false;
  }
  posthog.init(POSTHOG_KEY, POSTHOG_CONFIG);
  return true;
}
