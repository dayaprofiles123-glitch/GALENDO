-- GALENDO DEVELOPMENT HUB: private admin-only database
create extension if not exists pgcrypto;

create table if not exists public.hub_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'admin' check (role = 'admin'),
  created_at timestamptz not null default now()
);

create or replace function public.is_hub_admin()
returns boolean
language sql
stable
security definer
set search_path = public, auth
as $$
  select exists (
    select 1 from public.hub_admins
    where user_id = (select auth.uid()) and role = 'admin'
  );
$$;
revoke all on function public.is_hub_admin() from public;
grant execute on function public.is_hub_admin() to authenticated;

create or replace function public.is_hub_admin_mfa()
returns boolean
language sql
stable
security definer
set search_path = public, auth
as $$
  select public.is_hub_admin()
    and coalesce((select auth.jwt()->>'aal'), 'aal1') = 'aal2';
$$;
revoke all on function public.is_hub_admin_mfa() from public;
grant execute on function public.is_hub_admin_mfa() to authenticated;

create table if not exists public.hub_projects (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  project_type text not null check (project_type in ('website','android_app','ios_app','web_app','internal_product','other')),
  description text not null default '',
  status text not null default 'planning' check (status in ('planning','in_progress','on_hold','completed')),
  priority text not null default 'medium' check (priority in ('low','medium','high','urgent')),
  target_date date,
  app_version text not null default '0.1.0',
  build_number integer not null default 1 check (build_number >= 1),
  release_status text not null default 'development' check (release_status in ('development','internal_testing','beta','submitted','released','rejected')),
  repository_url text not null default '',
  deployment_url text not null default '',
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.hub_projects
  add column if not exists app_version text not null default '0.1.0',
  add column if not exists build_number integer not null default 1 check (build_number >= 1),
  add column if not exists release_status text not null default 'development' check (release_status in ('development','internal_testing','beta','submitted','released','rejected')),
  add column if not exists repository_url text not null default '',
  add column if not exists deployment_url text not null default '';

create table if not exists public.hub_tasks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references public.hub_projects(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 180),
  description text not null default '',
  status text not null default 'todo' check (status in ('todo','doing','blocked','done')),
  priority text not null default 'medium' check (priority in ('low','medium','high','urgent')),
  due_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.hub_clients (
  id uuid primary key default gen_random_uuid(),
  display_name text not null check (char_length(display_name) between 1 and 120),
  organization text not null default '',
  project_id uuid references public.hub_projects(id) on delete set null,
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.hub_clients
  add column if not exists project_id uuid references public.hub_projects(id) on delete set null;

create table if not exists public.hub_products (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  description text not null default '',
  lifecycle text not null default 'planned' check (lifecycle in ('planned','in_development','testing','released','paused')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.hub_assets (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references public.hub_projects(id) on delete set null,
  file_name text not null,
  storage_path text not null unique,
  content_type text,
  created_at timestamptz not null default now()
);

create table if not exists public.hub_test_runs (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references public.hub_projects(id) on delete cascade,
  title text not null,
  result text not null default 'not_run' check (result in ('not_run','passed','failed','blocked')),
  notes text not null default '',
  tested_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.hub_bugs (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references public.hub_projects(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 180),
  description text not null default '',
  steps_to_reproduce text not null default '',
  severity text not null default 'medium' check (severity in ('low','medium','high','critical')),
  status text not null default 'open' check (status in ('open','triaged','in_progress','fixed','closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.hub_project_milestones (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.hub_projects(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 180),
  due_date date,
  status text not null default 'planned' check (status in ('planned','in_progress','completed','blocked')),
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.hub_roadmap_progress (
  id uuid primary key default gen_random_uuid(),
  phase_index integer not null check (phase_index between 0 and 12),
  item_index integer not null check (item_index >= 0),
  item_text text not null check (char_length(item_text) between 1 and 240),
  completed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (phase_index, item_index)
);

create table if not exists public.hub_notifications (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 160),
  body text not null default '',
  notification_type text not null default 'info' check (notification_type in ('info','reminder','warning','success')),
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.hub_time_entries (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references public.hub_projects(id) on delete set null,
  task_id uuid references public.hub_tasks(id) on delete set null,
  minutes integer not null check (minutes between 1 and 1440),
  note text not null default '',
  work_date date not null default current_date,
  created_at timestamptz not null default now()
);

create table if not exists public.hub_activity_logs (
  id bigint generated always as identity primary key,
  event_type text not null,
  summary text not null,
  actor_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create or replace function public.log_hub_activity()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  insert into public.hub_activity_logs (event_type, summary, actor_id)
  values (
    lower(tg_table_name || '.' || tg_op),
    'Record ' || lower(tg_op) || ' in ' || tg_table_name,
    auth.uid()
  );
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;
revoke all on function public.log_hub_activity() from public;

do $$
declare t text;
begin
  foreach t in array array[
    'hub_projects','hub_tasks','hub_clients','hub_products','hub_assets',
    'hub_test_runs','hub_project_milestones','hub_bugs',
    'hub_roadmap_progress','hub_notifications','hub_time_entries'
  ] loop
    execute format('drop trigger if exists hub_audit_activity on public.%I', t);
    execute format(
      'create trigger hub_audit_activity after insert or update or delete on public.%I for each row execute function public.log_hub_activity()',
      t
    );
  end loop;
end $$;


create or replace function public.set_updated_at()
returns trigger language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

do $$
declare t text;
begin
  foreach t in array array['hub_projects','hub_tasks','hub_clients','hub_products','hub_project_milestones','hub_bugs'] loop
    execute format('drop trigger if exists set_updated_at on public.%I', t);
    execute format('create trigger set_updated_at before update on public.%I for each row execute function public.set_updated_at()', t);
  end loop;
end $$;

alter table public.hub_admins enable row level security;
alter table public.hub_projects enable row level security;
alter table public.hub_tasks enable row level security;
alter table public.hub_clients enable row level security;
alter table public.hub_products enable row level security;
alter table public.hub_assets enable row level security;
alter table public.hub_test_runs enable row level security;
alter table public.hub_bugs enable row level security;
alter table public.hub_project_milestones enable row level security;
alter table public.hub_roadmap_progress enable row level security;
alter table public.hub_notifications enable row level security;
alter table public.hub_time_entries enable row level security;
alter table public.hub_activity_logs enable row level security;

drop policy if exists "Admins can read own admin record" on public.hub_admins;
create policy "Admins can read own admin record" on public.hub_admins
for select to authenticated using (user_id = (select auth.uid()));

do $$
declare t text;
begin
  foreach t in array array['hub_projects','hub_tasks','hub_clients','hub_products','hub_assets','hub_test_runs','hub_project_milestones','hub_bugs','hub_roadmap_progress','hub_notifications','hub_time_entries'] loop
    execute format('drop policy if exists "Hub admins full access" on public.%I', t);
    execute format('create policy "Hub admins full access" on public.%I for all to authenticated using (public.is_hub_admin_mfa()) with check (public.is_hub_admin_mfa())', t);
  end loop;
end $$;

-- Activity history is intentionally append-only from trusted server code.
-- Admin browsers may read it, but cannot rewrite or erase the audit trail.
drop policy if exists "Hub admins full access" on public.hub_activity_logs;
drop policy if exists "Hub admins read activity logs" on public.hub_activity_logs;
create policy "Hub admins read activity logs" on public.hub_activity_logs
for select to authenticated using (public.is_hub_admin_mfa());

grant select on public.hub_admins, public.hub_activity_logs to authenticated;
grant select, insert, update, delete on public.hub_projects, public.hub_tasks, public.hub_clients,
  public.hub_products, public.hub_assets, public.hub_test_runs, public.hub_project_milestones, public.hub_bugs,
  public.hub_roadmap_progress, public.hub_notifications, public.hub_time_entries to authenticated;
revoke insert, update, delete on public.hub_activity_logs from anon, authenticated;
revoke all on public.hub_activity_logs_id_seq from anon, authenticated;

-- Private file bucket; object access is restricted to approved Hub admins.
insert into storage.buckets (id, name, public)
values ('galendo-hub-private', 'galendo-hub-private', false)
on conflict (id) do update set public = false;

drop policy if exists "Hub admins manage private assets" on storage.objects;
create policy "Hub admins manage private assets" on storage.objects
for all to authenticated
using (bucket_id = 'galendo-hub-private' and public.is_hub_admin_mfa())
with check (bucket_id = 'galendo-hub-private' and public.is_hub_admin_mfa());

-- Bootstrap the first admin only after the user has been created in Supabase Auth.
-- Run manually in SQL Editor, replacing the UUID with the intended admin user's Auth UID:
-- insert into public.hub_admins (user_id) values ('YOUR-AUTH-USER-UUID');


-- Server-side AI usage guard. Browser roles cannot read or mutate this ledger directly.
create table if not exists public.hub_ai_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  usage_date date not null default current_date,
  request_count integer not null default 0 check (request_count >= 0),
  input_chars integer not null default 0 check (input_chars >= 0),
  primary key (user_id, usage_date)
);
alter table public.hub_ai_usage enable row level security;
revoke all on public.hub_ai_usage from anon, authenticated;

create or replace function public.consume_hub_ai_quota(p_input_chars integer)
returns boolean
language plpgsql
security definer
set search_path = public, auth
as $$
declare consumed_count integer;
begin
  if not public.is_hub_admin_mfa() then
    raise exception 'Verified Hub administrator MFA is required.';
  end if;
  if p_input_chars is null or p_input_chars < 1 or p_input_chars > 160000 then
    return false;
  end if;
  insert into public.hub_ai_usage(user_id, usage_date, request_count, input_chars)
  values (auth.uid(), current_date, 1, p_input_chars)
  on conflict (user_id, usage_date) do update
    set request_count = public.hub_ai_usage.request_count + 1,
        input_chars = public.hub_ai_usage.input_chars + excluded.input_chars
    where public.hub_ai_usage.request_count < 30
      and public.hub_ai_usage.input_chars + excluded.input_chars <= 100000
  returning request_count into consumed_count;
  return found;
end;
$$;
revoke all on function public.consume_hub_ai_quota(integer) from public;
grant execute on function public.consume_hub_ai_quota(integer) to authenticated;
