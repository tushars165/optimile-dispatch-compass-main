-- OptiMile multi-tenant auth: tenants, profiles, role assignments.
-- Roles live in their own table (never on profiles) so users cannot grant
-- themselves access by editing their own profile row.

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------
create type public.app_role as enum (
  'super-admin',
  'tenant-admin',
  'dispatch-manager',
  'fleet-supervisor',
  'driver',
  'operations-manager'
);

create type public.tenant_status as enum ('active', 'suspended', 'archived');

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table public.tenants (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 120),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  status public.tenant_status not null default 'active',
  plan text not null default 'trial',
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  tenant_id uuid references public.tenants (id) on delete set null,
  email text not null,
  full_name text,
  phone text,
  job_title text,
  avatar_url text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index profiles_tenant_id_idx on public.profiles (tenant_id);

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  -- null only for platform-level roles (super-admin)
  tenant_id uuid references public.tenants (id) on delete cascade,
  role public.app_role not null,
  granted_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint user_roles_scope check (
    (role = 'super-admin' and tenant_id is null)
    or (role <> 'super-admin' and tenant_id is not null)
  )
);

create unique index user_roles_unique_idx
  on public.user_roles (user_id, role, coalesce(tenant_id, '00000000-0000-0000-0000-000000000000'::uuid));
create index user_roles_tenant_id_idx on public.user_roles (tenant_id);

-- ---------------------------------------------------------------------------
-- Helper functions (security definer so RLS policies can call them without
-- recursing into the tables they protect)
-- ---------------------------------------------------------------------------
create or replace function public.is_super_admin(_user_id uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.user_roles
    where user_id = _user_id and role = 'super-admin'
  );
$$;

create or replace function public.current_tenant_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select tenant_id from public.profiles where id = auth.uid();
$$;

create or replace function public.has_role(_role public.app_role, _tenant_id uuid default null)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.user_roles
    where user_id = auth.uid()
      and role = _role
      and (_tenant_id is null or tenant_id = _tenant_id)
  );
$$;

create or replace function public.is_tenant_admin(_tenant_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  -- a null tenant must not match: has_role treats null as "any tenant", which
  -- would let every tenant admin manage tenant-less users such as super admins
  select (_tenant_id is not null and public.has_role('tenant-admin', _tenant_id))
    or public.is_super_admin();
$$;

-- ---------------------------------------------------------------------------
-- updated_at maintenance
-- ---------------------------------------------------------------------------
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger tenants_touch before update on public.tenants
  for each row execute function public.touch_updated_at();
create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- New-user provisioning
--   * Invited users: the invite-user edge function attaches the tenant and
--     role afterwards with the service role, so nothing to do here.
--   * Self-service sign-up with a company_name: create the tenant and make the
--     user its tenant-admin. user_metadata is user-controlled, so it is only
--     ever trusted for names, never for roles or tenant ids.
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  _company text := nullif(trim(new.raw_user_meta_data ->> 'company_name'), '');
  _tenant_id uuid;
  _base_slug text;
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, new.email, nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''));

  if _company is not null and not coalesce((new.raw_app_meta_data ->> 'invited')::boolean, false) then
    _base_slug := trim(both '-' from regexp_replace(lower(_company), '[^a-z0-9]+', '-', 'g'));
    if _base_slug = '' then
      _base_slug := 'tenant';
    end if;

    insert into public.tenants (name, slug, created_by)
    values (_company, _base_slug || '-' || substr(replace(new.id::text, '-', ''), 1, 6), new.id)
    returning id into _tenant_id;

    update public.profiles set tenant_id = _tenant_id where id = new.id;

    insert into public.user_roles (user_id, tenant_id, role, granted_by)
    values (new.id, _tenant_id, 'tenant-admin', new.id);
  end if;

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Role management RPCs (called from the app by tenant admins)
-- ---------------------------------------------------------------------------
create or replace function public.assign_role(_user_id uuid, _role public.app_role)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  _tenant_id uuid;
begin
  if _role = 'super-admin' then
    if not public.is_super_admin() then
      raise exception 'Only super admins can grant super-admin' using errcode = '42501';
    end if;
    insert into public.user_roles (user_id, tenant_id, role, granted_by)
    values (_user_id, null, _role, auth.uid())
    on conflict do nothing;
    return;
  end if;

  select tenant_id into _tenant_id from public.profiles where id = _user_id;
  if _tenant_id is null then
    raise exception 'User does not belong to a tenant' using errcode = '22023';
  end if;
  if not public.is_tenant_admin(_tenant_id) then
    raise exception 'Not allowed to manage roles in this tenant' using errcode = '42501';
  end if;

  insert into public.user_roles (user_id, tenant_id, role, granted_by)
  values (_user_id, _tenant_id, _role, auth.uid())
  on conflict do nothing;
end;
$$;

create or replace function public.revoke_role(_user_id uuid, _role public.app_role)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  _tenant_id uuid;
begin
  if _role = 'super-admin' then
    if not public.is_super_admin() then
      raise exception 'Only super admins can revoke super-admin' using errcode = '42501';
    end if;
    if _user_id = auth.uid() then
      raise exception 'You cannot revoke your own super-admin role' using errcode = '22023';
    end if;
    delete from public.user_roles where user_id = _user_id and role = _role;
    return;
  end if;

  select tenant_id into _tenant_id from public.profiles where id = _user_id;
  if not public.is_tenant_admin(_tenant_id) then
    raise exception 'Not allowed to manage roles in this tenant' using errcode = '42501';
  end if;

  if _role = 'tenant-admin' and (
    select count(*) from public.user_roles
    where tenant_id = _tenant_id and role = 'tenant-admin'
  ) <= 1 then
    raise exception 'A tenant must keep at least one tenant admin' using errcode = '22023';
  end if;

  delete from public.user_roles
  where user_id = _user_id and tenant_id = _tenant_id and role = _role;
end;
$$;

create or replace function public.set_user_active(_user_id uuid, _active boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  _tenant_id uuid;
begin
  select tenant_id into _tenant_id from public.profiles where id = _user_id;
  if not public.is_tenant_admin(_tenant_id) then
    raise exception 'Not allowed to manage users in this tenant' using errcode = '42501';
  end if;
  if _user_id = auth.uid() then
    raise exception 'You cannot deactivate your own account' using errcode = '22023';
  end if;
  update public.profiles set is_active = _active where id = _user_id;
end;
$$;

revoke execute on function public.assign_role(uuid, public.app_role) from anon;
revoke execute on function public.revoke_role(uuid, public.app_role) from anon;
revoke execute on function public.set_user_active(uuid, boolean) from anon;
revoke execute on function public.handle_new_user() from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------
alter table public.tenants enable row level security;
alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;

-- tenants
create policy "members read own tenant" on public.tenants
  for select to authenticated
  using (id = public.current_tenant_id() or public.is_super_admin());

create policy "tenant admins update own tenant" on public.tenants
  for update to authenticated
  using (public.is_tenant_admin(id))
  with check (public.is_tenant_admin(id));

create policy "super admins insert tenants" on public.tenants
  for insert to authenticated
  with check (public.is_super_admin());

create policy "super admins delete tenants" on public.tenants
  for delete to authenticated
  using (public.is_super_admin());

-- tenant admins may rename their tenant but not change plan or status
revoke update on public.tenants from authenticated;
grant update (name) on public.tenants to authenticated;

-- profiles
create policy "read own profile" on public.profiles
  for select to authenticated
  using (id = auth.uid());

create policy "read profiles in own tenant" on public.profiles
  for select to authenticated
  using (tenant_id = public.current_tenant_id() or public.is_super_admin());

create policy "update own profile" on public.profiles
  for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- users may edit their personal fields only; tenant, email and active flag
-- change through the RPCs / edge function above
revoke update on public.profiles from authenticated;
grant update (full_name, phone, job_title, avatar_url) on public.profiles to authenticated;

-- user_roles: readable, but every write goes through the security definer RPCs
create policy "read own roles" on public.user_roles
  for select to authenticated
  using (user_id = auth.uid());

create policy "tenant admins read tenant roles" on public.user_roles
  for select to authenticated
  using (public.is_tenant_admin(tenant_id) or public.is_super_admin());

-- make the new tables and functions visible to the API immediately
notify pgrst, 'reload schema';
