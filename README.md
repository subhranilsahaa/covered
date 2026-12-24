# Covered

**Live staging website:** [covered-auy.pages.dev](https://covered-auy.pages.dev/)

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

## Accounts and curriculum

- Google sign-in or a private, downloadable JSON login key. JSON keys are credentials, not backups; progress lives in Neon. Only key and session hashes are stored. Losing the only file after the session expires means there is no recovery. Never share the file.
- First sign-in opens account setup (name, username, college, engineering programme). The programme automatically selects the MAKAUT 2026–27 Semester I curriculum using Part III's group rotation table in the supplied syllabi.
- All 30 listed programmes, 14 distinct courses, 39 modules/exercise groups, 247 study checkpoints. Each programme sees ten applicable courses (20 credits, including one mandatory non-credit course). No unprovided semester content is fabricated.
- Group A takes Physics, Physics Laboratory, Engineering Graphics and Indian Constitution; Group B takes Chemistry, Chemistry Laboratory, Workshop Practice and Indian Knowledge System. IT is Group B. The explicit semester table controls over the inconsistent foreword.
- Google accounts are regular students by default; JSON-key accounts do not have administrative/community privileges. Admin is assigned independently by the owner.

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
