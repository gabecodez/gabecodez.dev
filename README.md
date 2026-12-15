# gabecodez.dev

[Visit the portfolio](https://gabecodez.dev/)

Personal portfolio for Gabe Sullivan — a small, hand-built page styled like a
classic desktop window. Projects, German language and literature publications,
an archive of earlier work, and links to GitHub and LinkedIn.

## Development

```bash
bun install --frozen-lockfile
bun dev
```

The site runs at <http://localhost:3000>.

## Build

```bash
bun run build
```

Static output is written to `dist/`, including `robots.txt` and `sitemap.xml`
copied from `public/`.

## Deploy

Pushes to `main` deploy `dist/` to GitHub Pages through
`.github/workflows/deploy.yml`.

## Structure

- `src/App.tsx` — page content and layout
- `src/components/ProjectTile.tsx` — project card
- `src/components/PublicationItem.tsx` — publication row
- `src/components/SocialLinks.tsx` — GitHub and LinkedIn buttons
- `src/index.css` — the retro window styling
- `public/` — static files served as-is
