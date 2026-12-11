// Content contract for incremental.coach (see the plan doc, "Content contract").
// The build FAILS if any entry's frontmatter does not match these schemas,
// so a bad post never reaches the live site.
import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

// Preview builds (Workers Builds, any branch but main) render incomplete entries with visible
// placeholders instead of failing, so a new post always gets a preview. Production and the
// GitHub `build` check (WORKERS_CI_BRANCH unset) stay strict, so nothing incomplete can merge.
const branch = process.env.WORKERS_CI_BRANCH;
const PREVIEW = Boolean(branch) && branch !== 'main';
const MISSING = '(missing)';
const lenient = <T extends z.ZodType>(schema: T, fallback: z.infer<T>) => (PREVIEW ? schema.catch(fallback) : schema);

const category = lenient(z.enum(['soft-skills', 'coaching', 'technical']), 'technical');
// Tags: 1 to 5, lowercase words joined by hyphens (e.g. `remote-teams`), so "Career" and "career" can't both exist.
const tag = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'tags must be lowercase words joined by hyphens, e.g. remote-teams');
const tags = lenient(z.array(tag).min(1, 'add at least 1 tag').max(5, 'use at most 5 tags'), ['missing']);

const posts = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/posts' }),
  schema: z.object({
    title: z.string().min(1),
    description: lenient(z.string().min(1).max(200), MISSING),
    date: z.coerce.date(),
    updated: z.coerce.date().optional(),
    category,
    tags,
    cover: z.string().optional(),
    // true only when the post was AI-edited AND fact-checked; then the AI footnote is required (src/lib/checks.ts).
    aiEdited: z.boolean().default(false),
    draft: z.boolean().default(false),
  }),
});

const excerpts = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/excerpts' }),
  schema: z.object({
    title: z.string().min(1),
    date: z.coerce.date(),
    category,
    tags,
    // Quotation rules (EU, Bulgaria, US) require naming the author: use "unknown" only when the page shows none.
    source: z
      .object({
        title: lenient(z.string().min(1), MISSING),
        author: lenient(z.string().min(1, 'add the author, or "unknown" if the article names none'), MISSING),
        site: lenient(z.string().min(1), MISSING),
        url: z.url(),
        // free (default) | paywalled (one quote, at most 50 words) | cc (Creative Commons: quote limits relaxed, license required)
        access: z.enum(['free', 'paywalled', 'cc']).default('free'),
        license: z.string().min(1).optional(), // e.g. "CC BY 4.0"; required when access is cc
      })
      .refine((s) => s.access !== 'cc' || s.license, { message: 'access is cc, so add source.license (e.g. "CC BY 4.0")', path: ['license'] }),
    verdict: z.string().max(140).optional(),
    // AI-written summary of Sinan's own notes (not the quotes), shown under the title in the home stream.
    tldr: z.string().min(1).max(400).optional(),
    draft: z.boolean().default(false),
  }),
});

const portfolio = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/portfolio' }),
  schema: z.object({
    title: z.string().min(1),
    kind: z.enum(['role', 'project', 'talk']),
    organisation: z.string().optional(),
    logo: z.string().optional(), // file name in src/assets/logos, without .svg
    start: z.coerce.date(),
    end: z.coerce.date().optional(), // omit = ongoing
    summary: z.string().min(1).max(240),
    link: z.url().optional(),
    stack: z.array(z.string().min(1)).default([]), // technologies, shown on Work
    order: z.number().int().default(0),
    draft: z.boolean().default(false),
  }),
});

const pages = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/pages' }),
  schema: z.object({
    title: z.string().min(1),
    description: lenient(z.string().min(1).max(200), MISSING),
  }),
});

export const collections = { posts, excerpts, portfolio, pages };
