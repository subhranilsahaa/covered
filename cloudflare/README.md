# Cloudflare deployment

Production implementation lives in `api/` and uses `wrangler.toml`; the frontend deployment uses the root `wrangler.toml`. See [the full deployment guide](../DEPLOYMENT.md) for Neon migrations, secure secrets, OAuth, administrator bootstrap and verification.

The new Worker has no publicly exposed URL and is reached through the Pages service binding. Production does not use the old managed-host adapter or browser-supplied identities. Community publishing remains disabled until an administrator explicitly enables it after deployment checks.
