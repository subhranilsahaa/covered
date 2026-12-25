# Backrow production deployment: Neon + Cloudflare

The rebrand retains the existing Covered project and database identifiers so login keys, accounts, and deployment secrets keep working. The production backend and frontend are separate projects. Cloudflare Pages serves the UI; a Pages Function forwards same-origin `/api/*` requests through a service binding to a private Cloudflare Worker. The Worker verifies Neon Managed Better Auth sessions and queries PostgreSQL over Neon's serverless driver. No paid service or user media storage is required by the code. Check current provider quotas before launch.

## 1. Create a Neon development branch

Create a Neon project on the Free plan, and a separate development database branch. Enable **Managed Better Auth** there. Configure Google OAuth and add the exact Pages origin (for example `https://covered.pages.dev`) as a trusted domain. Google Cloud's authorized redirect URI must use the Neon Auth callback URL shown in the Neon console (`<NEON_AUTH_URL>/callback/google`). The app returns via its same-origin `/api/auth/finish` endpoint. Disable unwanted sign-in methods in the Neon console.

Apply these SQL files in order using the migration-owner connection (not the application connection):

```sh
psql "$MIGRATION_DATABASE_URL" -v ON_ERROR_STOP=1 -f neon/001_core.sql
psql "$MIGRATION_DATABASE_URL" -v ON_ERROR_STOP=1 -f neon/002_application.sql
psql "$MIGRATION_DATABASE_URL" -v ON_ERROR_STOP=1 -f neon/003_catalog.sql
psql "$MIGRATION_DATABASE_URL" -v ON_ERROR_STOP=1 -f neon/004_onboarding_sem1.sql
psql "$MIGRATION_DATABASE_URL" -v ON_ERROR_STOP=1 -f neon/005_json_login.sql
psql "$MIGRATION_DATABASE_URL" -v ON_ERROR_STOP=1 -f neon/006_admin_roles.sql
psql "$MIGRATION_DATABASE_URL" -v ON_ERROR_STOP=1 -f neon/007_discussion_feed.sql
psql "$MIGRATION_DATABASE_URL" -v ON_ERROR_STOP=1 -f neon/008_social_profiles.sql
psql "$MIGRATION_DATABASE_URL" -v ON_ERROR_STOP=1 -f neon/009_multiversity.sql
for f in neon/010_calcutta_sem*.sql neon/011_jadavpur_sem*.sql neon/012_multiversity_revision.sql neon/013_ju_mechanical_sem*.sql neon/014_ju_mechanical_revision.sql; do
  psql "$MIGRATION_DATABASE_URL" -v ON_ERROR_STOP=1 -1 -f "$f" || exit 1
done
```

If 001 was already applied, run only the unapplied migrations. The migrations are intentionally not silently repeatable. Keep migration state and backups. Migration 004 installs the uploaded MAKAUT Semester I catalogue; the old illustrative syllabus is **not** seeded as official content. The migration is non-destructive and existing profiles go through setup once; existing progress survives. Migrations 009–012 add the two university catalogues and elective metadata without overwriting MAKAUT or existing student progress. Migrations 013–014 add the 2025 JU Mechanical Engineering catalogue, with stable IDs and an idempotent revision increment. Test against a database branch before applying them to the live database.

Create a separate minimally privileged PostgreSQL login named `covered_app` (no ownership, no admin/DDL privileges, no neon_superuser membership). Run `neon/grants.sql` as migration owner. Verify the application role cannot mutate `covered.admins` or directly write `covered.xp_events`. The API uses only this role's connection string, not the migration owner's credential. Never enable direct browser access to these tables or expose the connection string.

## 2. Deploy the API Worker

Authenticate Wrangler with your own Cloudflare account. From the repository root:

```sh
npm ci
npm test
npm run deploy:api
npx wrangler secret put DATABASE_URL --config cloudflare/wrangler.toml
npx wrangler secret put NEON_AUTH_URL --config cloudflare/wrangler.toml
npx wrangler secret put NEON_AUTH_COOKIE_SECRET --config cloudflare/wrangler.toml
npx wrangler secret put APP_ORIGIN --config cloudflare/wrangler.toml
```

Enter each value privately in the CLI (never in GitHub or chat). `DATABASE_URL` is the restricted role's Neon PostgreSQL URL. `NEON_AUTH_URL` is the branch's Auth base URL including the final `/auth` path, with no trailing slash. Generate a random cookie secret with `openssl rand -base64 32`. `APP_ORIGIN` is the exact public Pages origin, without a trailing slash or path.

The Worker intentionally has `workers_dev = false` and no public route. Pages accesses it through a service binding. Auth uses the official framework-agnostic Neon Auth server proxy with same-origin cookies and a short, signed session cache. The Worker never accepts the old managed host's identity headers, user IDs or XP amounts as authorization.

## 3. Deploy Pages

The deployment script attempts to attach the owner-requested `backrow.site` custom domain. It adds a CNAME only if the exact zone belongs to the deployment account, is active, and has no existing A/AAAA/CNAME record; it never overwrites DNS. The Pages URL remains the fallback. The custom origin is enabled only after Cloudflare reports the domain active. Add `https://backrow.site` to Neon Auth trusted domains and re-run deployment after DNS/TLS becomes active if needed.

In Cloudflare Workers & Pages, create/connect the Pages project to this repo, selecting `neon-cloudflare` for staging. Set:

- Build command: `npm ci && npm test && npm run build:pages`
- Output directory: `web-dist`
- Root directory: project root
- Node: 22 or later
- Service binding: `COVERED_API` → `covered-api` (declared in `wrangler.toml`).

Confirm the binding exists for the intended deployment environment. If using a separate preview project or custom domain, give it a separate Worker/database branch and exact origin; this API intentionally rejects all other origins. Do not point arbitrary previews at production. The static frontend and API are same-origin and no browser database credential is necessary.

## 4. Bootstrap the single Master Admin

Sign in through Google on the actual staging site once and complete account setup. Covered creates a profile from the verified session. As migration owner, verify the specific owner profile against the Google-linked, email-verified Neon Auth record. Never grant staff access to a JSON-key account or automatically promote the first signup.

```sql
-- Replace the username with the confirmed owner's Covered username.
INSERT INTO covered.admins(user_id,role)
SELECT p.user_id,'master'
FROM covered.profiles p
JOIN neon_auth."user" u ON u.id::text=p.user_id
WHERE p.username='<confirmed-owner-username>' AND u."emailVerified"
AND EXISTS(SELECT 1 FROM neon_auth.account a WHERE a."userId"=u.id AND a."providerId"='google')
AND NOT EXISTS(SELECT 1 FROM covered.admins WHERE role='master');
```

Confirm there is exactly one Master Admin; the unique partial index also enforces it. After refreshing, Master Admin studio appears (account setup is still required). The Master may delegate Admin roles through Accounts. Delegated Admins can publish academic resources and moderate student accounts/content, never promote others or change curriculum/global settings. A protected audit log records decisions. Do not grant the application role direct mutation of admins/bans/audit tables.

## 5. Confirm before public launch

- Perform a real Google sign-in, OAuth callback, session refresh and sign-out on the exact Pages domain. Verify invalid sessions and cross-origin mutations fail.
- Use a second signed-in account to confirm progress, private planner, and bookmarks are isolated; admin routes fail; arbitrary XP and identity fields are rejected.
- Confirm completion/undo/re-completion yields one XP award, and draft/archived topics and resources stay out of student views.
- Ensure positive and negative community cases work (posts, links, comments, following, reactions, milestones, blocks, reports, moderation, own deletion and rate limits). Enable using Admin studio → Moderation only after these checks pass.
- Review avatar behavior, mobile layout, jurisdiction-specific privacy requirements, student consent, moderation coverage and a deletion/support process.
- Test backups/restores in a separate branch. The old browser-local backups can be salvaged for admin syllabus import; existing personal XP from the prototype is not trusted or automatically imported. Manual migration is required for any old private workspace.
- Inspect Neon and Cloudflare free-plan quotas. No live provider has been provisioned or paid for by this repository.

## Local verification

```sh
npm ci
npm test
npm run build:pages
npm run build
npx wrangler deploy --dry-run --config cloudflare/wrangler.toml
```

The API tests apply the PostgreSQL migrations in PGlite, use the restricted application role, and substitute verified test identities for external OAuth. This verifies authorization and database behavior locally; it does not prove live Google OAuth or Cloudflare/Neon network integration.

Local Pages+Worker development: put development-only values in `cloudflare/.dev.vars` (ignored by Git), set the appropriate origin, and use `npm run dev:pages`. OAuth requires a trusted HTTPS origin for secure cookies. Use a staging HTTPS Pages deployment for the real sign-in round trip.

## Legacy preview

`npm run dev` retains a local-only experience. `npm run build` retains the legacy private host adapter. Do **not** deploy that adapter on a publicly accessible Worker: its identity headers are meaningful only behind the original trusted host. The Supabase reference migration and Amplify preview are kept for migration history, not production use.

## Alternative: deploy using GitHub Actions (no local Cloudflare CLI login)

Use a new or unused Covered staging project in the Cloudflare account. Create a
custom Cloudflare API token restricted to that one account with **Account →
Cloudflare Pages → Edit** and **Account → Workers Scripts → Edit**. Do not grant
zone DNS or unrelated permissions. Add these values in GitHub repository
Settings → Secrets and variables → Actions → New repository secret:

- `CLOUDFLARE_API_TOKEN` — the scoped deployment token.
- `CLOUDFLARE_ACCOUNT_ID` — your Cloudflare account ID.
- `DATABASE_URL` — the restricted `covered_app` Neon connection string.
- `NEON_AUTH_URL` — the Managed Better Auth base URL for the development branch.
- `NEON_AUTH_COOKIE_SECRET` — at least 32 random characters.

**Do not put secrets in Git, workflow logs, source files, or chat.** The workflow
runs only from `neon-cloudflare`, checks the secrets, tests, builds, deploys the
private Worker, then deploys Pages. It derives the exact app origin from the
Cloudflare project; it refuses to use an existing Git-integrated or differently
configured Pages project. If the first run failed from missing secrets, add
them and rerun the failed job. It does not deploy `main`. Review the printed
staging URL and add that exact origin to Neon Auth before sign-in testing.

JSON login: Keep the downloaded key file private (it is a high-entropy bearer credential). The Worker stores only SHA-256 hashes, separate seven-day session hashes, and rate-limits account creation/login by keyed network-source hashes. No password or recovery email exists. Community access remains Google-only. Test key creation, sign-out, re-import and account isolation before public launch.

Test discussion categories, scope, sorting, one reversible vote per user (no XP award), and reply parent validation. Master Admin can preview without opening student publishing; toggle publishing only after real browser sign-in and moderation review.

Migration 008 preserves existing accounts and accepted follows; assigns immutable public student IDs; supports custom usernames, private accounts, approved follow requests, optional study activity, mutual-follow text DMs and blocks. The Worker Cron Trigger runs hourly to purge expired messages. API reads exclude messages from their exact seven-day expiry, even before physical cleanup. Database restore history and recipient copies may retain content; DMs are not end-to-end encrypted. Confirm the scheduled Worker event succeeds in Cloudflare and test privacy/blocking with two Google accounts before wider launch.
