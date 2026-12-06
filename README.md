# incremental.coach

Source for Sinan's portfolio and blog. Static [Astro](https://astro.build) site, served as a
Cloudflare Worker with static assets only (no Worker script), on the Workers Free plan.

## How publishing works

1. A commit lands on `main` (by hand or from the publishing bot).
2. Cloudflare Workers Builds runs `npm run build` (`astro build` into `dist/`).
3. Workers Builds runs `npx wrangler deploy`, which uploads `dist/` as static assets.
4. Branches other than `main` get a Preview URL instead of a production deploy.

## Settings that depend on the site address

The public address is set in one place: `DEFAULT_SITE_URL` in `astro.config.mjs`
(a `SITE_URL` environment variable overrides it). It feeds Astro's `site` setting, which drives canonical URLs
and, from later phases, the sitemap, RSS and Open Graph links. While `SITE_URL` is a
`*.workers.dev` address, every page carries `noindex`.

## Local development

```sh
npm install
npm run dev        # Astro dev server on http://localhost:4321
npm run preview    # build, then serve dist/ through wrangler dev
```

Node 22 (see `.node-version`).
