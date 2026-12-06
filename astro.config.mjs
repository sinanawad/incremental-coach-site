// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

// The site's public address lives in ONE place: DEFAULT_SITE_URL below
// (a SITE_URL environment variable overrides it, e.g. for local testing).
// Phase 0-5: the Worker's workers.dev address. Phase 6: change to https://incremental.coach
// Canonical URLs, sitemap, RSS and Open Graph links are all derived from `site`.
const DEFAULT_SITE_URL = 'https://incremental-coach.sinan-640.workers.dev';
const SITE_URL = process.env.SITE_URL ?? DEFAULT_SITE_URL;

// https://astro.build/config
export default defineConfig({
  site: SITE_URL,
  output: 'static',
  trailingSlash: 'ignore',
  integrations: [sitemap({ filter: (page) => !page.includes('/404') })],
});
