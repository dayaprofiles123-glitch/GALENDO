-- GALENDO Developer Platform: additive multi-tenant foundation
-- STATUS: PREPARATION ONLY. This file has NOT been applied to any Supabase project.
-- Review with a parent/guardian and run only in a disposable test project first.
-- No service-role keys or other secrets belong in browser code.

begin;

create table if not exists public.platform_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.platform_workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 100),
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.platform_workspace_members (
  workspace_id uuid not null references public.platform_workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner','admin','member','viewer')),
  created_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);

create table if not exists public.platform_projects (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.platform_workspaces(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 160),
  description text not null default '',
  status text not null default 'planned',
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, workspace_id)
);

create table if not exists public.platform_tasks (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.platform_workspaces(id) on delete cascade,
  project_id uuid,
  title text not null check (length(trim(title)) between 1 and 200),
  description text not null default '',
  status text not null default 'todo',
  assigned_to uuid references auth.users(id) on delete set null,
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint platform_tasks_project_workspace_fk
    foreign key (project_id, workspace_id)
    references public.platform_projects(id, workspace_id) on delete cascade
);

create table if not exists public.platform_clients (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.platform_workspaces(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 160),
  notes text not null default '',
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.platform_products (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.platform_workspaces(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 160),
  description text not null default '',
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists platform_workspace_members_user_idx
  on public.platform_workspace_members(user_id);
create index if not exists platform_projects_workspace_idx
  on public.platform_projects(workspace_id, created_at desc);
create index if not exists platform_tasks_workspace_idx
  on public.platform_tasks(workspace_id, created_at desc);
create index if not exists platform_clients_workspace_idx
  on public.platform_clients(workspace_id, created_at desc);
create index if not exists platform_products_workspace_idx
  on public.platform_products(workspace_id, created_at desc);

create or replace function public.platform_is_workspace_member(target_workspace uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.platform_workspace_members m
    where m.workspace_id = target_workspace
      and m.user_id = (select auth.uid())
  );
$$;

create or replace function public.platform_has_workspace_role(
  target_workspace uuid,
  allowed_roles text[]
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.platform_workspace_members m
    where m.workspace_id = target_workspace
      and m.user_id = (select auth.uid())
      and m.role = any(allowed_roles)
  );
$$;

revoke all on function public.platform_is_workspace_member(uuid) from public;
revoke all on function public.platform_has_workspace_role(uuid, text[]) from public;
grant execute on function public.platform_is_workspace_member(uuid) to authenticated;
grant execute on function public.platform_has_workspace_role(uuid, text[]) to authenticated;

-- A workspace creator automatically becomes its first owner.
create or replace function public.platform_add_workspace_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.platform_workspace_members(workspace_id, user_id, role)
  values (new.id, new.created_by, 'owner')
  on conflict (workspace_id, user_id) do nothing;
  return new;
end;
$$;

drop trigger if exists platform_workspace_owner_after_insert on public.platform_workspaces;
create trigger platform_workspace_owner_after_insert
after insert on public.platform_workspaces
for each row execute function public.platform_add_workspace_owner();

-- Prevent accidental removal or demotion of the last workspace owner.
create or replace function public.platform_prevent_last_owner_removal()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.role = 'owner' then
    if tg_op = 'DELETE' then
      if exists (select 1 from public.platform_workspaces w where w.id = old.workspace_id)
         and not exists (
           select 1 from public.platform_workspace_members m
           where m.workspace_id = old.workspace_id
             and m.user_id <> old.user_id and m.role = 'owner'
         ) then
        raise exception 'A workspace must keep at least one owner.';
      end if;
    elsif new.role <> 'owner' then
      if exists (select 1 from public.platform_workspaces w where w.id = old.workspace_id)
         and not exists (
           select 1 from public.platform_workspace_members m
           where m.workspace_id = old.workspace_id
             and m.user_id <> old.user_id and m.role = 'owner'
         ) then
        raise exception 'A workspace must keep at least one owner.';
      end if;
    end if;
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

drop trigger if exists platform_keep_workspace_owner on public.platform_workspace_members;
create trigger platform_keep_workspace_owner
before update or delete on public.platform_workspace_members
for each row execute function public.platform_prevent_last_owner_removal();

-- Keep a minimal profile row for each newly-created auth user.
create or replace function public.platform_create_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.platform_profiles(id, display_name)
  values (new.id, nullif(trim(new.raw_user_meta_data ->> 'name'), ''))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists platform_profile_after_signup on auth.users;
create trigger platform_profile_after_signup
after insert on auth.users
for each row execute function public.platform_create_profile();

alter table public.platform_profiles enable row level security;
alter table public.platform_workspaces enable row level security;
alter table public.platform_workspace_members enable row level security;
alter table public.platform_projects enable row level security;
alter table public.platform_tasks enable row level security;
alter table public.platform_clients enable row level security;
alter table public.platform_products enable row level security;

-- Profiles are visible/editable only by their own signed-in user.
drop policy if exists platform_profiles_select_self on public.platform_profiles;
create policy platform_profiles_select_self on public.platform_profiles
for select to authenticated using (id = (select auth.uid()));
drop policy if exists platform_profiles_update_self on public.platform_profiles;
create policy platform_profiles_update_self on public.platform_profiles
for update to authenticated using (id = (select auth.uid()))
with check (id = (select auth.uid()));

-- Workspace membership controls workspace visibility and administration.
drop policy if exists platform_workspaces_select_member on public.platform_workspaces;
create policy platform_workspaces_select_member on public.platform_workspaces
for select to authenticated using (public.platform_is_workspace_member(id));
drop policy if exists platform_workspaces_insert_creator on public.platform_workspaces;
create policy platform_workspaces_insert_creator on public.platform_workspaces
for insert to authenticated with check (created_by = (select auth.uid()));
drop policy if exists platform_workspaces_update_admin on public.platform_workspaces;
create policy platform_workspaces_update_admin on public.platform_workspaces
for update to authenticated
using (public.platform_has_workspace_role(id, array['owner','admin']))
with check (public.platform_has_workspace_role(id, array['owner','admin']));
drop policy if exists platform_workspaces_delete_owner on public.platform_workspaces;
create policy platform_workspaces_delete_owner on public.platform_workspaces
for delete to authenticated
using (public.platform_has_workspace_role(id, array['owner']));

drop policy if exists platform_members_select_workspace on public.platform_workspace_members;
create policy platform_members_select_workspace on public.platform_workspace_members
for select to authenticated
using (
  user_id = (select auth.uid())
  or public.platform_has_workspace_role(workspace_id, array['owner','admin'])
);
drop policy if exists platform_members_insert_admin on public.platform_workspace_members;
create policy platform_members_insert_admin on public.platform_workspace_members
for insert to authenticated
with check (public.platform_has_workspace_role(workspace_id, array['owner','admin']));
drop policy if exists platform_members_update_admin on public.platform_workspace_members;
create policy platform_members_update_admin on public.platform_workspace_members
for update to authenticated
using (public.platform_has_workspace_role(workspace_id, array['owner','admin']))
with check (public.platform_has_workspace_role(workspace_id, array['owner','admin']));
drop policy if exists platform_members_delete_admin_or_self on public.platform_workspace_members;
create policy platform_members_delete_admin_or_self on public.platform_workspace_members
for delete to authenticated
using (
  user_id = (select auth.uid())
  or public.platform_has_workspace_role(workspace_id, array['owner','admin'])
);

-- Workspace data: all members can read; owners/admins/members can write;
-- viewers are read-only. workspace_id is always checked by RLS.
drop policy if exists platform_projects_select_member on public.platform_projects;
create policy platform_projects_select_member on public.platform_projects
for select to authenticated using (public.platform_is_workspace_member(workspace_id));
drop policy if exists platform_projects_insert_editor on public.platform_projects;
create policy platform_projects_insert_editor on public.platform_projects
for insert to authenticated with check (
  created_by = (select auth.uid())
  and public.platform_has_workspace_role(workspace_id, array['owner','admin','member'])
);
drop policy if exists platform_projects_update_editor on public.platform_projects;
create policy platform_projects_update_editor on public.platform_projects
for update to authenticated
using (public.platform_has_workspace_role(workspace_id, array['owner','admin','member']))
with check (public.platform_has_workspace_role(workspace_id, array['owner','admin','member']));
drop policy if exists platform_projects_delete_admin on public.platform_projects;
create policy platform_projects_delete_admin on public.platform_projects
for delete to authenticated
using (public.platform_has_workspace_role(workspace_id, array['owner','admin']));

drop policy if exists platform_tasks_select_member on public.platform_tasks;
create policy platform_tasks_select_member on public.platform_tasks
for select to authenticated using (public.platform_is_workspace_member(workspace_id));
drop policy if exists platform_tasks_insert_editor on public.platform_tasks;
create policy platform_tasks_insert_editor on public.platform_tasks
for insert to authenticated with check (
  created_by = (select auth.uid())
  and public.platform_has_workspace_role(workspace_id, array['owner','admin','member'])
);
drop policy if exists platform_tasks_update_editor on public.platform_tasks;
create policy platform_tasks_update_editor on public.platform_tasks
for update to authenticated
using (public.platform_has_workspace_role(workspace_id, array['owner','admin','member']))
with check (public.platform_has_workspace_role(workspace_id, array['owner','admin','member']));
drop policy if exists platform_tasks_delete_admin on public.platform_tasks;
create policy platform_tasks_delete_admin on public.platform_tasks
for delete to authenticated
using (public.platform_has_workspace_role(workspace_id, array['owner','admin']));

drop policy if exists platform_clients_select_member on public.platform_clients;
create policy platform_clients_select_member on public.platform_clients
for select to authenticated using (public.platform_is_workspace_member(workspace_id));
drop policy if exists platform_clients_insert_editor on public.platform_clients;
create policy platform_clients_insert_editor on public.platform_clients
for insert to authenticated with check (
  created_by = (select auth.uid())
  and public.platform_has_workspace_role(workspace_id, array['owner','admin','member'])
);
drop policy if exists platform_clients_update_editor on public.platform_clients;
create policy platform_clients_update_editor on public.platform_clients
for update to authenticated
using (public.platform_has_workspace_role(workspace_id, array['owner','admin','member']))
with check (public.platform_has_workspace_role(workspace_id, array['owner','admin','member']));
drop policy if exists platform_clients_delete_admin on public.platform_clients;
create policy platform_clients_delete_admin on public.platform_clients
for delete to authenticated
using (public.platform_has_workspace_role(workspace_id, array['owner','admin']));

drop policy if exists platform_products_select_member on public.platform_products;
create policy platform_products_select_member on public.platform_products
for select to authenticated using (public.platform_is_workspace_member(workspace_id));
drop policy if exists platform_products_insert_editor on public.platform_products;
create policy platform_products_insert_editor on public.platform_products
for insert to authenticated with check (
  created_by = (select auth.uid())
  and public.platform_has_workspace_role(workspace_id, array['owner','admin','member'])
);
drop policy if exists platform_products_update_editor on public.platform_products;
create policy platform_products_update_editor on public.platform_products
for update to authenticated
using (public.platform_has_workspace_role(workspace_id, array['owner','admin','member']))
with check (public.platform_has_workspace_role(workspace_id, array['owner','admin','member']));
drop policy if exists platform_products_delete_admin on public.platform_products;
create policy platform_products_delete_admin on public.platform_products
for delete to authenticated
using (public.platform_has_workspace_role(workspace_id, array['owner','admin']));

grant select, update on public.platform_profiles to authenticated;
grant select, insert, update, delete on
  public.platform_workspaces,
  public.platform_workspace_members,
  public.platform_projects,
  public.platform_tasks,
  public.platform_clients,
  public.platform_products
to authenticated;

commit;
