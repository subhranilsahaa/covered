# Production hardening (staging only)

Existing production branch: neon-cloudflare. Repository default branch: main.
The existing workflow's "staging" label is misleading; it deploys the live
Pages and Worker projects. No push from this hardening branch deploys production.
The Jio/Google-login troubleshooting work remains in a separate draft PR.

## Safety changes

- A previously verified private recovery branch and separate restore drill remain
  intact. The three-day recovery copy is ready; Neon refuses creating a child
  of an expiring branch. No recovery copy is public staging. Daily backups and
  independent encrypted backups are not activated.
- The new release guard captures the active single Worker version and the
  successful canonical production Pages deployment, refuses unknown/mismatched
  targets and staged/preview deploys, performs non-mutating smoke tests, and
  rolls back only the exact version created by that release. It never forces a
  rollback, changes DNS, alters database schema, or restores database data.
- The release guard is **not wired into the current production workflow** yet.
  Its failure cases are exercised with synthetic Cloudflare responses. Real
  Cloudflare staging with a separate service/project and synthetic database
  must validate this adapter before activation. The API smoke tests do not
  prove real Google login or database read availability.
- For a production release, keep the current manual approval boundary (merge
  only after authorization). Do not remove the existing push deployment
  trigger until a manual dispatch workflow is available on the default branch
  and protected release controls are validated. No new paid infrastructure.

Rollback: revert the staged code/PR before merge; no live change is made.
If a release later fails, use the captured baseline IDs: Cloudflare Workers &
Pages > covered > Deployments > previous production deployment > Rollback to
this deployment, and covered-api > Deployments > previous Worker version.
Verify both and repeat smoke checks. Never roll back database records as an
automatic deployment action. Live rollback and cloud staging remain unverified.

## Regression tests

Existing PGlite relational tests and Happy DOM UI tests run with synthetic
student data. The new test uses the real installed Neon SDK with a mocked
upstream proxy, verifies Google callback and session boundaries without
touching OAuth settings, and preserves JSON-key tests. Actual fresh Google
OAuth sign-in is still required on a separate staging environment.

## Current release baseline from the successful 25 Dec 2026 deployment

- Git commit 292d0ba81d8b6e4463b58734de5b748f5ae802fb
- Worker version 48008b33-793b-44d7-9817-605aab5d42c3
- Pages deployment https://268a0810.covered-auy.pages.dev

Always query active production IDs immediately before any future release.
