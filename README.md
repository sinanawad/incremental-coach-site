# incremental.coach

Source for Sinan's portfolio and blog. Static [Astro](https://astro.build) site, served as a
Cloudflare Worker with static assets only (no Worker script), on the Workers Free plan.

## How publishing works

1. A commit lands on `main`: by hand, or by merging a PR (posts from Notion arrive as PRs; see `bots/SETUP.md`).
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

## Content

| Folder | What | Required frontmatter |
| --- | --- | --- |
| `src/content/posts/` | Blog posts | `title`, `description` (≤200 chars), `date`, `category` (`soft-skills` \| `coaching` \| `technical`), `tags` (1 to 5, lowercase-with-hyphens); body starts with `**TL;DR:**`; `aiEdited: true` requires the AI footnote |
| `src/content/excerpts/` | Excerpts with commentary | `title`, `date`, `category`, `source.title`, `source.site`, `source.url` |
| `src/content/portfolio/` | Roles, projects, talks | `title`, `kind` (`role` \| `project` \| `talk`), `start`, `summary` |

Optional everywhere: `draft: true` (never published). Agents publishing posts: see `AGENTS.md`. Schemas live in `src/content.config.ts`.
If any file's frontmatter is wrong, `npm run build` fails, Cloudflare does not deploy, and the live site stays as it was.
The file name becomes the URL, e.g. `posts/small-steps-compound.md` → `/writing/small-steps-compound/`.

## License

Code is [MIT](LICENSE). Posts, commentary in excerpts and other site copy are
[CC BY-SA 4.0](LICENSE-CONTENT). Text quoted in excerpts belongs to its original
authors and is covered by neither; see `LICENSE-CONTENT` for the other exceptions.
