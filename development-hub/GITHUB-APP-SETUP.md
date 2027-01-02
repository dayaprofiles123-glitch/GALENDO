# GALENDO Development Hub — GitHub App setup

The Hub uses a server-side GitHub App through a Supabase Edge Function. GitHub installation tokens and private keys are never sent to the browser. Read actions and a small set of confirmed write actions are available after admin MFA.

## Permissions

Install the GitHub App only on the repositories that the Hub needs to inspect. Have the repository owner and a parent/guardian review the requested permissions.

- Metadata: Read-only (required).
- Contents: Read-only for source browsing; Read and write only if the Hub must create branches.
- Actions: Read-only (workflow-run summaries).
- Issues: Read-only for issue lists; Read and write only if the Hub must create issues.
- Pull requests: Read-only for pull-request lists; Read and write only if the Hub must create pull requests.

Do not grant Administration, Actions write, webhook management, or unrelated permissions. The current Hub does not need repository deletion, branch deletion, code-file commits, PR merging, review submission, issue editing, or workflow dispatch.

## Server configuration

Set these values only in the Supabase Edge Function secrets manager:

- `GITHUB_APP_ID`
- `GITHUB_APP_PRIVATE_KEY` (PEM)
- `GITHUB_APP_INSTALLATION_ID`
- `HUB_APP_ORIGIN` (exact browser origin, without a path or trailing slash)

The function also needs Supabase's hosted `SUPABASE_URL` and either `SUPABASE_PUBLISHABLE_KEYS` (preferred; the `default` key) or the legacy `SUPABASE_ANON_KEY` environment value. The function validates the signed-in user and `public.is_hub_admin_mfa()`. Deploy `supabase/functions/github-integration/index.ts` with JWT verification enabled.

## Supported Hub actions

**Read:** installed repositories, branches, recent commits, GitHub Actions runs, repository issues, pull requests, and text files up to 150 KB.

**Confirmed writes:** create a branch from an existing source branch; create an issue; create a draft or regular pull request between two branches. Every write action uses an explicit confirmation in the UI and requires a verified admin MFA session. GitHub App permissions must also allow the requested action.

## Not implemented

Direct file commits/updates, issue editing/comments, PR editing/merging/reviews, branch deletion, workflow dispatch, release publishing, webhooks, and per-user GitHub OAuth. Some advanced GitHub workflows should continue in GitHub's own interface rather than being recreated in the Hub.

Never paste personal access tokens, App private keys, passwords, or other secrets into the Hub UI or a chat.
