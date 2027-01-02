# GALENDO Development Hub — implementation and release status

## Current repository and deployment

- The Development Hub is part of the public `main` branch in `dayaprofiles123-glitch/GALENDO`.
- Hub page: https://dayaprofiles123-glitch.github.io/GALENDO/development-hub/
- The latest verified Pages deployment before this status update completed successfully on 2027-01-02 (run 29, commit `15300e18d13fb70c61c72d608951d7ae46749136`).
- A follow-up correction to the hamburger-menu JavaScript handler has now been committed separately. Its deployment and browser behavior must be verified after the next Actions run; a successful static workflow is not a substitute for a real browser test.

## Implemented in the Hub frontend

- Responsive admin workspace UI, dashboard, light/dark themes and local preview mode.
- Sidebar navigation, project filters including All Projects and Done Projects, and a collapsible/mobile hamburger navigation control.
- Project records with create, edit, delete and cloud-list/create/update/delete code paths.
- Website and app project tracking, milestones, repository/deployment metadata, version/build/release fields.
- Task Manager with search, status/priority filters, create, edit, complete/reopen and delete code paths.
- Client Workspace with linked project notes, search, create, edit and delete code paths.
- Own Products catalogue with create, edit and delete code paths.
- Quality Lab with bug reports, severity/status tracking, edit/resolve/delete and test-run history.
- Manual release-readiness checklist; this is not an automated browser or security scanner.
- Roadmap progress, notifications, development time entries, CSV export and dashboard audit-log views.
- Private asset upload/list/open/delete code paths, with a 10 MB size cap and a restricted file-type list that excludes active SVG files.
- Admin authentication gate, TOTP MFA setup, password reset/change controls, read-only backend readiness diagnostics and MFA-gated protected-data policies.
- JSON exports and browser-local preview mode. In cloud mode, localStorage is limited to UI preferences and demo-checklist state; private cloud records are not intended to be cached there.
- AI Assistant interface and server-side adapters for OpenAI and Anthropic, with a database-backed daily quota. The adapters are code only; no AI provider is connected.
- GitHub App read views and limited confirmed write-action code paths. No GitHub App is connected.

## What has not been connected or verified

- No Supabase project is configured in `supabase-config.js`; the URL and key fields are blank.
- The SQL migration has not been applied to a live Supabase project. Cloud CRUD, RLS, private storage, MFA enforcement against a real service, backup/restore and end-to-end persistence have not been verified.
- No AI provider credentials or model are configured. AI requests are unavailable. Do not add a paid provider or billing under the current zero-spending requirement.
- No GitHub App installation or server-side secrets are configured. GitHub integration cards/code do not mean the account is connected.
- The static GitHub Pages site cannot safely store server secrets or run Supabase Edge Functions.
- The Quality Lab checklist is manual; no automated browser, mobile, performance, accessibility or penetration-test engine is connected.
- App Store / Play Store submissions, release publishing and deployment automation are not implemented.
- Reddit integration remains paused and is not part of the current work.

## Zero-spending operating rule

The project must remain at ₹0 spend:
- Use GitHub Free and GitHub Pages Free features only.
- Do not activate paid plans, subscriptions, trials with auto-renew, paid AI APIs or paid hosting.
- Do not enter billing details or enable a service that could incur charges.
- If a provider requires billing or paid usage to continue, leave that integration disabled.
- Prefer local preview and browser-local sample data until a genuinely free, guardian-reviewed backend option is available.

## Safe future setup gates

Any future external account or service setup must be reviewed and carried out with a parent/guardian:
1. Review the current provider terms, age requirements, free-tier limits, privacy and billing settings.
2. Confirm that no paid plan, auto-renewal or charge can be triggered.
3. Only then consider a backend. Keep service-role keys, provider keys, GitHub App private keys and passwords out of browser files, source control and chat.
4. Deploy server functions only through the provider's supported secure environment.
5. Test admin-only access, MFA, RLS, real CRUD, storage, export and backup/restore before storing any real customer information.
6. Test the Hub in desktop and mobile browsers and complete an independent security review before treating it as production-ready.

This project is an implemented frontend plus backend scaffolding, not a completed production system or security audit. Do not claim external services are connected unless an actual connection and end-to-end test have been verified.
