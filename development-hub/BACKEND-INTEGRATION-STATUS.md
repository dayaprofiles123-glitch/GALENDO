# Hub frontend integration status

## Backend adapter available
`hub-api.js` exposes admin-checked methods for:
- Supabase password sign-in / sign-out
- Projects, tasks, clients, products and test-run records
- Private file uploads
- Authenticated AI Edge Function requests using OpenAI or Anthropic provider formats

## Important
The current visible prototype screens still use local browser demo state in several places. They have **not yet been migrated** to this adapter, so records created in those screens are not automatically synced to Supabase. Do not treat the current UI as a production-ready connected app.

The adapter must be loaded after the Supabase JS v2 CDN script and `supabase-config.js`. The login gate in `index.html` currently checks Supabase admin membership when valid config is present. Backend schema and Edge Function are in the repository's `supabase/` directory.

Before real use:
1. Run the SQL migration.
2. Create one admin Auth account and insert its UID into `hub_admins`.
3. Configure only the public URL and anon/publishable key in `supabase-config.js`.
4. Deploy the AI Edge Function and set `AI_PROVIDER`, `AI_PROVIDER_API_KEY` and `AI_MODEL` server-side.
5. Migrate each screen to use `GALENDO_HUB_API` and test RLS using both admin and non-admin accounts.
6. Complete a security review and backup/restore test.
