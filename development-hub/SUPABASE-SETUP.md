# GALENDO Development Hub — Supabase setup

This folder contains the secure backend foundation for the private Hub. The Hub is not live-connected until a Supabase project is configured and the migration and Edge Function are deployed.

## Included
- Admin-only database tables with Row Level Security (RLS).
- Admin identity check through `public.is_hub_admin()` and a separate `public.is_hub_admin_mfa()` helper for protected operations. All private Hub data tables and private Storage require an authenticated AAL2 session.
- Server-side AI usage ledger with an atomic daily limit of 30 requests and 100,000 input characters per approved admin.
- Workflow tables for projects, tasks, products, clients, bug reports, test runs, milestones, roadmap progress, notifications and time entries. Client records can be linked to a project and store project-scope notes.
- Project records include target dates, priorities, app/web-app versions, build numbers, release stages and repository/deployment URLs.
- Private Storage bucket `galendo-hub-private`.
- AI Edge Function that verifies the signed-in user and admin MFA before calling OpenAI or Anthropic using provider-specific request formats.
- GitHub App Edge Function for repository/source read views plus MFA-protected branch, issue and pull-request creation.
- Admin account controls for authenticator-based TOTP MFA and password changes.
- Browser config file containing placeholders only.

## Safe setup sequence
1. Have a parent/guardian help create and own the Supabase project and review its terms and any billing choices.
2. In Supabase SQL Editor, run `supabase/migrations/20270101010100_galendo_hub_schema.sql`.
3. In Supabase Authentication, create the intended admin account. Do not enable public sign-up for this private admin-only tool.
4. Copy that account's Auth UID and run the bootstrap INSERT shown at the bottom of the migration.
5. Copy the project URL and publishable/anon key into `development-hub/supabase-config.js`. The browser key is public by design; RLS is mandatory. Never use the service_role key in browser code.
6. Deploy `supabase/functions/ai-assistant/index.ts` as an Edge Function with JWT verification enabled.
7. Configure AI Edge Function secrets: `HUB_APP_ORIGIN` (exact Hub origin), `AI_PROVIDER` (`openai` or `anthropic`), `AI_PROVIDER_API_KEY`, and `AI_MODEL`. Use a model available to the selected provider. These values must remain server-side. An API account may incur usage charges; have a parent/guardian review provider terms, limits and billing before enabling it.
8. Configure the same exact `HUB_APP_ORIGIN` secret for both Edge Functions. Follow `development-hub/GITHUB-APP-SETUP.md` to configure a least-privilege GitHub App, deploy `supabase/functions/github-integration/index.ts`, and set `GITHUB_APP_ID`, `GITHUB_APP_PRIVATE_KEY`, `GITHUB_APP_INSTALLATION_ID`, and the exact `HUB_APP_ORIGIN` on the server.
9. Sign in, configure TOTP MFA from the Hub Preferences page, and verify account security.
10. Only after the admin login, RLS, MFA and storage checks pass should real client data be entered.

## Important limitations
- This repository's GitHub Pages site is static hosting. It cannot safely store server secrets or run the Edge Function.
- The Edge Function must be deployed in Supabase; it is not deployed by publishing this repository.
- GitHub supports read views plus confirmed branch, issue and pull-request creation when the App has the required permissions; see `development-hub/GITHUB-APP-SETUP.md`. Direct code commits, PR merging and workflow dispatch are not enabled. Never paste a personal access token into the Hub.
- Cloud roadmap progress, test history, bug reports and time-entry screens require this migration to be run before they can save records. The Analytics page can export recorded work as CSV.
- AI calls are not available until `AI_PROVIDER`, `AI_PROVIDER_API_KEY` and `AI_MODEL` are configured server-side. Supported providers in this version are OpenAI and Anthropic.
- GitHub App actions are not available until the App is installed and its server-side secrets are configured.
- MFA enrollment requires a compatible authenticator app and a live Supabase admin session. Once enrolled, protected data and Edge Functions require a verified AAL2 session.
- App Store / Play Store publishing is not automated by the Hub; release status is tracked only.
- Bug reports are stored in `hub_bugs` with severity, reproduction steps, status and project link.
- The AI endpoint enforces a server-side daily quota of 30 requests and 100,000 input characters per admin; apply the updated migration before enabling AI.

Both Edge Functions reject requests unless `HUB_APP_ORIGIN` exactly matches the browser Origin. Configure it for both functions before deployment.

The browser config may use a Supabase publishable key (preferred) or legacy anon key. The AI and GitHub Edge Functions prefer `SUPABASE_PUBLISHABLE_KEYS` (the `default` key) and fall back to the legacy `SUPABASE_ANON_KEY`. Do not put a Supabase secret/service-role key in browser files.

This setup is a starting implementation, not a completed security audit or production launch.

## Local preview
Open `development-hub/index.html`. If Supabase config is blank, the app stays in clearly labelled preview mode. Once URL and anon key are configured, only approved Hub admins can enter. Once an authenticator factor is enrolled, the sign-in gate asks for a current TOTP code; database RLS and Edge Functions independently require AAL2 for protected operations.


## Reddit integration status

Reddit is intentionally paused and there is no OAuth implementation in this branch. Reddit's current Data API Terms say an applicant must be of legal age to form a binding contract. Reddit has also announced a developer-platform transition: app registration activity is required from January 12, 2027, and remaining public API access is scheduled to end in March 2027. A legally authorized adult must independently review the current terms and any applicable migration before this project considers a Reddit connection. The Hub will not ask a minor to register an API app or accept those terms.

References:
- [Reddit Data API Terms](https://redditinc.com/policies/data-api-terms)
- [Reddit Developer app registration and migration notice](https://developers.reddit.com/app-registration)
- [Reddit Developer Terms](https://redditinc.com/policies/developer-terms)
