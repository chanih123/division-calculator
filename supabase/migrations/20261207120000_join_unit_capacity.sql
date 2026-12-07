-- "This is me" works only while the unit has room: connected users < headcount.
-- get_invite also tells how many users are connected to each unit.

create or replace function public.get_invite(p_token uuid)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_event public.events;
begin
  if v_user is null then
    raise exception 'not signed in' using errcode = 'insufficient_privilege';
  end if;

  select * into v_event from public.events where invite_token = p_token;
  if not found then
    return null;
  end if;

  return jsonb_build_object(
    'event_id', v_event.id,
    'name', v_event.name,
    'status', v_event.status,
    'my_unit_id', (
      select unit_id from public.unit_members
      where event_id = v_event.id and user_id = v_user
    ),
    'units', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', u.id,
          'name', u.name,
          'headcount', u.headcount,
          'has_members', exists (select 1 from public.unit_members m where m.unit_id = u.id),
          'member_count', (select count(*) from public.unit_members m where m.unit_id = u.id)
        )
        order by u.created_at, u.name
      )
      from public.units u
      where u.event_id = v_event.id
    ), '[]'::jsonb)
  );
end;
$$;

create or replace function public.join_unit(p_token uuid, p_unit_id uuid)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_event_id uuid;
  v_current_unit uuid;
  v_headcount integer;
begin
  if v_user is null then
    raise exception 'not signed in' using errcode = 'insufficient_privilege';
  end if;

  select id into v_event_id from public.events where invite_token = p_token;
  if v_event_id is null then
    raise exception 'invalid invite link' using errcode = 'no_data_found';
  end if;

  -- Lock the unit row, so two people cannot take the last place at the same moment.
  select headcount into v_headcount
  from public.units where id = p_unit_id and event_id = v_event_id
  for update;
  if v_headcount is null then
    raise exception 'unit is not part of this event' using errcode = 'no_data_found';
  end if;

  select unit_id into v_current_unit
  from public.unit_members where event_id = v_event_id and user_id = v_user;

  if v_current_unit = p_unit_id then
    return v_event_id;
  elsif v_current_unit is not null then
    raise exception 'already a member of another unit in this event'
      using errcode = 'unique_violation';
  end if;

  if (select count(*) from public.unit_members where unit_id = p_unit_id) >= v_headcount then
    raise exception 'unit is full' using errcode = 'check_violation';
  end if;

  insert into public.unit_members (unit_id, event_id, user_id)
  values (p_unit_id, v_event_id, v_user);

  return v_event_id;
end;
$$;
