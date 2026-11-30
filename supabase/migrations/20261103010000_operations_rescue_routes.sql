-- Commit fix: reassigning / rescuing to an available driver who has no route
-- today now creates a rescue route for them (previously the step failed).
-- Rescue actions also move the selected deliveries.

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

      -- an available driver without a route today gets a rescue route
      if _target_route is null and _action.action_type in ('reassign', 'rescue', 'transfer') then
        insert into public.routes (tenant_id, code, depot_id, driver_id, status, last_activity_at)
        select _rec.tenant_id, 'RT-' || substr(d.code, 5) || 'R', d.depot_id, d.id, 'in_progress', now()
        from public.drivers d where d.id = _action.target_driver_id
        on conflict (tenant_id, code, service_date) do update set last_activity_at = now()
        returning id into _target_route;
        update public.drivers set execution_state = 'Assigned' where id = _action.target_driver_id and execution_state = 'Available';
      end if;
    end if;

    if _action.action_type in ('reassign', 'rescue', 'transfer') and _target_route is not null then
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

notify pgrst, 'reload schema';
