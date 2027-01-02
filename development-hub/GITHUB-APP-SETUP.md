# GALENDO Development Hub — GitHub App setup (read-only)

The Hub's GitHub panel uses a GitHub App through a Supabase Edge Function. It does not store a GitHub token in browser storage and it does not push commits, create branches, open pull requests, or modify repositories.

## Required GitHub App permissions

Create the App from the GitHub owner account that controls the repositories. Have a parent/guardian help manage the account and review settings if needed.

Set repository permissions to:
- Metadata: Read-only (required by GitHub)
- Contents: Read-only (for branch and commit lists)
- Actions: Read-only (for workflow run status)
- Issues: Read-only (for issue lists)
- Pull requests: Read-only (for pull request lists)

Do not grant Contents write, Actions write, Administration, or other write permissions for this first version. Install the App only on the repositories that the Hub needs to inspect.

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

The GitHub App installation token is generated on the server for each request and is never returned to the browser. Every request checks the user's Supabase session and `public.is_hub_admin()`.

## Not included yet

Write operations are deliberately not available. Branch creation, code updates, pull requests, deployment triggers, webhook events, repository file browsing, and per-user GitHub account linking need a separate permission review and security test before they are enabled.
