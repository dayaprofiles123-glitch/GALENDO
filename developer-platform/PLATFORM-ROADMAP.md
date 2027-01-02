# GALENDO Developer Platform — Roadmap

## Product direction
Turn the current GALENDO Development Hub into a reusable developer platform with separate, private workspaces.

## Phase 1 — Public information website
- [x] Publish an indexable product information page.
- [x] Describe the existing dashboard honestly as an early preview.
- [x] Link to the current Development Hub.
- [x] Add canonical, description, Open Graph metadata and sitemap entry.

## Phase 2 — Multi-user architecture (not yet implemented)
- [ ] Choose an authentication provider and confirm its current free-tier terms with a parent/guardian.
- [ ] Create user profiles and workspace membership records.
- [ ] Enforce ownership and workspace isolation with database Row Level Security.
- [ ] Add roles: owner, admin, member, viewer.
- [ ] Ensure every query and storage operation is scoped to the signed-in workspace.
- [ ] Add account recovery, session controls and audit logging.

## Phase 3 — Reusable workspaces
- [ ] Workspace onboarding and setup.
- [ ] Project/task/product/client data scoped to workspace.
- [ ] Invitations and team collaboration with explicit permissions.
- [ ] Export and account deletion workflows.

## Phase 4 — Security and release
- [ ] Threat model and privacy review.
- [ ] Automated authorization tests proving one user cannot read or change another workspace's data.
- [ ] Manual browser and mobile QA.
- [ ] Independent security review before handling real user data.
- [ ] Only then consider public account registration.

## Implementation progress (2027-01-02)
- [x] Draft an additive multi-tenant SQL foundation in `multi-tenant-foundation.sql` (profiles, workspaces, memberships, projects, tasks, clients, products, and initial Row Level Security policies).
- [ ] Review and test the SQL in a disposable Supabase project before applying it anywhere.
- [ ] Connect Supabase and configure the public browser URL/anon key only after the project is approved; never expose service-role or provider secrets.
- [ ] Add automated two-user isolation tests and complete review of owner/member lifecycle rules before enabling sign-ups.

## Important status
The current Hub's backend adapter and SQL are a starting scaffold, not a completed multi-tenant backend. Supabase is not connected. Individual accounts, private workspaces and tenant isolation are not implemented or verified. The public page is informational only; it does not collect sign-ups or personal data.

## Cost guardrail
Keep development within the owner's zero-spending rule. Do not enable billing, paid plans, paid AI APIs, subscriptions or auto-renewing trials. If a provider requires payment details or paid usage, stop and review with a parent/guardian before proceeding.
