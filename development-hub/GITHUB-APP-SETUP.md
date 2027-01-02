# GALENDO Development Hub — GitHub App setup

The Hub's GitHub panel uses a GitHub App through a Supabase Edge Function. It does not store a GitHub token in browser storage. Limited write actions are available only after explicit confirmation and admin MFA.

## Required GitHub App permissions

Create the App from the GitHub owner account that controls the repositories. Have a parent/guardian help manage the account and review settings if needed.

Set repository permissions to:
- Metadata: Read-only (required by GitHub)
- Contents: Read-only for browsing, or **Read and write** only if branch creation is needed
- Actions: Read-only (for workflow run status)
- Issues: Read-only for lists, or **Read and write** only if issue creation is needed
- Pull requests: Read-only for lists, or **Read and write** only if creating PRs is needed

Do not grant Actions write, Administration, or unrelated write permissions. If only browsing, keep Contents and Pull requests read-only. For branch creation, Contents write is required; for PR creation, Pull requests write is required. Have a parent/guardian review permission changes before installation. Install the App only on the repositories that the Hub needs to inspect.

## Supabase server secrets

Keep all values below in the Supabase Edge Function secrets manager. Never put the private key in `development-hub/supabase-config.js`, HTML, localStorage, or chat.

- `GITHUB_APP_ID`: the GitHub App ID.
- `GITHUB_APP_PRIVATE_KEY`: the PEM private key downloaded for the App.
- `GITHUB_APP_INSTALLATION_ID`: the installation ID for the owner/repositories.
- `HUB_APP_ORIGIN`: the exact origin of the Hub page, for example `https://dayaprofiles123-glitch.github.io` (no path or trailing slash).

Also ensure the Supabase Edge Function has its built-in `SUPABASE_URL` and `SUPABASE_ANON_KEY` environment values. Deploy `supabase/functions/github-integration/index.ts` with JWT verification enabled.

## Hub actions currently supported

- List repositories installed for this GitHub App.
- List branches in one repository.
- List recent commits in one repository.
- List recent GitHub Actions workflow runs in one repository.
- List repository issues and pull requests (read-only).
- Create a new branch from an existing branch (requires Contents write).
- Create a draft or regular pull request between two branches (requires Pull requests write).
- Create an issue (requires Issues write).

The GitHub App installation token is generated on the server for each request and is never returned to the browser. Every request checks the user's Supabase session and `public.is_hub_admin()`.

## Not included yet

Not included: direct code-file commits/updates, PR merging/review submission, issue creation/editing, workflow dispatch, deployment triggers, webhooks and per-user OAuth. Branch creation and PR creation are limited to explicit, confirmed admin actions; no branch deletion or merge action is exposed.
