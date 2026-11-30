-- Super Admin backend: tenant lifecycle, subscription plans with versioning,
-- support tickets, platform settings and per-user preferences.

-- ---------------------------------------------------------------------------
-- Tenant lifecycle
--   requested      self-service sign-up awaiting review (users can sign in)
--   active         normal access
--   restricted     limited access, flagged for governance
--   suspended      all sign-in blocked
--   decommissioned permanently disabled
-- The original enum is replaced by a checked text column: new enum values
-- can't be used in the same transaction that adds them.
-- ---------------------------------------------------------------------------
alter table public.tenants alter column status drop default;
alter table public.tenants alter column status type text using (
  case status::text when 'archived' then 'decommissioned' else status::text end
);
drop type public.tenant_status;
alter table public.tenants
  alter column status set default 'active',
  add constraint tenants_status_check
    check (status in ('requested', 'active', 'restricted', 'suspended', 'decommissioned'));

alter table public.tenants drop column plan;
alter table public.tenants
  add column website text,
  add column industry text,
  add column country text,
  add column language text,
  add column currency text,
  add column timezone text,
  add column address_line text,
  add column city text,
  add column region text,
  add column postal_code text,
  add column staff_size text,
  add column expected_volume text,
  add column multi_region boolean not null default false,
  add column ai_allowed boolean not null default true,
  add column primary_contact_name text,
  add column primary_contact_email text,
  add column primary_contact_phone text,
  add column plan_override_reason text;

create table public.tenant_status_history (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  old_status text,
  new_status text not null,
  reason text,
  changed_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index tenant_status_history_tenant_idx on public.tenant_status_history (tenant_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Subscription plans. Editing a plan publishes a new version; tenants stay
-- pinned to the version they were assigned until moved explicitly.
-- ---------------------------------------------------------------------------
create table public.plans (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(name) between 2 and 60),
  tier text not null check (tier in ('Basic', 'Pro', 'Enterprise', 'Custom')),
  description text,
  status text not null default 'active' check (status in ('active', 'deprecated')),
  current_version_id uuid,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.plan_versions (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.plans (id) on delete cascade,
  version integer not null,
  -- { corePlatform, tenantAdmin, dispatch, aiFeatures }: booleans
  features jsonb not null default '{}'::jsonb,
  -- { maxUsers, maxAdminUsers, maxRegions }: integers, null = unlimited
  limits jsonb not null default '{}'::jsonb,
  -- per limit: warning | soft | hard | escalation
  enforcement jsonb not null default '{}'::jsonb,
  regions text[] not null default '{}',
  price_monthly numeric(10, 2) not null default 0 check (price_monthly >= 0),
  change_note text,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (plan_id, version)
);

alter table public.plans
  add constraint plans_current_version_fk
  foreign key (current_version_id) references public.plan_versions (id) on delete set null;

alter table public.tenants
  add column plan_version_id uuid references public.plan_versions (id) on delete set null;

create trigger plans_touch before update on public.plans
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Support tickets (raised by tenant users, governed by super admins)
-- ---------------------------------------------------------------------------
create table public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  number bigint generated always as identity (start with 1001) unique,
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  created_by uuid references auth.users (id) on delete set null,
  subject text not null check (char_length(subject) between 3 and 200),
  description text not null default '',
  category text not null check (
    category in ('Subscription', 'AI & Feature Access', 'Account & Access', 'Platform Issue', 'Other')
  ),
  priority text not null default 'Medium' check (priority in ('Low', 'Medium', 'High', 'Critical')),
  status text not null default 'open' check (status in ('open', 'acknowledged', 'in_progress', 'resolved')),
  flagged boolean not null default false,
  escalated boolean not null default false,
  tags text[] not null default '{}',
  sla_due_at timestamptz not null default now(),
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index support_tickets_tenant_idx on public.support_tickets (tenant_id);
create index support_tickets_status_idx on public.support_tickets (status);

create table public.ticket_events (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.support_tickets (id) on delete cascade,
  action text not null check (action in ('created', 'acknowledge', 'escalate', 'flag', 'resolve')),
  reason text,
  actor_id uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index ticket_events_ticket_idx on public.ticket_events (ticket_id, created_at);

create trigger support_tickets_touch before update on public.support_tickets
  for each row execute function public.touch_updated_at();

-- SLA response window by priority
create or replace function public.ticket_defaults()
returns trigger
language plpgsql
as $$
begin
  new.sla_due_at := new.created_at + case new.priority
    when 'Critical' then interval '24 hours'
    when 'High' then interval '48 hours'
    when 'Medium' then interval '72 hours'
    else interval '120 hours'
  end;
  return new;
end;
$$;

create trigger support_tickets_defaults before insert on public.support_tickets
  for each row execute function public.ticket_defaults();

create or replace function public.log_ticket_created()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.ticket_events (ticket_id, action, actor_id)
  values (new.id, 'created', new.created_by);
  return new;
end;
$$;

create trigger support_tickets_created after insert on public.support_tickets
  for each row execute function public.log_ticket_created();

-- ---------------------------------------------------------------------------
-- Platform settings (single row) and per-user preferences
-- ---------------------------------------------------------------------------
create table public.platform_settings (
  id boolean primary key default true check (id),
  platform_name text not null default 'OptiMile',
  support_email text,
  support_phone text,
  system_sender_name text,
  platform_description text,
  website_url text,
  legal_name text,
  default_theme text not null default 'light' check (default_theme in ('light', 'dark')),
  default_language text not null default 'en-US',
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now()
);
insert into public.platform_settings (id) values (true);

create trigger platform_settings_touch before update on public.platform_settings
  for each row execute function public.touch_updated_at();

create table public.user_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  theme text not null default 'system' check (theme in ('light', 'dark', 'system')),
  density text not null default 'comfortable' check (density in ('comfortable', 'compact')),
  language text not null default 'en-US',
  email_notifications boolean not null default true,
  in_app_notifications boolean not null default true,
  severity_preference text not null default 'all' check (severity_preference in ('critical', 'all')),
  updated_at timestamptz not null default now()
);

create trigger user_preferences_touch before update on public.user_preferences
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Sign-up now lands new organizations in 'requested' for super admin review,
-- on the default plan. Users of requested tenants can still sign in.
-- ---------------------------------------------------------------------------
create or replace function public.default_plan_version()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select current_version_id from public.plans
  where status = 'active' and current_version_id is not null
  order by case tier when 'Pro' then 0 when 'Basic' then 1 else 2 end, created_at
  limit 1;
$$;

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

    insert into public.tenants (
      name, slug, created_by, status, plan_version_id,
      primary_contact_name, primary_contact_email
    )
    values (
      _company,
      _base_slug || '-' || substr(replace(new.id::text, '-', ''), 1, 6),
      new.id,
      'requested',
      public.default_plan_version(),
      nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
      new.email
    )
    returning id into _tenant_id;

    update public.profiles set tenant_id = _tenant_id where id = new.id;

    insert into public.user_roles (user_id, tenant_id, role, granted_by)
    values (new.id, _tenant_id, 'tenant-admin', new.id);
  end if;

  return new;
end;
$$;

-- every new tenant gets its first history entry
create or replace function public.log_tenant_created()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.tenant_status_history (tenant_id, old_status, new_status, reason, changed_by)
  values (new.id, null, new.status, 'Tenant created', coalesce(auth.uid(), new.created_by));
  return new;
end;
$$;

create trigger tenants_created after insert on public.tenants
  for each row execute function public.log_tenant_created();

-- backfill history for tenants that predate this migration
insert into public.tenant_status_history (tenant_id, old_status, new_status, reason, changed_by, created_at)
select id, null, status, 'Tenant created', created_by, created_at from public.tenants;

-- ---------------------------------------------------------------------------
-- Super admin RPCs
-- ---------------------------------------------------------------------------
create or replace function public.require_super_admin()
returns void
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_super_admin() then
    raise exception 'Super admin access required' using errcode = '42501';
  end if;
end;
$$;

-- Creates a tenant from the onboarding wizard in 'requested' status; the
-- super admin activates it afterwards. The Tenant Admin is invited separately
-- through the invite-user edge function.
create or replace function public.create_tenant(_details jsonb)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  _name text := nullif(trim(_details ->> 'name'), '');
  _plan_id uuid := nullif(_details ->> 'plan_id', '')::uuid;
  _version uuid;
  _slug text;
  _tenant_id uuid;
begin
  perform public.require_super_admin();
  if _name is null or char_length(_name) < 2 then
    raise exception 'Company name is required' using errcode = '22023';
  end if;

  if _plan_id is not null then
    select current_version_id into _version from public.plans where id = _plan_id and status = 'active';
    if _version is null then
      raise exception 'Selected plan is not available' using errcode = '22023';
    end if;
  else
    _version := public.default_plan_version();
  end if;

  _slug := trim(both '-' from regexp_replace(lower(_name), '[^a-z0-9]+', '-', 'g'));
  _slug := coalesce(nullif(_slug, ''), 'tenant') || '-' || substr(md5(random()::text), 1, 6);

  insert into public.tenants (
    name, slug, status, created_by, plan_version_id,
    website, industry, country, language, currency, timezone,
    address_line, city, region, postal_code,
    staff_size, expected_volume, multi_region, ai_allowed,
    primary_contact_name, primary_contact_email, primary_contact_phone, plan_override_reason
  ) values (
    _name, _slug, 'requested', auth.uid(), _version,
    _details ->> 'website', _details ->> 'industry', _details ->> 'country',
    _details ->> 'language', _details ->> 'currency', _details ->> 'timezone',
    _details ->> 'address_line', _details ->> 'city', _details ->> 'region', _details ->> 'postal_code',
    _details ->> 'staff_size', _details ->> 'expected_volume',
    coalesce((_details ->> 'multi_region')::boolean, false),
    coalesce((_details ->> 'ai_allowed')::boolean, true),
    _details ->> 'primary_contact_name', _details ->> 'primary_contact_email',
    _details ->> 'primary_contact_phone', nullif(trim(_details ->> 'plan_override_reason'), '')
  )
  returning id into _tenant_id;

  return _tenant_id;
end;
$$;

-- Lifecycle transitions requested from the tenant profile.
create or replace function public.set_tenant_status(_tenant_id uuid, _action text, _reason text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  _old text;
  _new text;
begin
  perform public.require_super_admin();
  _reason := nullif(trim(_reason), '');

  select status into _old from public.tenants where id = _tenant_id for update;
  if _old is null then
    raise exception 'Tenant not found' using errcode = '22023';
  end if;
  if _old = 'decommissioned' then
    raise exception 'Decommissioned tenants cannot change status' using errcode = '22023';
  end if;

  _new := case _action
    when 'activate' then case when _old in ('requested', 'restricted') then 'active' end
    when 'restrict' then case when _old in ('active', 'requested') then 'restricted' end
    when 'suspend' then case when _old in ('active', 'restricted', 'requested') then 'suspended' end
    when 'resume' then case when _old = 'suspended' then coalesce((
        select h.old_status from public.tenant_status_history h
        where h.tenant_id = _tenant_id and h.new_status = 'suspended'
          and h.old_status is not null and h.old_status <> 'suspended'
        order by h.created_at desc limit 1
      ), 'active') end
    when 'decommission' then 'decommissioned'
  end;

  if _new is null then
    raise exception 'Cannot % a tenant that is %', _action, _old using errcode = '22023';
  end if;
  if _action in ('restrict', 'suspend', 'decommission') and _reason is null then
    raise exception 'A reason is required to % a tenant', _action using errcode = '22023';
  end if;

  update public.tenants set status = _new where id = _tenant_id;
  insert into public.tenant_status_history (tenant_id, old_status, new_status, reason, changed_by)
  values (_tenant_id, _old, _new, _reason, auth.uid());
  return _new;
end;
$$;

create or replace function public.set_tenant_plan(_tenant_id uuid, _plan_id uuid, _reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  _version uuid;
begin
  perform public.require_super_admin();
  select current_version_id into _version from public.plans where id = _plan_id and status = 'active';
  if _version is null then
    raise exception 'Selected plan is not available' using errcode = '22023';
  end if;
  update public.tenants
  set plan_version_id = _version, plan_override_reason = nullif(trim(_reason), '')
  where id = _tenant_id;
end;
$$;

create or replace function public.set_tenant_ai(_tenant_id uuid, _allowed boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.require_super_admin();
  update public.tenants set ai_allowed = _allowed where id = _tenant_id;
end;
$$;

-- Creates a plan (null _plan_id) or publishes a new version of an existing one.
create or replace function public.save_plan(
  _plan_id uuid,
  _name text,
  _tier text,
  _description text,
  _features jsonb,
  _limits jsonb,
  _enforcement jsonb,
  _regions text[],
  _price_monthly numeric,
  _change_note text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  _version_id uuid;
  _next integer;
begin
  perform public.require_super_admin();

  if _plan_id is null then
    insert into public.plans (name, tier, description, created_by)
    values (trim(_name), _tier, nullif(trim(_description), ''), auth.uid())
    returning id into _plan_id;
    _next := 1;
  else
    update public.plans
    set name = trim(_name), tier = _tier, description = nullif(trim(_description), '')
    where id = _plan_id;
    if not found then
      raise exception 'Plan not found' using errcode = '22023';
    end if;
    select coalesce(max(version), 0) + 1 into _next from public.plan_versions where plan_id = _plan_id;
  end if;

  insert into public.plan_versions (
    plan_id, version, features, limits, enforcement, regions, price_monthly, change_note, created_by
  ) values (
    _plan_id, _next, coalesce(_features, '{}'), coalesce(_limits, '{}'), coalesce(_enforcement, '{}'),
    coalesce(_regions, '{}'), coalesce(_price_monthly, 0), nullif(trim(_change_note), ''), auth.uid()
  )
  returning id into _version_id;

  update public.plans set current_version_id = _version_id where id = _plan_id;
  return _plan_id;
end;
$$;

create or replace function public.set_plan_status(_plan_id uuid, _status text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.require_super_admin();
  update public.plans set status = _status where id = _plan_id;
end;
$$;

create or replace function public.ticket_action(_ticket_id uuid, _action text, _reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  _status text;
begin
  perform public.require_super_admin();
  _reason := nullif(trim(_reason), '');

  select status into _status from public.support_tickets where id = _ticket_id for update;
  if _status is null then
    raise exception 'Ticket not found' using errcode = '22023';
  end if;
  if _status = 'resolved' then
    raise exception 'Ticket is already resolved' using errcode = '22023';
  end if;

  case _action
    when 'acknowledge' then
      if _status <> 'open' then
        raise exception 'Only open tickets can be acknowledged' using errcode = '22023';
      end if;
      update public.support_tickets set status = 'acknowledged' where id = _ticket_id;
    when 'escalate' then
      update public.support_tickets set escalated = true, status = 'in_progress' where id = _ticket_id;
    when 'flag' then
      update public.support_tickets set flagged = true where id = _ticket_id;
    when 'resolve' then
      if _reason is null then
        raise exception 'A resolution note is required' using errcode = '22023';
      end if;
      update public.support_tickets set status = 'resolved', resolved_at = now() where id = _ticket_id;
    else
      raise exception 'Unknown ticket action %', _action using errcode = '22023';
  end case;

  insert into public.ticket_events (ticket_id, action, reason, actor_id)
  values (_ticket_id, _action, _reason, auth.uid());
end;
$$;

-- One row per tenant with everything the super admin screens aggregate:
-- plan, membership counts, roles in use and last sign-in (from auth.users,
-- which the client cannot read directly).
create or replace function public.tenant_directory()
returns table (
  id uuid,
  name text,
  slug text,
  status text,
  country text,
  ai_allowed boolean,
  created_at timestamptz,
  plan_id uuid,
  plan_name text,
  plan_tier text,
  plan_version integer,
  plan_price numeric,
  max_users integer,
  user_count integer,
  admin_count integer,
  roles text[],
  last_sign_in_at timestamptz,
  open_tickets integer,
  breached_tickets integer
)
language plpgsql
stable
security definer
set search_path = public
as $$
#variable_conflict use_column
begin
  perform public.require_super_admin();
  return query
  select
    t.id, t.name, t.slug, t.status, t.country, t.ai_allowed, t.created_at,
    p.id, p.name, p.tier, pv.version, pv.price_monthly,
    (pv.limits ->> 'maxUsers')::integer,
    (select count(*)::integer from public.profiles pr where pr.tenant_id = t.id and pr.is_active),
    (select count(*)::integer from public.user_roles ur where ur.tenant_id = t.id and ur.role = 'tenant-admin'),
    coalesce((select array_agg(distinct ur.role::text) from public.user_roles ur where ur.tenant_id = t.id), '{}'),
    (select max(u.last_sign_in_at) from auth.users u join public.profiles pr on pr.id = u.id where pr.tenant_id = t.id),
    (select count(*)::integer from public.support_tickets st where st.tenant_id = t.id and st.status <> 'resolved'),
    (select count(*)::integer from public.support_tickets st
       where st.tenant_id = t.id and st.status <> 'resolved' and st.sla_due_at < now())
  from public.tenants t
  left join public.plan_versions pv on pv.id = t.plan_version_id
  left join public.plans p on p.id = pv.plan_id
  order by t.created_at desc;
end;
$$;

revoke execute on function public.create_tenant(jsonb) from anon;
revoke execute on function public.set_tenant_status(uuid, text, text) from anon;
revoke execute on function public.set_tenant_plan(uuid, uuid, text) from anon;
revoke execute on function public.set_tenant_ai(uuid, boolean) from anon;
revoke execute on function public.save_plan(uuid, text, text, text, jsonb, jsonb, jsonb, text[], numeric, text) from anon;
revoke execute on function public.set_plan_status(uuid, text) from anon;
revoke execute on function public.ticket_action(uuid, text, text) from anon;
revoke execute on function public.tenant_directory() from anon;
revoke execute on function public.log_tenant_created() from anon, authenticated;
revoke execute on function public.log_ticket_created() from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------
alter table public.tenant_status_history enable row level security;
alter table public.plans enable row level security;
alter table public.plan_versions enable row level security;
alter table public.support_tickets enable row level security;
alter table public.ticket_events enable row level security;
alter table public.platform_settings enable row level security;
alter table public.user_preferences enable row level security;

create policy "admins read tenant history" on public.tenant_status_history
  for select to authenticated
  using (public.is_tenant_admin(tenant_id));

-- plan catalogue is readable by every signed-in user; writes go through save_plan
create policy "read plans" on public.plans for select to authenticated using (true);
create policy "read plan versions" on public.plan_versions for select to authenticated using (true);

create policy "read tickets" on public.support_tickets
  for select to authenticated
  using (tenant_id = public.current_tenant_id() or public.is_super_admin());

create policy "tenant members raise tickets" on public.support_tickets
  for insert to authenticated
  with check (tenant_id = public.current_tenant_id() and created_by = auth.uid());

-- status, flags and SLA are only changed through ticket_action
revoke insert on public.support_tickets from authenticated;
grant insert (tenant_id, created_by, subject, description, category, priority, tags)
  on public.support_tickets to authenticated;

create policy "read ticket events" on public.ticket_events
  for select to authenticated
  using (exists (
    select 1 from public.support_tickets st
    where st.id = ticket_id
      and (st.tenant_id = public.current_tenant_id() or public.is_super_admin())
  ));

-- branding and contact details are public (shown before sign-in)
create policy "read platform settings" on public.platform_settings
  for select to anon, authenticated using (true);
create policy "super admins update platform settings" on public.platform_settings
  for update to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());

create policy "own preferences" on public.user_preferences
  for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- Starter plan catalogue (prices are placeholders: edit them in the app)
-- ---------------------------------------------------------------------------
do $$
declare
  _id uuid;
begin
  insert into public.plans (name, tier, description) values
    ('Basic', 'Basic', 'Core dispatch for small fleets') returning id into _id;
  insert into public.plan_versions (plan_id, version, features, limits, enforcement, regions, price_monthly)
  values (_id, 1,
    '{"corePlatform": true, "tenantAdmin": true, "dispatch": true, "aiFeatures": false}',
    '{"maxUsers": 10, "maxAdminUsers": 5, "maxRegions": 1}',
    '{"maxUsers": "hard", "maxAdminUsers": "warning", "maxRegions": "hard"}',
    array['United States', 'Canada'], 0);
  update public.plans set current_version_id = (select id from public.plan_versions where plan_id = _id) where id = _id;

  insert into public.plans (name, tier, description) values
    ('Pro', 'Pro', 'Growing operations with multiple teams') returning id into _id;
  insert into public.plan_versions (plan_id, version, features, limits, enforcement, regions, price_monthly)
  values (_id, 1,
    '{"corePlatform": true, "tenantAdmin": true, "dispatch": true, "aiFeatures": true}',
    '{"maxUsers": 50, "maxAdminUsers": 5, "maxRegions": 3}',
    '{"maxUsers": "soft", "maxAdminUsers": "warning", "maxRegions": "escalation"}',
    array['United States', 'Canada', 'United Kingdom', 'Australia'], 0);
  update public.plans set current_version_id = (select id from public.plan_versions where plan_id = _id) where id = _id;

  insert into public.plans (name, tier, description) values
    ('Enterprise', 'Enterprise', 'Large organizations with high volume operations') returning id into _id;
  insert into public.plan_versions (plan_id, version, features, limits, enforcement, regions, price_monthly)
  values (_id, 1,
    '{"corePlatform": true, "tenantAdmin": true, "dispatch": true, "aiFeatures": true}',
    '{"maxUsers": null, "maxAdminUsers": 10, "maxRegions": null}',
    '{"maxUsers": "soft", "maxAdminUsers": "warning", "maxRegions": "escalation"}',
    array['United States', 'Canada', 'United Kingdom', 'Australia', 'Germany', 'France', 'Spain'], 0);
  update public.plans set current_version_id = (select id from public.plan_versions where plan_id = _id) where id = _id;
end;
$$;

-- existing tenants (created before plans existed) start on the default plan
update public.tenants set plan_version_id = public.default_plan_version() where plan_version_id is null;

notify pgrst, 'reload schema';
