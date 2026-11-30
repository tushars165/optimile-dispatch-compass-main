-- Operations data model shared by Dispatch Manager, Operations Manager,
-- Fleet Supervisor and Driver: depots, drivers, vehicles, routes, stops,
-- deliveries, alerts, the recovery → escalation → commit → execution flow,
-- driver notifications and a decision (audit) log.
--
-- Times that change minute to minute (time to breach, route health, ETAs
-- relative to now) are computed by the app from stored timestamps.

-- ---------------------------------------------------------------------------
-- Access helpers
-- ---------------------------------------------------------------------------
create or replace function public.is_tenant_member(_tenant_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select _tenant_id is not null
    and (_tenant_id = public.current_tenant_id() or public.is_super_admin());
$$;

-- true when the caller holds any of _roles in _tenant_id (tenant admins
-- implicitly hold every operational role in their own tenant)
create or replace function public.has_tenant_role(_tenant_id uuid, _roles text[])
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select _tenant_id is not null and exists (
    select 1 from public.user_roles
    where user_id = auth.uid()
      and tenant_id = _tenant_id
      and (role::text = any (_roles) or role = 'tenant-admin')
  );
$$;

create or replace function public.require_tenant_role(_tenant_id uuid, _roles text[])
returns void
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.has_tenant_role(_tenant_id, _roles) then
    raise exception 'Not allowed: requires one of %', array_to_string(_roles, ', ')
      using errcode = '42501';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Reference data
-- ---------------------------------------------------------------------------
create table public.depots (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  code text not null,
  name text not null,
  region text,
  created_at timestamptz not null default now(),
  unique (tenant_id, code)
);

create table public.drivers (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  code text not null,                         -- DRV-247
  display_name text not null,                 -- pseudonymous: "Driver #247"
  user_id uuid references auth.users (id) on delete set null,  -- driver app login
  depot_id uuid references public.depots (id) on delete set null,
  zone text,
  execution_state text not null default 'Available'
    check (execution_state in ('Available', 'Assigned', 'En Route', 'At Stop', 'Offline')),
  shift_start timestamptz,
  shift_end timestamptz,
  package_capacity integer not null default 45 check (package_capacity >= 0),
  last_signal_at timestamptz,
  last_location text,
  -- reliability signals
  ack_avg_seconds integer,
  offline_events_7d integer not null default 0,
  -- fleet / compliance (Fleet Supervisor)
  employee_id text,
  license_type text,
  license_expiry date,
  certifications text[] not null default '{}',
  compliance_status text not null default 'COMPLIANT'
    check (compliance_status in ('COMPLIANT', 'NON_COMPLIANT', 'PENDING')),
  availability_intent text not null default 'AVAILABLE'
    check (availability_intent in ('AVAILABLE', 'ON_LEAVE', 'RESTRICTED', 'TEMP_UNAVAILABLE', 'NOT_SET')),
  hos_status text not null default 'COMPLIANT' check (hos_status in ('COMPLIANT', 'AT_RISK', 'BLOCKED')),
  hos_hours_remaining numeric(4, 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, code)
);
create index drivers_tenant_idx on public.drivers (tenant_id);

create table public.vehicles (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  code text not null,                         -- VH-4521
  registration_number text,
  vehicle_type text,
  depot_id uuid references public.depots (id) on delete set null,
  package_capacity integer not null default 45,
  weight_capacity_kg integer,
  volume_capacity_m3 numeric(6, 2),
  special_equipment text[] not null default '{}',
  maintenance_status text not null default 'OPERATIONAL'
    check (maintenance_status in ('OPERATIONAL', 'SCHEDULED_MAINTENANCE', 'UNSCHEDULED_ISSUE', 'GROUNDED')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, code)
);

-- ---------------------------------------------------------------------------
-- Daily execution
-- ---------------------------------------------------------------------------
create table public.routes (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  code text not null,                         -- RT-2847
  service_date date not null default current_date,
  depot_id uuid references public.depots (id) on delete set null,
  driver_id uuid references public.drivers (id) on delete set null,
  vehicle_id uuid references public.vehicles (id) on delete set null,
  status text not null default 'in_progress' check (status in ('planned', 'in_progress', 'completed')),
  delay_minutes integer not null default 0,
  risk_context text,
  last_activity_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, code, service_date)
);
create index routes_tenant_date_idx on public.routes (tenant_id, service_date);

create table public.stops (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  route_id uuid not null references public.routes (id) on delete cascade,
  code text not null,                         -- ST-2847-08
  sequence integer not null,
  customer_ref text,                          -- C-8472
  customer_name text not null,
  address text,
  city text,
  postal_code text,
  geo_context text,
  access_restrictions text,
  special_instructions text,
  sla_start timestamptz not null,
  sla_end timestamptz not null,
  planned_eta timestamptz,
  current_eta timestamptz,
  status text not null default 'pending' check (status in ('pending', 'in_progress', 'completed', 'failed')),
  completed_at timestamptz,
  failure_reason text,
  risk_note text,
  map_x numeric(5, 1),                        -- schematic map position (0-100)
  map_y numeric(5, 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index stops_route_idx on public.stops (route_id, sequence);

create table public.deliveries (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  stop_id uuid not null references public.stops (id) on delete cascade,
  code text not null,                         -- DEL-8472
  priority text not null default 'standard' check (priority in ('vip', 'high', 'standard')),
  priority_reason text,
  package_count integer not null default 1,
  package_weight_kg numeric(7, 1),
  status text not null default 'pending'
    check (status in ('pending', 'in-progress', 'delivered', 'failed', 'delayed')),
  penalty_exposure numeric(10, 2) not null default 0,
  contract_value numeric(12, 2),
  -- customer contact: only what dispatch needs to coordinate a delivery
  contact_name text,
  contact_phone text,
  contact_email text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, code)
);
create index deliveries_stop_idx on public.deliveries (stop_id);

-- ---------------------------------------------------------------------------
-- Alerts / exceptions
-- ---------------------------------------------------------------------------
create table public.alerts (
  id uuid primary key default gen_random_uuid(),
  number bigint generated always as identity (start with 2801) unique,
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  alert_type text not null
    check (alert_type in ('sla-risk', 'route-delay', 'driver-issue', 'data-issue', 'manual-exception')),
  severity text not null check (severity in ('low', 'medium', 'high', 'critical')),
  status text not null default 'open' check (status in ('open', 'in-review', 'escalated', 'closed')),
  entity_type text not null check (entity_type in ('route', 'delivery', 'driver')),
  route_id uuid references public.routes (id) on delete set null,
  delivery_id uuid references public.deliveries (id) on delete set null,
  driver_id uuid references public.drivers (id) on delete set null,
  primary_risk_driver text not null,
  description text,
  additional_context text,
  key_signals jsonb not null default '[]'::jsonb,   -- [{label, value, severity, explanation}]
  is_manual boolean not null default false,
  detected_at timestamptz not null default now(),
  breach_at timestamptz,
  closed_at timestamptz,
  outcome text check (outcome in ('resolved', 'escalated', 'closed', 'auto-resolved')),
  sla_outcome text check (sla_outcome in ('met', 'breached', 'at-risk')),
  resolution_notes text,
  cost_impact numeric(10, 2),
  handled_by uuid references auth.users (id) on delete set null,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index alerts_tenant_status_idx on public.alerts (tenant_id, status);

create table public.alert_events (
  id uuid primary key default gen_random_uuid(),
  alert_id uuid not null references public.alerts (id) on delete cascade,
  event text not null,
  description text,
  actor_id uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index alert_events_alert_idx on public.alert_events (alert_id, created_at);

-- ---------------------------------------------------------------------------
-- Recovery → escalation → commit → execution
-- ---------------------------------------------------------------------------
create table public.recoveries (
  id uuid primary key default gen_random_uuid(),
  number bigint generated always as identity (start with 2801) unique,
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  trigger_source text not null check (trigger_source in ('alert', 'route', 'delivery')),
  alert_id uuid references public.alerts (id) on delete set null,
  route_id uuid references public.routes (id) on delete set null,
  delivery_id uuid references public.deliveries (id) on delete set null,
  severity text not null default 'high' check (severity in ('critical', 'high', 'medium', 'low')),
  status text not null default 'draft'
    check (status in ('draft', 'escalated', 'approved', 'rejected', 'committed', 'closed')),
  version integer not null default 1,
  closure_outcome text check (closure_outcome in ('successful', 'partial', 'failed')),
  closure_notes text,
  closed_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.recovery_actions (
  id uuid primary key default gen_random_uuid(),
  recovery_id uuid not null references public.recoveries (id) on delete cascade,
  action_type text not null check (action_type in ('reassign', 'rescue', 'transfer', 'resequence')),
  source_driver_id uuid references public.drivers (id) on delete set null,
  target_driver_id uuid references public.drivers (id) on delete set null,
  delivery_ids uuid[] not null default '{}',
  note text,
  validations jsonb not null default '{}'::jsonb,  -- {capacity|shift|zone|sla: {status, message}}
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.escalations (
  id uuid primary key default gen_random_uuid(),
  number bigint generated always as identity (start with 2801) unique,
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  recovery_id uuid not null references public.recoveries (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'clarify')),
  breach_type text not null default 'cost' check (breach_type in ('cost', 'sla', 'cross-zone')),
  severity text not null default 'high' check (severity in ('critical', 'high', 'standard')),
  policy_name text,
  threshold_value numeric(10, 2),
  actual_value numeric(10, 2),
  justification text not null,
  requested_by uuid references auth.users (id) on delete set null,
  requested_at timestamptz not null default now(),
  decided_by uuid references auth.users (id) on delete set null,
  decided_at timestamptz,
  decision_notes text,
  conditions text[] not null default '{}'
);

create table public.commits (
  id uuid primary key default gen_random_uuid(),
  number bigint generated always as identity (start with 2801) unique,
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  recovery_id uuid not null references public.recoveries (id) on delete cascade,
  status text not null default 'in-progress'
    check (status in ('in-progress', 'completed', 'failed', 'partially-failed')),
  severity text not null default 'high' check (severity in ('critical', 'high', 'standard')),
  description text,
  justification text not null,
  acknowledgments jsonb not null default '{}'::jsonb,
  evidence jsonb not null default '{}'::jsonb,       -- locked snapshot at commit time
  failure_reason text,
  committed_by uuid references auth.users (id) on delete set null,
  committed_at timestamptz not null default now(),
  completed_at timestamptz
);

create table public.execution_steps (
  id uuid primary key default gen_random_uuid(),
  commit_id uuid not null references public.commits (id) on delete cascade,
  sequence integer not null,
  description text not null,
  target_type text not null check (target_type in ('route', 'driver', 'delivery')),
  target_id uuid,
  target_label text,
  status text not null default 'pending' check (status in ('pending', 'success', 'failed')),
  executed_at timestamptz,
  technical_details text,
  failure_type text check (failure_type in ('technical', 'human', 'external')),
  ack_status text check (ack_status in ('pending', 'acknowledged', 'timeout')),
  ack_due_at timestamptz
);

create table public.driver_notifications (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  driver_id uuid not null references public.drivers (id) on delete cascade,
  step_id uuid references public.execution_steps (id) on delete set null,
  notification_type text not null default 'execution-instruction'
    check (notification_type in ('execution-instruction', 'status-update', 'system-alert')),
  title text not null,
  body text,
  context_ref text,
  requires_ack boolean not null default true,
  status text not null default 'pending' check (status in ('pending', 'acknowledged', 'blocked')),
  acknowledged_at timestamptz,
  created_at timestamptz not null default now()
);

-- decision / audit trail read by the Operations Manager
create table public.decision_log (
  id uuid primary key default gen_random_uuid(),
  number bigint generated always as identity (start with 2801) unique,
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  decision_type text not null check (decision_type in (
    'recovery-commit', 'escalation-request', 'escalation-approval', 'escalation-rejection',
    'policy-override', 'threshold-breach', 'recovery-closed', 'vip-decision', 'alert-closed'
  )),
  actor_id uuid references auth.users (id) on delete set null,
  actor_role text,
  recovery_id uuid references public.recoveries (id) on delete set null,
  alert_id uuid references public.alerts (id) on delete set null,
  delivery_id uuid references public.deliveries (id) on delete set null,
  outcome text,
  justification text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index decision_log_tenant_idx on public.decision_log (tenant_id, created_at desc);

-- per-tenant governance thresholds used by impact review and escalation
create table public.tenant_policies (
  tenant_id uuid primary key references public.tenants (id) on delete cascade,
  vip_penalty_limit numeric(10, 2) not null default 2000,    -- VIP Customer Protection
  cost_authorization_limit numeric(10, 2) not null default 500,
  max_shift_overrun_minutes integer not null default 0,      -- Driver Hours of Service
  policy_version text not null default 'v1',
  updated_at timestamptz not null default now()
);

create trigger drivers_touch before update on public.drivers for each row execute function public.touch_updated_at();
create trigger vehicles_touch before update on public.vehicles for each row execute function public.touch_updated_at();
create trigger routes_touch before update on public.routes for each row execute function public.touch_updated_at();
create trigger stops_touch before update on public.stops for each row execute function public.touch_updated_at();
create trigger deliveries_touch before update on public.deliveries for each row execute function public.touch_updated_at();
create trigger recoveries_touch before update on public.recoveries for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Workflow RPCs
-- ---------------------------------------------------------------------------
create or replace function public.log_decision(
  _tenant_id uuid, _type text, _recovery_id uuid, _alert_id uuid, _delivery_id uuid,
  _outcome text, _justification text, _details jsonb
)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.decision_log (
    tenant_id, decision_type, actor_id, actor_role, recovery_id, alert_id, delivery_id,
    outcome, justification, details
  )
  values (
    _tenant_id, _type, auth.uid(),
    (select string_agg(role::text, ',') from public.user_roles where user_id = auth.uid() and tenant_id = _tenant_id),
    _recovery_id, _alert_id, _delivery_id, _outcome, _justification, coalesce(_details, '{}')
  );
$$;

-- Opens (or reuses) the draft recovery for an alert, route or delivery.
create or replace function public.start_recovery(_source text, _source_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  _tenant uuid;
  _recovery uuid;
  _alert public.alerts%rowtype;
  _route uuid;
  _delivery uuid;
  _severity text := 'high';
begin
  if _source = 'alert' then
    select * into _alert from public.alerts where id = _source_id;
    _tenant := _alert.tenant_id;
    _route := _alert.route_id;
    _delivery := _alert.delivery_id;
    _severity := case _alert.severity when 'critical' then 'critical' when 'high' then 'high' when 'medium' then 'medium' else 'low' end;
  elsif _source = 'route' then
    select tenant_id, id into _tenant, _route from public.routes where id = _source_id;
  elsif _source = 'delivery' then
    select d.tenant_id, d.id, s.route_id into _tenant, _delivery, _route
    from public.deliveries d join public.stops s on s.id = d.stop_id where d.id = _source_id;
  else
    raise exception 'Unknown recovery source %', _source using errcode = '22023';
  end if;

  if _tenant is null then
    raise exception 'Recovery source not found' using errcode = '22023';
  end if;
  perform public.require_tenant_role(_tenant, array['dispatch-manager']);

  select id into _recovery from public.recoveries
  where tenant_id = _tenant and status in ('draft', 'escalated', 'approved', 'rejected')
    and ((_source = 'alert' and alert_id = _source_id)
      or (_source = 'route' and trigger_source = 'route' and route_id = _source_id)
      or (_source = 'delivery' and trigger_source = 'delivery' and delivery_id = _source_id))
  order by created_at desc limit 1;
  if _recovery is not null then
    return _recovery;
  end if;

  insert into public.recoveries (tenant_id, trigger_source, alert_id, route_id, delivery_id, severity, created_by)
  values (_tenant, _source, case when _source = 'alert' then _source_id end, _route, _delivery, _severity, auth.uid())
  returning id into _recovery;

  if _source = 'alert' then
    update public.alerts set status = 'in-review' where id = _source_id and status = 'open';
    insert into public.alert_events (alert_id, event, description, actor_id)
    values (_source_id, 'Recovery Initiated', 'Dispatch opened a recovery plan', auth.uid());
  end if;
  return _recovery;
end;
$$;

-- Validates a drafted action against live driver state and stores it.
create or replace function public.add_recovery_action(
  _recovery_id uuid, _type text, _source_driver uuid, _target_driver uuid, _delivery_ids uuid[], _note text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  _rec public.recoveries%rowtype;
  _target public.drivers%rowtype;
  _packages integer;
  _target_load integer;
  _latest_sla timestamptz;
  _vip integer;
  _validations jsonb := '{}'::jsonb;
  _id uuid;
begin
  select * into _rec from public.recoveries where id = _recovery_id;
  if _rec.id is null then raise exception 'Recovery not found' using errcode = '22023'; end if;
  perform public.require_tenant_role(_rec.tenant_id, array['dispatch-manager']);
  if _rec.status not in ('draft', 'rejected') then
    raise exception 'Recovery is % and can no longer be edited', _rec.status using errcode = '22023';
  end if;
  if coalesce(array_length(_delivery_ids, 1), 0) = 0 and _type in ('reassign', 'transfer') then
    raise exception 'Select at least one delivery' using errcode = '22023';
  end if;

  select * into _target from public.drivers where id = _target_driver and tenant_id = _rec.tenant_id;
  if _type in ('reassign', 'rescue', 'transfer') and _target.id is null then
    raise exception 'Select a target driver' using errcode = '22023';
  end if;

  select coalesce(sum(d.package_count), 0), max(s.sla_end),
         count(*) filter (where d.priority = 'vip')
    into _packages, _latest_sla, _vip
  from public.deliveries d join public.stops s on s.id = d.stop_id
  where d.id = any (_delivery_ids) and d.tenant_id = _rec.tenant_id;

  if _target.id is not null then
    select coalesce(sum(d.package_count), 0) into _target_load
    from public.routes r
    join public.stops s on s.route_id = r.id and s.status in ('pending', 'in_progress')
    join public.deliveries d on d.stop_id = s.id
    where r.driver_id = _target.id and r.service_date = current_date;

    _validations := jsonb_build_object(
      'capacity', case
        when _target_load + _packages > _target.package_capacity then jsonb_build_object('status', 'invalid', 'message', format('Exceeds capacity: %s / %s packages', _target_load + _packages, _target.package_capacity))
        when _target_load + _packages > _target.package_capacity * 0.85 then jsonb_build_object('status', 'warning', 'message', format('Near capacity: %s / %s packages', _target_load + _packages, _target.package_capacity))
        else jsonb_build_object('status', 'valid', 'message', format('%s / %s packages after change', _target_load + _packages, _target.package_capacity)) end,
      'shift', case
        when _target.shift_end is null then jsonb_build_object('status', 'warning', 'message', 'No shift recorded for target driver')
        when _latest_sla is not null and _latest_sla > _target.shift_end then jsonb_build_object('status', 'invalid', 'message', 'Delivery windows extend past the driver''s shift end')
        when _target.shift_end < now() + interval '90 minutes' then jsonb_build_object('status', 'warning', 'message', 'Less than 90 minutes of shift remaining')
        else jsonb_build_object('status', 'valid', 'message', 'Fits within remaining shift') end,
      'zone', case
        when _target.execution_state = 'Offline' then jsonb_build_object('status', 'invalid', 'message', 'Target driver is offline')
        when _target.hos_status = 'BLOCKED' then jsonb_build_object('status', 'invalid', 'message', 'Target driver is blocked by hours-of-service rules')
        else jsonb_build_object('status', 'valid', 'message', coalesce('Zone: ' || _target.zone, 'Zone compatible')) end,
      'sla', case
        when _vip > 0 then jsonb_build_object('status', 'warning', 'message', format('%s VIP deliver%s affected; confirm in impact review', _vip, case when _vip = 1 then 'y' else 'ies' end))
        else jsonb_build_object('status', 'valid', 'message', 'No VIP deliveries affected') end
    );
  end if;

  insert into public.recovery_actions (recovery_id, action_type, source_driver_id, target_driver_id, delivery_ids, note, validations, created_by)
  values (_recovery_id, _type, _source_driver, _target_driver, coalesce(_delivery_ids, '{}'), nullif(trim(_note), ''), _validations, auth.uid())
  returning id into _id;

  update public.recoveries set status = 'draft', version = version + 1 where id = _recovery_id;
  return _id;
end;
$$;

create or replace function public.remove_recovery_action(_action_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  _rec public.recoveries%rowtype;
begin
  select r.* into _rec from public.recoveries r join public.recovery_actions a on a.recovery_id = r.id where a.id = _action_id;
  if _rec.id is null then raise exception 'Action not found' using errcode = '22023'; end if;
  perform public.require_tenant_role(_rec.tenant_id, array['dispatch-manager']);
  if _rec.status not in ('draft', 'rejected') then
    raise exception 'Recovery is % and can no longer be edited', _rec.status using errcode = '22023';
  end if;
  delete from public.recovery_actions where id = _action_id;
  update public.recoveries set status = 'draft', version = version + 1 where id = _rec.id;
end;
$$;

create or replace function public.request_escalation(
  _recovery_id uuid, _justification text, _breach_type text, _policy_name text, _threshold numeric, _actual numeric
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  _rec public.recoveries%rowtype;
  _id uuid;
begin
  select * into _rec from public.recoveries where id = _recovery_id;
  if _rec.id is null then raise exception 'Recovery not found' using errcode = '22023'; end if;
  perform public.require_tenant_role(_rec.tenant_id, array['dispatch-manager']);
  if _rec.status not in ('draft', 'rejected') then
    raise exception 'Recovery is already %', _rec.status using errcode = '22023';
  end if;
  if char_length(trim(coalesce(_justification, ''))) < 30 then
    raise exception 'Justification must be at least 30 characters' using errcode = '22023';
  end if;
  if not exists (select 1 from public.recovery_actions where recovery_id = _recovery_id) then
    raise exception 'Add at least one recovery action first' using errcode = '22023';
  end if;

  insert into public.escalations (tenant_id, recovery_id, breach_type, severity, policy_name, threshold_value, actual_value, justification, requested_by)
  values (_rec.tenant_id, _recovery_id, coalesce(_breach_type, 'cost'),
          case _rec.severity when 'critical' then 'critical' when 'high' then 'high' else 'standard' end,
          _policy_name, _threshold, _actual, trim(_justification), auth.uid())
  returning id into _id;

  update public.recoveries set status = 'escalated' where id = _recovery_id;
  if _rec.alert_id is not null then
    update public.alerts set status = 'escalated' where id = _rec.alert_id and status <> 'closed';
    insert into public.alert_events (alert_id, event, description, actor_id)
    values (_rec.alert_id, 'Escalated to Management', _policy_name, auth.uid());
  end if;
  perform public.log_decision(_rec.tenant_id, 'escalation-request', _recovery_id, _rec.alert_id, _rec.delivery_id,
    'pending', trim(_justification), jsonb_build_object('policy', _policy_name, 'threshold', _threshold, 'actual', _actual));
  return _id;
end;
$$;

create or replace function public.decide_escalation(_escalation_id uuid, _decision text, _notes text, _conditions text[])
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  _esc public.escalations%rowtype;
begin
  select * into _esc from public.escalations where id = _escalation_id;
  if _esc.id is null then raise exception 'Escalation not found' using errcode = '22023'; end if;
  perform public.require_tenant_role(_esc.tenant_id, array['operations-manager']);
  if _esc.status not in ('pending', 'clarify') then
    raise exception 'Escalation already %', _esc.status using errcode = '22023';
  end if;
  if _decision not in ('approved', 'rejected', 'clarify') then
    raise exception 'Unknown decision %', _decision using errcode = '22023';
  end if;
  if _decision in ('rejected', 'clarify') and char_length(trim(coalesce(_notes, ''))) < 10 then
    raise exception 'Explain the decision (at least 10 characters)' using errcode = '22023';
  end if;

  update public.escalations
  set status = _decision, decided_by = auth.uid(), decided_at = now(),
      decision_notes = nullif(trim(_notes), ''), conditions = coalesce(_conditions, '{}')
  where id = _escalation_id;

  update public.recoveries
  set status = case _decision when 'approved' then 'approved' when 'rejected' then 'rejected' else 'escalated' end
  where id = _esc.recovery_id;

  perform public.log_decision(_esc.tenant_id,
    case _decision when 'approved' then 'escalation-approval' else 'escalation-rejection' end,
    _esc.recovery_id, null, null, _decision, _notes, jsonb_build_object('conditions', _conditions));
end;
$$;

-- Server-side policy check: approval is required when the VIP penalty
-- exposure touched by the plan exceeds the tenant's VIP protection limit.
create or replace function public.recovery_policy_check(_recovery_id uuid)
returns table (vip_exposure numeric, vip_limit numeric, cost_limit numeric, requires_escalation boolean)
language sql
stable
security definer
set search_path = public
as $$
  with rec as (select tenant_id from public.recoveries where id = _recovery_id),
  touched as (
    select distinct d.id, d.priority, d.penalty_exposure
    from public.recovery_actions a
    join public.deliveries d on d.id = any (a.delivery_ids)
    where a.recovery_id = _recovery_id
  )
  select
    coalesce((select sum(penalty_exposure) from touched where priority = 'vip'), 0),
    p.vip_penalty_limit,
    p.cost_authorization_limit,
    coalesce((select sum(penalty_exposure) from touched where priority = 'vip'), 0) > p.vip_penalty_limit
  from rec join public.tenant_policies p on p.tenant_id = rec.tenant_id
  where public.is_tenant_member(rec.tenant_id);
$$;

-- Commits the plan: applies each action to the live manifest, records the
-- execution steps and notifies the drivers involved.
create or replace function public.commit_recovery(_recovery_id uuid, _justification text, _acknowledgments jsonb, _evidence jsonb)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  _rec public.recoveries%rowtype;
  _commit uuid;
  _action public.recovery_actions%rowtype;
  _seq integer := 0;
  _target_route uuid;
  _target_label text;
  _step uuid;
  _next_seq integer;
  _needs_escalation boolean;
begin
  select * into _rec from public.recoveries where id = _recovery_id for update;
  if _rec.id is null then raise exception 'Recovery not found' using errcode = '22023'; end if;
  perform public.require_tenant_role(_rec.tenant_id, array['dispatch-manager']);
  if _rec.status not in ('draft', 'approved') then
    raise exception 'Recovery is % and cannot be committed', _rec.status using errcode = '22023';
  end if;
  if char_length(trim(coalesce(_justification, ''))) < 20 then
    raise exception 'Justification must be at least 20 characters' using errcode = '22023';
  end if;
  if not exists (select 1 from public.recovery_actions where recovery_id = _recovery_id) then
    raise exception 'Nothing to commit: the plan has no actions' using errcode = '22023';
  end if;
  if exists (select 1 from public.recovery_actions where recovery_id = _recovery_id
             and validations::text like '%"invalid"%') then
    raise exception 'Resolve invalid actions before committing' using errcode = '22023';
  end if;
  _needs_escalation := coalesce((_evidence ->> 'escalationRequired')::boolean, false)
    or coalesce((select requires_escalation from public.recovery_policy_check(_recovery_id)), false);
  if _needs_escalation and _rec.status <> 'approved' then
    raise exception 'This plan needs Operations Manager approval before it can be committed' using errcode = '42501';
  end if;

  insert into public.commits (tenant_id, recovery_id, severity, description, justification, acknowledgments, evidence, committed_by)
  values (_rec.tenant_id, _recovery_id,
          case _rec.severity when 'critical' then 'critical' when 'high' then 'high' else 'standard' end,
          (select string_agg(initcap(action_type), ', ') from public.recovery_actions where recovery_id = _recovery_id),
          trim(_justification), coalesce(_acknowledgments, '{}'),
          coalesce(_evidence, '{}') || jsonb_build_object('lockedAt', now()), auth.uid())
  returning id into _commit;

  for _action in select * from public.recovery_actions where recovery_id = _recovery_id order by created_at loop
    if _action.target_driver_id is not null then
      select r.id, d.display_name into _target_route, _target_label
      from public.drivers d left join public.routes r on r.driver_id = d.id and r.service_date = current_date
      where d.id = _action.target_driver_id
      order by r.created_at desc limit 1;
    end if;

    if _action.action_type in ('reassign', 'transfer') and _target_route is not null then
      select coalesce(max(sequence), 0) into _next_seq from public.stops where route_id = _target_route;
      update public.stops s
      set route_id = _target_route, sequence = _next_seq + sub.rn
      from (
        select s2.id, row_number() over (order by s2.sla_end) rn
        from public.stops s2 join public.deliveries d on d.stop_id = s2.id
        where d.id = any (_action.delivery_ids) and s2.status in ('pending', 'in_progress')
      ) sub
      where s.id = sub.id;
      update public.routes set last_activity_at = now() where id = _target_route;
    end if;

    _seq := _seq + 1;
    insert into public.execution_steps (commit_id, sequence, description, target_type, target_id, target_label, status, executed_at, technical_details, ack_status, ack_due_at)
    values (_commit, _seq,
            format('%s: %s deliver%s to %s', initcap(_action.action_type), coalesce(array_length(_action.delivery_ids, 1), 0),
                   case when coalesce(array_length(_action.delivery_ids, 1), 0) = 1 then 'y' else 'ies' end, coalesce(_target_label, 'target driver')),
            'driver', _action.target_driver_id, _target_label,
            case when _target_route is null and _action.action_type in ('reassign', 'transfer') then 'failed' else 'success' end,
            now(),
            case when _target_route is null and _action.action_type in ('reassign', 'transfer')
                 then 'Target driver has no route today; manifest not changed'
                 else 'Route manifest updated' end,
            'pending', now() + interval '10 minutes')
    returning id into _step;

    if _action.target_driver_id is not null then
      insert into public.driver_notifications (tenant_id, driver_id, step_id, title, body, context_ref)
      values (_rec.tenant_id, _action.target_driver_id, _step, 'New instruction from Dispatch',
              format('%s deliveries added to your route. Please acknowledge.', coalesce(array_length(_action.delivery_ids, 1), 0)),
              'REC-' || _rec.number);
    end if;
    _target_route := null;
    _target_label := null;
  end loop;

  update public.commits c
  set status = case
    when not exists (select 1 from public.execution_steps where commit_id = c.id and status = 'failed') then 'in-progress'
    when not exists (select 1 from public.execution_steps where commit_id = c.id and status = 'success') then 'failed'
    else 'partially-failed' end
  where c.id = _commit;

  update public.recoveries set status = 'committed' where id = _recovery_id;
  if _rec.alert_id is not null then
    insert into public.alert_events (alert_id, event, description, actor_id)
    values (_rec.alert_id, 'Recovery Committed', trim(_justification), auth.uid());
  end if;
  perform public.log_decision(_rec.tenant_id, 'recovery-commit', _recovery_id, _rec.alert_id, _rec.delivery_id,
    'executed', trim(_justification), coalesce(_evidence, '{}'));
  return _commit;
end;
$$;

create or replace function public.close_recovery(_recovery_id uuid, _outcome text, _notes text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  _rec public.recoveries%rowtype;
begin
  select * into _rec from public.recoveries where id = _recovery_id for update;
  if _rec.id is null then raise exception 'Recovery not found' using errcode = '22023'; end if;
  perform public.require_tenant_role(_rec.tenant_id, array['dispatch-manager']);
  if _rec.status <> 'committed' then
    raise exception 'Only committed recoveries can be closed' using errcode = '22023';
  end if;
  if _outcome not in ('successful', 'partial', 'failed') then
    raise exception 'Unknown outcome %', _outcome using errcode = '22023';
  end if;

  update public.recoveries set status = 'closed', closure_outcome = _outcome, closure_notes = nullif(trim(_notes), ''), closed_at = now()
  where id = _recovery_id;
  update public.commits
  set completed_at = coalesce(completed_at, now()),
      status = case _outcome when 'successful' then 'completed' when 'failed' then 'failed' else 'partially-failed' end
  where recovery_id = _recovery_id;
  if _rec.alert_id is not null then
    update public.alerts
    set status = 'closed', closed_at = now(), handled_by = auth.uid(),
        outcome = case _outcome when 'failed' then 'closed' else 'resolved' end,
        sla_outcome = case _outcome when 'successful' then 'met' when 'partial' then 'at-risk' else 'breached' end,
        resolution_notes = nullif(trim(_notes), '')
    where id = _rec.alert_id;
    insert into public.alert_events (alert_id, event, description, actor_id)
    values (_rec.alert_id, 'Alert Resolved', coalesce(nullif(trim(_notes), ''), 'Recovery closed: ' || _outcome), auth.uid());
  end if;
  perform public.log_decision(_rec.tenant_id, 'recovery-closed', _recovery_id, _rec.alert_id, _rec.delivery_id,
    _outcome, _notes, '{}');
end;
$$;

-- Manual exception raised by a dispatcher (e.g. from a failed execution step)
create or replace function public.create_manual_alert(
  _entity_type text, _entity_id uuid, _severity text, _risk text, _description text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  _tenant uuid;
  _id uuid;
begin
  _tenant := case _entity_type
    when 'route' then (select tenant_id from public.routes where id = _entity_id)
    when 'delivery' then (select tenant_id from public.deliveries where id = _entity_id)
    when 'driver' then (select tenant_id from public.drivers where id = _entity_id)
  end;
  if _tenant is null then raise exception 'Entity not found' using errcode = '22023'; end if;
  perform public.require_tenant_role(_tenant, array['dispatch-manager', 'operations-manager', 'fleet-supervisor', 'driver']);

  insert into public.alerts (tenant_id, alert_type, severity, entity_type, route_id, delivery_id, driver_id,
                             primary_risk_driver, description, is_manual, created_by)
  values (_tenant, 'manual-exception', coalesce(_severity, 'medium'), _entity_type,
          case when _entity_type = 'route' then _entity_id end,
          case when _entity_type = 'delivery' then _entity_id end,
          case when _entity_type = 'driver' then _entity_id end,
          coalesce(nullif(trim(_risk), ''), 'Manual exception'), nullif(trim(_description), ''), true, auth.uid())
  returning id into _id;
  insert into public.alert_events (alert_id, event, description, actor_id)
  values (_id, 'Alert Created', 'Raised manually', auth.uid());
  return _id;
end;
$$;

-- VIP delivery decision: accept the delay (logged) or hand off to escalation/recovery
create or replace function public.vip_delivery_decision(_delivery_id uuid, _decision text, _notes text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  _tenant uuid;
  _recovery uuid;
begin
  select tenant_id into _tenant from public.deliveries where id = _delivery_id;
  if _tenant is null then raise exception 'Delivery not found' using errcode = '22023'; end if;
  perform public.require_tenant_role(_tenant, array['dispatch-manager']);

  if _decision = 'accept-delay' then
    update public.deliveries set status = 'delayed' where id = _delivery_id and status in ('pending', 'in-progress');
  elsif _decision in ('reroute', 'escalate') then
    _recovery := public.start_recovery('delivery', _delivery_id);
  else
    raise exception 'Unknown decision %', _decision using errcode = '22023';
  end if;
  perform public.log_decision(_tenant, 'vip-decision', _recovery, null, _delivery_id, _decision, _notes, '{}');
  return _recovery;
end;
$$;

-- Driver-side acknowledgement of an instruction (also closes the step's ack)
create or replace function public.acknowledge_notification(_notification_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  _n public.driver_notifications%rowtype;
begin
  select * into _n from public.driver_notifications where id = _notification_id;
  if _n.id is null then raise exception 'Notification not found' using errcode = '22023'; end if;
  if not exists (select 1 from public.drivers where id = _n.driver_id and user_id = auth.uid())
     and not public.has_tenant_role(_n.tenant_id, array['dispatch-manager']) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  update public.driver_notifications set status = 'acknowledged', acknowledged_at = now() where id = _notification_id;
  if _n.step_id is not null then
    update public.execution_steps set ack_status = 'acknowledged' where id = _n.step_id;
  end if;
end;
$$;

revoke execute on function public.log_decision(uuid, text, uuid, uuid, uuid, text, text, jsonb) from anon, authenticated;
revoke execute on function public.start_recovery(text, uuid) from anon;
revoke execute on function public.add_recovery_action(uuid, text, uuid, uuid, uuid[], text) from anon;
revoke execute on function public.remove_recovery_action(uuid) from anon;
revoke execute on function public.request_escalation(uuid, text, text, text, numeric, numeric) from anon;
revoke execute on function public.decide_escalation(uuid, text, text, text[]) from anon;
revoke execute on function public.commit_recovery(uuid, text, jsonb, jsonb) from anon;
revoke execute on function public.close_recovery(uuid, text, text) from anon;
revoke execute on function public.recovery_policy_check(uuid) from anon;
revoke execute on function public.create_manual_alert(text, uuid, text, text, text) from anon;
revoke execute on function public.vip_delivery_decision(uuid, text, text) from anon;
revoke execute on function public.acknowledge_notification(uuid) from anon;

-- ---------------------------------------------------------------------------
-- Row level security: tenant members read their tenant's operations data;
-- writes go through the RPCs above (plus fleet edits for supervisors).
-- ---------------------------------------------------------------------------
do $$
declare
  _t text;
begin
  foreach _t in array array['depots', 'drivers', 'vehicles', 'routes', 'stops', 'deliveries', 'alerts',
                            'recoveries', 'escalations', 'commits', 'driver_notifications', 'decision_log', 'tenant_policies'] loop
    execute format('alter table public.%I enable row level security', _t);
    execute format('create policy "tenant members read" on public.%I for select to authenticated using (public.is_tenant_member(tenant_id))', _t);
    execute format('revoke insert, update, delete on public.%I from authenticated, anon', _t);
  end loop;
end;
$$;

alter table public.alert_events enable row level security;
alter table public.recovery_actions enable row level security;
alter table public.execution_steps enable row level security;
revoke insert, update, delete on public.alert_events, public.recovery_actions, public.execution_steps from authenticated, anon;

create policy "tenant members read" on public.alert_events for select to authenticated
  using (exists (select 1 from public.alerts a where a.id = alert_id and public.is_tenant_member(a.tenant_id)));
create policy "tenant members read" on public.recovery_actions for select to authenticated
  using (exists (select 1 from public.recoveries r where r.id = recovery_id and public.is_tenant_member(r.tenant_id)));
create policy "tenant members read" on public.execution_steps for select to authenticated
  using (exists (select 1 from public.commits c where c.id = commit_id and public.is_tenant_member(c.tenant_id)));

-- customer contact details: dispatch and ops only (not drivers or fleet)
-- (a column-level revoke can't override a table grant, so grant the
-- non-contact columns explicitly; clients must name the columns they read)
revoke select on public.deliveries from authenticated, anon;
grant select (id, tenant_id, stop_id, code, priority, priority_reason, package_count, package_weight_kg,
              status, penalty_exposure, contract_value, created_at, updated_at)
  on public.deliveries to authenticated;
create or replace function public.delivery_contact(_delivery_id uuid)
returns table (contact_name text, contact_phone text, contact_email text)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  _tenant uuid;
begin
  select tenant_id into _tenant from public.deliveries where id = _delivery_id;
  perform public.require_tenant_role(_tenant, array['dispatch-manager', 'operations-manager']);
  return query select d.contact_name, d.contact_phone, d.contact_email from public.deliveries d where d.id = _delivery_id;
end;
$$;
revoke execute on function public.delivery_contact(uuid) from anon;

insert into public.tenant_policies (tenant_id) select id from public.tenants on conflict do nothing;

create or replace function public.tenant_policy_defaults()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.tenant_policies (tenant_id) values (new.id) on conflict do nothing;
  return new;
end;
$$;
create trigger tenants_policy_defaults after insert on public.tenants
  for each row execute function public.tenant_policy_defaults();

notify pgrst, 'reload schema';
