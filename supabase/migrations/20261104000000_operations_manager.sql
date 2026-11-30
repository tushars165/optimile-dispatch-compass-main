-- Operations Manager governance: approval response window, four-eyes rule on
-- escalation decisions, and a clarification round-trip with the dispatcher.

-- Minutes an Operations Manager has to decide an escalation before it shows as timed out
alter table public.tenant_policies
  add column if not exists escalation_response_minutes integer not null default 30
    check (escalation_response_minutes between 5 and 480);

alter table public.escalations
  add column if not exists clarification_response text,
  add column if not exists responded_at timestamptz;

create or replace function public.decide_escalation(_escalation_id uuid, _decision text, _notes text, _conditions text[])
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  _esc public.escalations%rowtype;
  _rec public.recoveries%rowtype;
begin
  select * into _esc from public.escalations where id = _escalation_id;
  if _esc.id is null then raise exception 'Escalation not found' using errcode = '22023'; end if;
  perform public.require_tenant_role(_esc.tenant_id, array['operations-manager']);
  if _esc.status <> 'pending' then
    raise exception 'Escalation is %, not awaiting a decision', _esc.status using errcode = '22023';
  end if;
  -- four-eyes: whoever asked for the exception cannot grant it, whatever roles they hold
  if _esc.requested_by = auth.uid() then
    raise exception 'You requested this escalation; another Operations Manager must decide it' using errcode = '42501';
  end if;
  if _decision not in ('approved', 'rejected', 'clarify') then
    raise exception 'Unknown decision %', _decision using errcode = '22023';
  end if;
  if char_length(trim(coalesce(_notes, ''))) < 10 then
    raise exception 'Explain the decision (at least 10 characters)' using errcode = '22023';
  end if;

  select * into _rec from public.recoveries where id = _esc.recovery_id;
  if _rec.status <> 'escalated' then
    raise exception 'Recovery is %, not awaiting approval', _rec.status using errcode = '22023';
  end if;

  update public.escalations
  set status = _decision, decided_by = auth.uid(), decided_at = now(),
      decision_notes = trim(_notes), conditions = coalesce(_conditions, '{}')
  where id = _escalation_id;

  update public.recoveries
  set status = case _decision when 'approved' then 'approved' when 'rejected' then 'rejected' else 'escalated' end,
      updated_at = now()
  where id = _esc.recovery_id;

  if _rec.alert_id is not null then
    insert into public.alert_events (alert_id, event, description, actor_id)
    values (_rec.alert_id,
      case _decision when 'approved' then 'Escalation Approved' when 'rejected' then 'Escalation Rejected'
        else 'Clarification Requested' end,
      trim(_notes), auth.uid());
  end if;

  perform public.log_decision(_esc.tenant_id,
    case _decision when 'approved' then 'escalation-approval' when 'rejected' then 'escalation-rejection'
      else 'escalation-request' end,
    _esc.recovery_id, _rec.alert_id, _rec.delivery_id,
    case _decision when 'clarify' then 'clarification-requested' else _decision end,
    trim(_notes),
    jsonb_build_object('policy', _esc.policy_name, 'threshold', _esc.threshold_value,
      'actual', _esc.actual_value, 'conditions', coalesce(_conditions, '{}')));
end;
$$;

-- Dispatcher answers a clarification request; the escalation returns to the queue.
create or replace function public.respond_to_clarification(_escalation_id uuid, _response text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  _esc public.escalations%rowtype;
  _rec public.recoveries%rowtype;
begin
  select * into _esc from public.escalations where id = _escalation_id;
  if _esc.id is null then raise exception 'Escalation not found' using errcode = '22023'; end if;
  perform public.require_tenant_role(_esc.tenant_id, array['dispatch-manager']);
  if _esc.status <> 'clarify' then
    raise exception 'No clarification was requested on this escalation' using errcode = '22023';
  end if;
  if char_length(trim(coalesce(_response, ''))) < 20 then
    raise exception 'Answer the question in at least 20 characters' using errcode = '22023';
  end if;

  update public.escalations
  set status = 'pending', clarification_response = trim(_response), responded_at = now()
  where id = _escalation_id;

  select * into _rec from public.recoveries where id = _esc.recovery_id;
  if _rec.alert_id is not null then
    insert into public.alert_events (alert_id, event, description, actor_id)
    values (_rec.alert_id, 'Clarification Provided', trim(_response), auth.uid());
  end if;
  perform public.log_decision(_esc.tenant_id, 'escalation-request', _esc.recovery_id, _rec.alert_id, _rec.delivery_id,
    'clarified', trim(_response), jsonb_build_object('policy', _esc.policy_name));
end;
$$;

revoke execute on function public.decide_escalation(uuid, text, text, text[]) from anon;
revoke execute on function public.respond_to_clarification(uuid, text) from anon;
