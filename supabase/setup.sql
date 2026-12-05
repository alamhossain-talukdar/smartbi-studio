-- =====================================================================
-- SmartBI Studio — Supabase setup (run ONCE in Supabase → SQL Editor)
-- Creates: profiles, datasets, dashboards, dashboard_shares
-- + Row Level Security so every user only sees what they own or what
--   was shared with them (viewer / editor), or dashboards made public.
-- Safe to run again (drops & recreates policies / functions).
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------- tables ---------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text unique,
  full_name text,
  created_at timestamptz not null default now()
);

create table if not exists public.datasets (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null default 'Dataset',
  columns jsonb not null default '[]'::jsonb,
  rows jsonb not null default '[]'::jsonb,
  row_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.dashboards (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  owner_email text,
  name text not null default 'Dashboard',
  config jsonb not null default '{}'::jsonb,          -- widgets, layout, filters …
  dataset_id uuid references public.datasets (id) on delete set null,
  is_public boolean not null default false,           -- "anyone with the link can view"
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.dashboard_shares (
  dashboard_id uuid not null references public.dashboards (id) on delete cascade,
  email text not null,
  role text not null default 'viewer' check (role in ('viewer', 'editor')),
  created_at timestamptz not null default now(),
  primary key (dashboard_id, email)
);

create index if not exists dashboards_owner_idx on public.dashboards (owner_id);
create index if not exists shares_email_idx on public.dashboard_shares (lower(email));

-- ---------- helper functions (security definer: avoid RLS recursion) ---
create or replace function public.current_email() returns text
language sql stable as $$ select lower(coalesce(auth.jwt() ->> 'email', '')) $$;

create or replace function public.can_view_dashboard(d uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.dashboards db
    where db.id = d
      and (db.is_public
           or db.owner_id = auth.uid()
           or exists (select 1 from public.dashboard_shares s
                      where s.dashboard_id = db.id and lower(s.email) = public.current_email()))
  )
$$;

create or replace function public.can_edit_dashboard(d uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.dashboards db
    where db.id = d
      and (db.owner_id = auth.uid()
           or exists (select 1 from public.dashboard_shares s
                      where s.dashboard_id = db.id and lower(s.email) = public.current_email() and s.role = 'editor'))
  )
$$;

create or replace function public.is_dashboard_owner(d uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.dashboards where id = d and owner_id = auth.uid())
$$;

create or replace function public.can_view_dataset(ds uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.datasets where id = ds and owner_id = auth.uid())
      or exists (select 1 from public.dashboards db where db.dataset_id = ds and public.can_view_dashboard(db.id))
$$;

create or replace function public.can_edit_dataset(ds uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.datasets where id = ds and owner_id = auth.uid())
      or exists (select 1 from public.dashboards db where db.dataset_id = ds and public.can_edit_dashboard(db.id))
$$;

-- editors may change content, but only the owner may change owner / public flag
create or replace function public.protect_dashboard_owner_fields() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.owner_id is distinct from old.owner_id then
    raise exception 'The owner of a dashboard cannot be changed';
  end if;
  if new.is_public is distinct from old.is_public and old.owner_id <> auth.uid() then
    raise exception 'Only the owner can change public link sharing';
  end if;
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists dashboards_protect on public.dashboards;
create trigger dashboards_protect before update on public.dashboards
  for each row execute function public.protect_dashboard_owner_fields();

create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$ begin new.updated_at := now(); return new; end $$;
drop trigger if exists datasets_touch on public.datasets;
create trigger datasets_touch before update on public.datasets
  for each row execute function public.touch_updated_at();

-- profile row for every new user
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, lower(new.email), coalesce(new.raw_user_meta_data ->> 'full_name', ''))
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- row level security ----------------------------------------
alter table public.profiles enable row level security;
alter table public.datasets enable row level security;
alter table public.dashboards enable row level security;
alter table public.dashboard_shares enable row level security;

drop policy if exists "profiles: read own" on public.profiles;
create policy "profiles: read own" on public.profiles for select using (id = auth.uid());
drop policy if exists "profiles: update own" on public.profiles;
create policy "profiles: update own" on public.profiles for update using (id = auth.uid());

drop policy if exists "dashboards: view" on public.dashboards;
create policy "dashboards: view" on public.dashboards for select using (public.can_view_dashboard(id));
drop policy if exists "dashboards: create" on public.dashboards;
create policy "dashboards: create" on public.dashboards for insert to authenticated with check (owner_id = auth.uid());
drop policy if exists "dashboards: edit" on public.dashboards;
create policy "dashboards: edit" on public.dashboards for update to authenticated using (public.can_edit_dashboard(id)) with check (public.can_edit_dashboard(id));
drop policy if exists "dashboards: delete" on public.dashboards;
create policy "dashboards: delete" on public.dashboards for delete to authenticated using (owner_id = auth.uid());

drop policy if exists "shares: view" on public.dashboard_shares;
create policy "shares: view" on public.dashboard_shares for select to authenticated
  using (public.is_dashboard_owner(dashboard_id) or lower(email) = public.current_email());
drop policy if exists "shares: owner adds" on public.dashboard_shares;
create policy "shares: owner adds" on public.dashboard_shares for insert to authenticated with check (public.is_dashboard_owner(dashboard_id));
drop policy if exists "shares: owner changes" on public.dashboard_shares;
create policy "shares: owner changes" on public.dashboard_shares for update to authenticated using (public.is_dashboard_owner(dashboard_id)) with check (public.is_dashboard_owner(dashboard_id));
drop policy if exists "shares: owner removes" on public.dashboard_shares;
create policy "shares: owner removes" on public.dashboard_shares for delete to authenticated using (public.is_dashboard_owner(dashboard_id));

drop policy if exists "datasets: view" on public.datasets;
create policy "datasets: view" on public.datasets for select using (public.can_view_dataset(id));
drop policy if exists "datasets: create" on public.datasets;
create policy "datasets: create" on public.datasets for insert to authenticated with check (owner_id = auth.uid());
drop policy if exists "datasets: edit" on public.datasets;
create policy "datasets: edit" on public.datasets for update to authenticated using (public.can_edit_dataset(id)) with check (public.can_edit_dataset(id));
drop policy if exists "datasets: delete" on public.datasets;
create policy "datasets: delete" on public.datasets for delete to authenticated using (owner_id = auth.uid());

-- ---------- privileges -------------------------------------------------
grant usage on schema public to anon, authenticated;
grant select on public.dashboards, public.datasets to anon;            -- public links (RLS still applies)
grant select, insert, update, delete on public.dashboards, public.datasets, public.dashboard_shares to authenticated;
grant select, update on public.profiles to authenticated;
grant execute on function public.can_view_dashboard(uuid), public.can_edit_dashboard(uuid), public.is_dashboard_owner(uuid),
  public.can_view_dataset(uuid), public.can_edit_dataset(uuid), public.current_email() to anon, authenticated;
