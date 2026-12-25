# Backrow production incident and release safety

## Google login incident (25 Dec 2026)

- Symptom: Chrome DNS_PROBE_FINISHED_NXDOMAIN on the managed Neon Auth host during Google login.
- Owner report: two affected users on Jio cellular; login works with VPN and on GTPL Wi-Fi; Airtel may also work.
- Exact hostname matches the production Neon Auth configuration. Both live Backrow origins are trusted.
- Google Public DNS returned Status 0 (NOERROR) and three A records for the exact hostname on 25 Dec 2026. The query can be repeated at https://dns.google/resolve?name=ep-damp-voice-brok6qtz.neonauth.c-6.ap-southeast-1.aws.neon.tech&type=A. IPs are intentionally not pinned.
- Network-specific DNS or routing issue is strongly suspected; Jio default DNS answer has not been captured. No conclusion of intentional blocking.
- Workaround: Chrome Settings > Privacy and security > Use secure DNS > Google (Public DNS) or Cloudflare; retry the same Google account. If necessary test Wi-Fi vs mobile data. Do not create a JSON account to recover a Google account.
- Managed OAuth provider callback remains on Neon's hostname. Changing Backrow DNS or trusted origins cannot fix the external host's DNS. Do not rewrite Google redirect URIs, hard-code IPs, or rotate secrets.
- Potential permanent alternative: dedicated Google OAuth credentials and documented Neon social sign-in ID-token flow, verified against an independent synthetic staging Auth project first. Preserve Google provider identity, existing user IDs and session verification; no account migration or cutover until actual tests prove it safe.

## Safety controls

Safe branch: `staging/production-safety`. Current production source branch: `neon-cloudflare` (the existing workflow's staging label does not imply isolation). Never trigger its deploy workflow for test changes. Local staging uses PGlite synthetic fixtures with the real application and Neon proxy SDK mocked at the upstream boundary. No production database or OAuth credentials are used in tests.

Recovery point: `backrow-recovery-20261225` (no compute), verified by restoring to the separate `backrow-restore-drill-20261225` branch and querying aggregate counts, including academic, profile, progress, community, key-account, and authentication tables. Both are database recovery copies, not staging environments. Keep private. Existing pre-rebrand snapshot preserved. Neon Free only permits one manual snapshot; it has no built-in scheduled backups. Independent encrypted backup and periodic restore exercise still required. Never finalize a restore onto the live branch as part of testing or deploy rollback.

## Known-good production release

From GitHub Actions run 51807823740 (25 Dec 2026, success):
- commit `292d0ba81d8b6e4463b58734de5b748f5ae802fb`
- Worker `covered-api` version `48008b33-793b-44d7-9817-605aab5d42c3`
- Pages project `covered` production deployment `https://268a0810.covered-auy.pages.dev`

Verify current versions from Cloudflare before each release, since later deployments will change these references.

## Release and rollback

1. Review staging diffs and run `npm ci`, `npm test`, `npm run build:pages`. Do not expose real accounts on staging; require genuine Google OAuth smoke tests before any auth protocol change.
2. Record the active Worker version and Pages deployment. Deploy only after staged verification and explicit release approval. Do not modify DB schema or credentials in a UI-only release.
3. Smoke-test signed-out login, existing and new test users, Google callback, JSON login, protected API, onboarding, progress, roles, community, privacy and DMs in staging. On production use non-mutating health checks and an explicitly authorized test account; existing sessions must remain valid.
4. If necessary, rollback Pages in Cloudflare Workers & Pages > covered > Deployments > the recorded prior production deployment > Rollback to this deployment. If the Worker changed, rollback the matching version via Cloudflare Worker deployments or `wrangler rollback <recorded-worker-version> --name covered-api`. Do not roll the database back automatically; preserve edits made by live users. Verify both versions and repeat smoke checks.
5. Revert the relevant release commit through the repository review process so a later deploy cannot reintroduce a failed change. Automatic coordinated rollback and separate cloud-hosted staging remain outstanding.

## Changes in this staging release

Optional Google DNS recovery help on the login screen; human-readable error after a failed callback; re-enable the Google button after returning via browser back/forward cache. The current Google sign-in path, cookies, JSON credentials, backend roles and database schema are unchanged.
Tests: 26 passing (including real SDK proxy contract with synthetic upstream, missing/rejected callback and session checks, and client recovery), Pages build successful. No genuine Google round trip or Jio retest yet. No production deployment performed.
