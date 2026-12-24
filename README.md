# Covered

A social-first academic workspace for MAKAUT engineering students. Track syllabus coverage, curate study material, prepare for exams and build an academic record across semesters.

## Development

Use Node.js 22 or later.

```sh
npm ci
npm test
npm run dev
```

Visit http://localhost:3000 for the original, browser-local prototype. Its illustrative syllabus is not an official MAKAUT curriculum. Verify all academic records before publishing them.

```sh
npm run build:pages
```

Creates the production-mode frontend in `web-dist/`. Unlike the local preview, this build requires a real authenticated account and never falls back to a shared or browser-local workspace. See [DEPLOYMENT.md](DEPLOYMENT.md) to connect the backend. The existing `npm run build` still builds the private managed-hosting adapter, not the production API.

## Academic tools

- Shared curriculum, subject, module and topic records; draft/published/archived states.
- Account-scoped study progress and one-time database-awarded XP.
- Admin-published study materials, lectures, questions and mocks with verified external links.
- Private bookmarks, lecture/question completion, planner, exam dates and mock-result records.
- Personal profiles and milestones; real opt-in rankings.
- Admin studio with catalog and curriculum editing, JSON syllabus import as drafts, and report moderation.

## Community

Text discussions and optional HTTPS links only. Students can comment, react, follow, block, report and voluntarily share database-generated study milestones. Choose a predefined avatar or the Google profile image from the verified identity session. No custom image URLs, banners, media buckets, attachments or file-upload APIs. Markdown article source is displayed as safe plain text; rich formatting is a future enhancement.

Community is **disabled by default** until authentication, moderation and permissions are verified on staging. Only a database-designated admin can publish shared academic resources or turn community publishing on.

## Repository

| Path | Purpose |
| --- | --- |
| `src/` | Responsive frontend and preview data model |
| `cloudflare/api/` | Production Worker, authentication, authorized operations and tests |
| `functions/api/` | Same-origin Pages service binding to the private API Worker |
| `neon/` | PostgreSQL migrations and least-privilege grants |
| `worker/`, `drizzle/` | Original private managed-hosting adapter; not a public API |
| `supabase/` | Historical reference migration; not used by the Neon backend |
| `DEPLOYMENT.md` | Setup, staging and verification checklist |

Production migration is staged on the `neon-cloudflare` branch. Do not expose the prototype adapter's identity headers as an authentication mechanism, and do not enable production registration until the deployment checklist is complete.
