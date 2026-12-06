// Content contract for incremental.coach (see the plan doc, "Content contract").
// The build FAILS if any entry's frontmatter does not match these schemas,
// so a bad post never reaches the live site.
import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const category = z.enum(['soft-skills', 'coaching', 'technical']);
// Tags: 1 to 5, lowercase words joined by hyphens (e.g. `remote-teams`), so "Career" and "career" can't both exist.
const tag = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'tags must be lowercase words joined by hyphens, e.g. remote-teams');
const tags = z.array(tag).min(1, 'add at least 1 tag').max(5, 'use at most 5 tags');

const posts = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/posts' }),
  schema: z.object({
    title: z.string().min(1),
    description: z.string().min(1).max(200),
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
    source: z.object({
      title: z.string().min(1),
      author: z.string().optional(),
      site: z.string().min(1),
      url: z.url(),
    }),
    verdict: z.string().max(140).optional(),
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
    description: z.string().min(1).max(200),
  }),
});

export const collections = { posts, excerpts, portfolio, pages };
