# Production deployment staging

The Neon-backed production service is not connected yet. Keep the existing private site operational.

## Backend security
- Use Neon Managed Better Auth; validate the signed session or JWT on the server and derive the user identifier from its subject.
- A browser must never receive the PostgreSQL URL, privileged Neon API keys or administrator credentials.
- The public Worker must not trust custom identity headers from the client. The existing worker is a private managed-hosting adapter only.
- Apply migrations using a privileged migration role. Grant an application role only the privileges needed for its explicitly authorized API operations.
- All reads and mutations for private records must be scoped to the authenticated user's ID. Administrative mutations require server-checked membership in covered.admins.
- Keep community posting off until report, block, link validation, rate limit and moderation are tested.
- Render user links as safe HTTPS links with no automatic fetching or preview generation in the backend. Strip or reject unsupported URL schemes. No user file-upload endpoints or media buckets.
- Serve the frontend on an owner-controlled Cloudflare project. Configure only the exact deployment origin as a trusted Neon Auth domain.

## Verify before enabling public registration
1. Create a free Neon project and apply neon/001_core.sql on a development branch.
2. Enable Managed Better Auth and verify a real session round trip. Configure the production OAuth provider and approved origins.
3. Add the Workers backend and wire frontend API operations to normalized tables.
4. Verify that a second user cannot read or change the first user's progress, cannot set their own XP, and cannot write to the curriculum.
5. Confirm undo/re-complete never earns XP twice. Validate SQL migrations and restore an export.
6. Deploy Cloudflare and verify usage remains on free plans. Do not enable paid services or media storage.
