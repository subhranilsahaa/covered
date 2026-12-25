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

## Staged improvements and per-change rollback

All changes below are isolated to `staging/production-hardening`. Revert
individual commits in reverse dependency order (or close the draft PR without
merging); nothing here alters production data or credentials. Do not revert a
deployment by resetting the database.

| Checklist | Staged implementation and verification | Revert commit |
| --- | --- | --- |
| 31 | Release guard and staging-only CI; seven synthetic release/rollback tests | e84aa6c |
| 30 | Google proxy test with real SDK and mocked upstream, existing JSON-key and data-flow regressions retained | 8f26c13 |
| 5 | JSON-key signup 60/hour/IP and login 180/hour/IP; PGlite verifies boundaries and shared-network behavior | 6a3fa19 |
| 9, 16 | Google profile avatars lazy-load/async decode with reserved sizing and unchanged allowlist; DOM checks | fe7a775 |
| 14, 18 | Accessible initial feed skeleton; no replacement of existing posts on refresh; DOM checks | f3a2c2f |
| 27, 32 | Route/status/duration only; failures logged, 10% sample of successful requests with optional BACKROW_OBSERVABILITY=1; privacy and response-preservation tests | 65c0f1b |
| 29 | Abort read requests after 60s (initial state after 120s); manual retry, never retry or abort writes; test for timeout and preserved error semantics | 2b1257a |

Higher JSON-key limits relieve shared campus NATs but allow more attempts per
network; monitor abuse before deploying. Existing per-account protections and
Google auth are unchanged. Exceptionally slow reads can now report a timeout.
No session invalidation, schema change, or data migration is included.

The log sample is disabled by default. It is useful for exploratory latency
analysis, not a complete p95 measurement: errors and sampled successes have
different sampling probabilities. Before calling p95 monitoring complete,
configure a privacy-safe dashboard with consistent sampling and verify on
staging. No raw user identifiers, auth headers, tokens, or query strings are
logged by this new instrumentation.

## Remaining gates

- Verify real Google login and JSON-key login/signup on separate cloud staging
  using synthetic users; verify the release adapter and rollback on staging.
- Enable and validate live latency monitoring only after staging approval.
- Measure before changing caching, SQL query patterns, API pagination, or
  introducing optimistic writes; avoid changing existing response contracts.
- Verify Brotli and layout shifts on staging. No redesign or new animation
  dependencies. No owned raster media requiring WebP conversion.
- Daily automated recovery and independent backups are deferred at the owner's
  direction. Preserve existing verified recovery points.
- No paid infrastructure or new queue, cache service, load balancer, tracing
  backend, or circuit breaker without measured need. No payment flow exists.
