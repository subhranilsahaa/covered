# Backrow

More than just classes.

**Live staging website:** [Backrow](https://covered-auy.pages.dev/) ([deployed branch](https://github.com/subhranilsahaa/covered/tree/neon-cloudflare)).

A social-first academic workspace for MAKAUT engineering students. Track syllabus coverage, curate study material, manage exam preparation and build an academic record across semesters.

## Current release

- Interactive syllabus tracker with module, subject and semester progress.
- XP, achievement thresholds, daily goals and a personal activity feed.
- Study library, lecture tracker, question bank and mock-result recording.
- Configurable academic catalogs, syllabus drafts, archival, resource publishing and JSON import/export.
- Responsive light and dark appearance.

The bundled syllabus is illustrative, not an official MAKAUT curriculum. Replace it with verified material before relying on it for exams.

## Local development

Requires Node.js 20+; no runtime packages are required for the current client.

```sh
npm test
npm run dev
```

Visit http://localhost:3000. The local preview saves to browser storage.

```sh
npm run build
```

Builds the worker bundle for the existing managed hosting adapter. See [DEPLOYMENT.md](DEPLOYMENT.md) before exposing an external deployment.

## Project structure

| Path | Purpose |
| --- | --- |
| src/ | Application UI, styling and state |
| worker/ | Managed-hosting persistence adapter |
| drizzle/ | Private workspace SQLite/D1 migration |
| supabase/ | Reference PostgreSQL schema for the future shared backend |
| tests.mjs | Core behavior tests |
| DEPLOYMENT.md | Deployment options, backend requirements and operational guidance |

## Data and ownership

Use Admin studio to add semesters, streams and college short forms; manage subjects, modules, topics and published resources. Use the active curriculum selector to switch academic regulations. Academic entities use stable IDs; archival does not delete past progress. Export a JSON backup before major curriculum updates.

## Roadmap

The current release is a private prototype. Production accounts, shared curriculum and resources, server-authorized admin access, community profiles, social ranking, rich mathematical articles, media storage and full timed exams are planned. Do not expose the managed worker or treat the browser-only preview as a production multi-user service.
