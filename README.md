# Backrow

More than just classes.

**Live fallback website:** [covered-auy.pages.dev](https://covered-auy.pages.dev/)

Custom domain: `backrow.site` (requires Cloudflare DNS/TLS validation).

A social-first academic workspace for engineering students. Track syllabus coverage, curate study material, prepare for exams and build an academic record across semesters.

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
- First sign-in opens account setup (name, username, college, university, engineering programme, semester). The academic profile selects the matching published curriculum, independently of other universities. Existing progress is retained when a profile changes.
- MAKAUT 2026–27: all 30 listed programmes, 14 distinct courses, 39 modules/exercise groups, 247 study checkpoints. Each programme sees ten applicable courses (20 credits, including one mandatory non-credit course). No unprovided semester content is fabricated.
- Group A takes Physics, Physics Laboratory, Engineering Graphics and Indian Constitution; Group B takes Chemistry, Chemistry Laboratory, Workshop Practice and Indian Knowledge System. IT is Group B. The explicit semester table controls over the inconsistent foreword.
- University of Calcutta: Chemical Technology, 2019–20, semesters 1–8; common subjects plus Ceramic Engineering, Oil Technology, Petrochemicals & Petroleum Refinery Engineering, and Pharmaceutical & Fine Chemical Technology specializations. CT503, CT603 and CT702 are elective selections.
- Jadavpur University: Construction Engineering, semesters 1–8, as supplied in the uploaded syllabus (no explicit effective academic year shown). Letter-suffixed elective/project papers are alternative selections; the internship codes are presented as one 12-credit record.
- Jadavpur University: Mechanical Engineering (2025), semesters 1–8, 153 credits including selected electives; 126 paper records (72 professional-elective alternatives). Open Electives I and II await the Faculty Council list, and Industrial Quality Management is listed without a detailed syllabus. These papers are shown without progress checkpoints until official content is available. Credits and codes follow the overview tables where detailed pages disagree.
- Topics are extracted from the supplied course descriptions, with source modules retained where present and long unnumbered sections split into manageable blocks. References, outcomes and administrative boilerplate are excluded. Source filenames: `Chemtech-11-12-19_copy.pdf`, `Construction_New_UG_Syllabus_Modified_copy.pdf`. Rebuild seed SQL with `python scripts/import-university-syllabi.py CU.pdf JU.pdf` before first import; stable IDs must not be regenerated with different parsing rules after students have progress.
- Google accounts are regular students by default; JSON-key accounts do not have administrative/community privileges. A single owner-verified **Master Admin** controls delegated Admin roles. No user is automatically promoted.

## Academic tools

- Shared curriculum, subject, module and topic records; draft/published/archived states.
- Account-scoped study progress and one-time database-awarded XP.
- Admin-published study materials, lectures, questions and mocks with verified external links.
- Private bookmarks, lecture/question completion, planner, exam dates and mock-result records.
- Personal profiles and milestones; real opt-in rankings.
- Admin studio with catalog and curriculum editing, JSON syllabus import as drafts, and report moderation.

## Community

Text discussions and optional HTTPS links only. The discussion feed has titled posts, seven academic topics, active/new/top-voted sorting, search, all/programme/college/following filters, reversible up/down votes and nested replies (up to four levels). Students can follow, block, report and voluntarily share database-generated study milestones. The college and programme filters use self-reported profiles, not verified private membership. Choose a predefined avatar or the Google profile image from the verified identity session. No custom image URLs, banners, media buckets, attachments or file-upload APIs. Markdown article source is displayed as safe plain text; rich formatting is a future enhancement.

Student discovery uses custom unique usernames and permanent public student IDs. Private accounts require approval of follow requests; approved followers can view profile details, posts and connections. Study activity sharing is opt-in, DMs can be disabled, and both-way accepted follows are required to message. A top-right Messages shortcut opens a searchable mutual-friends list or recent chats, including friends with no prior conversation. Messages disappear after seven days (hourly scheduled database purge); they are text-only, not end-to-end encrypted, and copies/backup history may persist. Blocking removes follows and prevents either party from viewing or messaging the other. Explore Backrow has outline navigation icons. Global search prioritizes student matches, then discussion results and published academic resources within the loaded workspace.

New installations have community **disabled by default** until authentication, moderation and permissions are verified on staging. Master Admin can preview the discussion feed while publishing is disabled, then enable it in Admin studio → Reports.

## Administrative roles
- **Master Admin:** the single owner account. Can promote and demote verified Google students, manage curriculum and global settings, toggle community publishing, publish resources, moderate content, suspend/restore accounts, and review the audit log.
- **Admin:** can publish and edit authorised academic resources, resolve reports, hide/restore regular student posts and comments, and suspend/restore ordinary students. Cannot modify roles, change global settings, ban staff, or moderate other staff's content.
- **Student:** personal academic workspace; eligible Google accounts can use community when enabled. No privileged operations.

Roles, bans, and moderation are checked by the server and protected PostgreSQL functions. The Master role is unique and cannot be granted or removed through the website. A suspension retains the student's data but prevents account access and temporarily hides their public activity. Hiding content is reversible; an author's archived content is not restored by moderators. Role changes, suspensions, content visibility decisions and dismissed reports are recorded in the Master-only audit log.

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

### Personal appearance
Open Appearance from the top header or Explore to choose Bright, Dark or AMOLED Black and one of eight colour palettes. Choices sync in your private account settings (including JSON-key accounts), independently of the default site branding.
