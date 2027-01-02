# GALENDO Development Hub — implementation and release status

## Implemented in the feature branch

The Hub frontend and backend scaffolding include:

- Responsive admin workspace UI, dashboard, light/dark themes and local preview mode.
- Project records with create, edit, delete and cloud-list/create/update/delete code paths.
- App and website project tracking, milestones and repository/deployment metadata.
- Task Manager with search, status/priority filters, create, edit, complete/reopen and delete code paths.
- Client Workspace with linked project notes, search, create, edit and delete code paths.
- Own Products catalogue with create, edit and delete code paths.
- Quality Lab with bug reports, severity/status tracking, edit/resolve/delete and test-run history.
- Manual release-readiness checklist; this is not an automated browser or security scanner.
- Roadmap progress, notifications, development time entries, CSV export and dashboard audit-log views.
- Private asset upload/list/open/delete code paths, with a 10 MB size cap, a restricted file-type list that excludes active SVG files, and a cleanup attempt if metadata creation fails after upload.
- Admin authentication gate, TOTP MFA setup, password reset/change controls, read-only backend readiness diagnostics and MFA-gated protected data policies.
- JSON exports and a browser-local preview mode. Once cloud mode is active, localStorage is scrubbed to UI preferences and demo-checklist state only; private cloud records are not cached there.
- AI Assistant interface and server-side provider adapters for OpenAI and Anthropic, with an atomic database-backed daily quota of 30 requests or 100,000 input characters per admin. API credentials are server-side only.
- GitHub App read views (repositories, branches, commits, workflow runs, issues, PRs and text-file browsing) plus confirmed, MFA-protected branch creation, issue creation and PR creation.

## What the automated check proves

The GitHub Actions workflow runs static validation of the HTML/JavaScript syntax and checks for key security/configuration patterns in the Hub, database migration and Edge Functions. The latest successful run is linked from the repository's Actions page. This is not a live browser test, penetration test, provider integration test, or database/RLS verification.

## Not live-connected or not fully verified

- No Supabase project has been configured in the browser config and no remote migration/Edge Function deployment has been verified. Apply the updated migration to create the AI quota ledger before AI requests can run.
- Cloud CRUD code paths exist. The Preferences page now includes a read-only backend check for the signed-in admin, MFA state, required database tables and private file storage. End-to-end write/persistence, Row Level Security and backup/restore still need tests against a real Supabase project.
- OpenAI and Anthropic adapters are implemented, but no provider credentials/model have been configured or tested. Usage may incur provider charges.
- GitHub App code is implemented, but the App installation, its permissions and server secrets have not been configured or exercised end-to-end.
- The feature branch is a preview/development branch. It has not been merged into `main` or deployed as the live GALENDO website.
- The Quality Lab checklist is manual; no automatic browser, mobile, performance, accessibility or penetration test engine is connected.
- App Store / Play Store submissions, release publishing, and deployment automation are not implemented.
- Reddit is paused: its Data API terms require legal contracting eligibility, and its developer platform is transitioning during January–March 2027. Any future integration must be reviewed by a legally authorized adult and use a supported platform path. No Reddit OAuth connection is included.

## Required go-live gates

1. An adult/guardian who is authorized to manage the project reviews Supabase, GitHub, AI provider costs and relevant service terms.
2. Create/configure the Supabase project; run the SQL migration; create the intended admin Auth account; add its UID to `hub_admins`.
3. Configure only the browser-safe Supabase project URL and publishable/anon key in `supabase-config.js`.
4. Deploy the AI and GitHub Edge Functions with the required JWT settings; configure exact `HUB_APP_ORIGIN`, provider and GitHub App secrets in Supabase's server-side secrets manager.
5. Enroll and verify admin TOTP MFA. Test that a non-admin and an AAL1 session cannot access protected data or Edge Function actions.
6. Test real CRUD, storage, export, backup/restore, GitHub read/write permissions and AI provider error/timeout behavior.
7. Run manual desktop/mobile, accessibility and performance checks, then complete an independent security review.
8. Only after all checks pass, decide whether to merge/deploy. The main GALENDO site remains unchanged until that decision.

## Important safety rules

- Never put passwords, OAuth tokens, API keys, GitHub App private keys, Supabase secret/service-role keys or private customer data in chat, HTML, browser storage or source control.
- Do not store real client data until secure cloud setup and an adult-approved business process are in place.
- Never claim a provider is connected merely because a setup card or adapter exists.
