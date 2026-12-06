# Company logos on the Work page

Single-colour versions of logo files supplied by Sinan (December 2026). Colours were replaced with
`currentColor` (and white cut-outs with the page background), and the view box was cropped to the logo,
so each logo shows in the site's text colour on the dark background. Trademarks belong to their owners.

| File | Company | Original file |
|---|---|---|
| canonical.svg | Canonical | Canonical_logo_2023.svg |
| quickbase.svg | Quickbase | quick-base-vector-logo-2022.svg |
| ge-healthcare.svg | GE Healthcare | GE_Healthcare.svg |
| vmware.svg | VMware | Vmware.svg |
| solaredge.svg | SolarEdge Technologies | SolarEdge_logo.svg |
| econic-one.svg | Econic One | Traced to vector from a PNG of the mark (the name is shown next to it) |

To add one: put an SVG here with `fill="currentColor"`, set `logo: <file name without .svg>` in the role's
frontmatter, and add its height in src/components/OrgLogo.astro if the default looks off.
