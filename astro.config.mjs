// @ts-check
import { defineConfig } from 'astro/config';

// The site's public address lives in ONE place: the SITE_URL build variable.
// Phase 0-5: the Worker's workers.dev address. Phase 6: https://incremental.coach
// Canonical URLs, sitemap, RSS and Open Graph links are all derived from `site`.
const SITE_URL = process.env.SITE_URL ?? 'http://localhost:4321';

// https://astro.build/config
export default defineConfig({
  site: SITE_URL,
  output: 'static',
  trailingSlash: 'ignore',
});
