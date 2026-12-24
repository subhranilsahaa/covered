# Deployment

## Local preview

Run `npm test` then `npm run dev`. The local UI is useful for trying features, but it has no authentication and its state is browser-local.

## AWS Amplify Hosting (frontend preview only)

The checked-in amplify.yml copies the static front-end into the build artifact directory. Connect this repository and its main branch in the Amplify Hosting console. Confirm the static build settings and review any charges. The /api/state request will fall back to browser storage when no backend is connected.

**Important:** this static deployment is not a production shared academic platform. The owner studio, demo content and local progress are device-local. Do not collect student information or advertise account synchronization until the backend is ready.

## Production recommendation

Use a publicly accessible frontend on Amplify Hosting or Cloudflare Pages, backed by a separate PostgreSQL service such as Supabase. Configure Google sign-in with the chosen identity provider. Keep server-side privileged keys off the frontend. Add row-level security and independent authorization checks.

The existing Supabase migration at supabase/migrations/0001_core.sql is a reference foundation, not an active database. Review it, extend it through new migrations and test permission boundaries before applying it to a real environment.

Split the current per-account JSON record into normalized shared academic records and per-user progress. Implement stable identifiers, server-authorized moderation, unique XP event keys, backups, attachment storage with quotas, and import paths for existing JSON exports.

## Existing managed worker

The worker adapter relies on identity headers provided and verified by the private hosting platform. It is NOT a general-purpose authentication system. Never deploy this worker as-is to a publicly accessible Cloudflare Worker, Amplify compute endpoint, or any other origin where a caller can spoof those headers. Replace the identity layer with a verified session or JWT and keep all user records scoped to that identity.

The D1 migration stores a JSON workspace per verified user with a revision for concurrency protection. No credential or private deployment identifier belongs in this repository.

## Backups

Export JSON data from Admin studio. Save it in a controlled private location. For production, also schedule PostgreSQL and object storage backups; periodically test a restore in a separate environment.
