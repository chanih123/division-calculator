-- Stage 3: Row Level Security, per the permissions table in docs/spec.md.
-- "Participant" = a user who belongs to a unit in the event, or one of its organizers.

-- ---------------------------------------------------------------------------
-- Helper functions (schema "private" is not exposed through the API)
-- ---------------------------------------------------------------------------

create function private.is_event_member(p_event_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.unit_members
    where event_id = p_event_id and user_id = (select auth.uid())
  );
$$;

create function private.is_event_organizer(p_event_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.event_organizers
    where event_id = p_event_id and user_id = (select auth.uid())
  );
$$;

create function private.is_event_participant(p_event_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.is_event_member(p_event_id) or private.is_event_organizer(p_event_id);
$$;

-- Is the given user (not necessarily the current one) part of the event?
create function private.is_user_in_event(p_event_id uuid, p_user_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.unit_members where event_id = p_event_id and user_id = p_user_id)
      or exists (select 1 from public.event_organizers where event_id = p_event_id and user_id = p_user_id);
$$;

create function private.is_unit_member(p_unit_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.unit_members
    where unit_id = p_unit_id and user_id = (select auth.uid())
  );
$$;

create function private.event_status(p_event_id uuid)
returns public.event_status
language sql stable security definer set search_path = ''
as $$
  select status from public.events where id = p_event_id;
$$;

-- Does the current user share at least one event with the given user?
create function private.shares_event_with(p_user_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from (
      select event_id from public.unit_members where user_id = p_user_id
      union
      select event_id from public.event_organizers where user_id = p_user_id
    ) theirs
    where private.is_event_participant(theirs.event_id)
  );
$$;

-- The one who entered the expense, or an organizer, and only while the event is open.
create function private.can_edit_expense(p_expense_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.expenses e
    join public.events ev on ev.id = e.event_id
    where e.id = p_expense_id
      and ev.status = 'open'
      and (e.created_by = (select auth.uid()) or private.is_event_organizer(e.event_id))
  );
$$;

-- Receipts are stored as "<event_id>/<file name>". Returns null for any other shape.
create function private.event_id_from_path(p_name text)
returns uuid
language sql immutable set search_path = ''
as $$
  select case
    when split_part(p_name, '/', 1) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then split_part(p_name, '/', 1)::uuid
  end;
$$;

revoke all on all functions in schema private from public;
grant usage on schema private to authenticated;
grant execute on all functions in schema private to authenticated;

-- ---------------------------------------------------------------------------
-- Table privileges: only what the policies below can allow. Column lists
-- make ids, event links and "who entered it" impossible to change.
-- ---------------------------------------------------------------------------

revoke all on all tables in schema public from anon, authenticated;

grant select, update (display_name) on public.profiles to authenticated;
grant select, update (name, split_method, status) on public.events to authenticated;
grant select, insert, delete on public.event_organizers to authenticated;
grant select, insert, update (name, headcount, payment_phone), delete on public.units to authenticated;
grant select, delete on public.unit_members to authenticated;
grant select, insert, update (amount, paid_by_unit_id, description, receipt_path), delete
  on public.expenses to authenticated;
grant select, insert, update (headcount_override), delete on public.expense_participants to authenticated;
grant select, insert, delete on public.transfers to authenticated;

alter table public.profiles enable row level security;
alter table public.events enable row level security;
alter table public.event_organizers enable row level security;
alter table public.units enable row level security;
alter table public.unit_members enable row level security;
alter table public.expenses enable row level security;
alter table public.expense_participants enable row level security;
alter table public.transfers enable row level security;

-- ---------------------------------------------------------------------------
-- Policies
-- ---------------------------------------------------------------------------

-- profiles: your own, and people you share an event with.
create policy "profiles: read own and co-participants" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or private.shares_event_with(id));

create policy "profiles: update own" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- events: participants read; organizers update. Created only via create_event().
create policy "events: participants read" on public.events
  for select to authenticated
  using (private.is_event_participant(id));

create policy "events: organizers update" on public.events
  for update to authenticated
  using (private.is_event_organizer(id))
  with check (private.is_event_organizer(id));

-- event_organizers: organizers appoint participants, and remove organizers.
create policy "organizers: participants read" on public.event_organizers
  for select to authenticated
  using (private.is_event_participant(event_id));

create policy "organizers: organizers appoint participants" on public.event_organizers
  for insert to authenticated
  with check (
    private.is_event_organizer(event_id)
    and private.is_user_in_event(event_id, user_id)
  );

create policy "organizers: organizers remove" on public.event_organizers
  for delete to authenticated
  using (private.is_event_organizer(event_id));

-- units: participants read; organizers add and delete while open; organizer
-- or own-unit member updates (name and headcount only while open, by trigger).
create policy "units: participants read" on public.units
  for select to authenticated
  using (private.is_event_participant(event_id));

create policy "units: organizers add while open" on public.units
  for insert to authenticated
  with check (
    private.is_event_organizer(event_id)
    and private.event_status(event_id) = 'open'
  );

create policy "units: organizer or own unit update" on public.units
  for update to authenticated
  using (private.is_event_organizer(event_id) or private.is_unit_member(id))
  with check (private.is_event_organizer(event_id) or private.is_unit_member(id));

create policy "units: organizers delete while open" on public.units
  for delete to authenticated
  using (
    private.is_event_organizer(event_id)
    and private.event_status(event_id) = 'open'
  );

-- unit_members: joining is only through the invite functions below.
create policy "unit members: participants read" on public.unit_members
  for select to authenticated
  using (private.is_event_participant(event_id));

create policy "unit members: leave own or organizer removes" on public.unit_members
  for delete to authenticated
  using (user_id = (select auth.uid()) or private.is_event_organizer(event_id));

-- expenses: participants read and add while open; author or organizer edits while open.
create policy "expenses: participants read" on public.expenses
  for select to authenticated
  using (private.is_event_participant(event_id));

create policy "expenses: participants add while open" on public.expenses
  for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and private.is_event_participant(event_id)
    and private.event_status(event_id) = 'open'
  );

create policy "expenses: author or organizer update while open" on public.expenses
  for update to authenticated
  using (private.can_edit_expense(id))
  with check (private.can_edit_expense(id));

create policy "expenses: author or organizer delete while open" on public.expenses
  for delete to authenticated
  using (private.can_edit_expense(id));

-- expense_participants: same rules as the expense they belong to.
create policy "expense participants: participants read" on public.expense_participants
  for select to authenticated
  using (private.is_event_participant(event_id));

create policy "expense participants: expense editors add" on public.expense_participants
  for insert to authenticated
  with check (private.can_edit_expense(expense_id));

create policy "expense participants: expense editors update" on public.expense_participants
  for update to authenticated
  using (private.can_edit_expense(expense_id))
  with check (private.can_edit_expense(expense_id));

create policy "expense participants: expense editors delete" on public.expense_participants
  for delete to authenticated
  using (private.can_edit_expense(expense_id));

-- transfers ("I paid"): paying unit's members or organizers mark, while closed;
-- the one who marked or an organizer unmarks, while closed.
create policy "transfers: participants read" on public.transfers
  for select to authenticated
  using (private.is_event_participant(event_id));

create policy "transfers: payer or organizer marks while closed" on public.transfers
  for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and private.event_status(event_id) = 'closed'
    and (private.is_unit_member(from_unit_id) or private.is_event_organizer(event_id))
  );

create policy "transfers: marker or organizer unmarks while closed" on public.transfers
  for delete to authenticated
  using (
    private.event_status(event_id) = 'closed'
    and (created_by = (select auth.uid()) or private.is_event_organizer(event_id))
  );

-- ---------------------------------------------------------------------------
-- Functions callable from the app (security definer: each checks its own rules)
-- ---------------------------------------------------------------------------

-- New event: the creator becomes organizer and a member of their own unit.
create function public.create_event(
  p_name text,
  p_split_method public.split_method,
  p_unit_name text,
  p_headcount integer
)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_event_id uuid;
  v_unit_id uuid;
begin
  if v_user is null then
    raise exception 'not signed in' using errcode = 'insufficient_privilege';
  end if;

  insert into public.events (name, split_method, created_by)
  values (p_name, coalesce(p_split_method, 'byHeadcount'), v_user)
  returning id into v_event_id;

  insert into public.event_organizers (event_id, user_id) values (v_event_id, v_user);

  insert into public.units (event_id, name, headcount)
  values (v_event_id, p_unit_name, p_headcount)
  returning id into v_unit_id;

  insert into public.unit_members (unit_id, event_id, user_id) values (v_unit_id, v_event_id, v_user);

  return v_event_id;
end;
$$;

-- What the invite page may show: event name, status and units. Nothing else.
-- Returns null when the token does not match any event.
create function public.get_invite(p_token uuid)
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
          'has_members', exists (select 1 from public.unit_members m where m.unit_id = u.id)
        )
        order by u.created_at, u.name
      )
      from public.units u
      where u.event_id = v_event.id
    ), '[]'::jsonb)
  );
end;
$$;

-- "This is me": join an existing unit. Allowed in any event status.
create function public.join_unit(p_token uuid, p_unit_id uuid)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_event_id uuid;
  v_current_unit uuid;
begin
  if v_user is null then
    raise exception 'not signed in' using errcode = 'insufficient_privilege';
  end if;

  select id into v_event_id from public.events where invite_token = p_token;
  if v_event_id is null then
    raise exception 'invalid invite link' using errcode = 'no_data_found';
  end if;

  if not exists (select 1 from public.units where id = p_unit_id and event_id = v_event_id) then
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

  insert into public.unit_members (unit_id, event_id, user_id)
  values (p_unit_id, v_event_id, v_user);

  return v_event_id;
end;
$$;

-- "Add": create a new unit through the invite link and join it. Only while open.
create function public.add_unit_via_invite(p_token uuid, p_name text, p_headcount integer)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_event public.events;
  v_unit_id uuid;
begin
  if v_user is null then
    raise exception 'not signed in' using errcode = 'insufficient_privilege';
  end if;

  select * into v_event from public.events where invite_token = p_token;
  if not found then
    raise exception 'invalid invite link' using errcode = 'no_data_found';
  end if;

  if v_event.status <> 'open' then
    raise exception 'new units can be added only while the event is open'
      using errcode = 'check_violation';
  end if;

  if exists (select 1 from public.unit_members where event_id = v_event.id and user_id = v_user) then
    raise exception 'already a member of a unit in this event' using errcode = 'unique_violation';
  end if;

  insert into public.units (event_id, name, headcount)
  values (v_event.id, p_name, p_headcount)
  returning id into v_unit_id;

  insert into public.unit_members (unit_id, event_id, user_id)
  values (v_unit_id, v_event.id, v_user);

  return v_unit_id;
end;
$$;

-- New invite link for the event; the old one stops working. Organizers only.
create function public.rotate_invite_token(p_event_id uuid)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_token uuid;
begin
  if not private.is_event_organizer(p_event_id) then
    raise exception 'only organizers can change the invite link'
      using errcode = 'insufficient_privilege';
  end if;

  update public.events set invite_token = gen_random_uuid()
  where id = p_event_id
  returning invite_token into v_token;

  return v_token;
end;
$$;

-- Closed -> completed, once every transfer is marked. Any participant may do it
-- (the app checks the balances with lib/calc before calling).
create function public.complete_event(p_event_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not private.is_event_participant(p_event_id) then
    raise exception 'not a participant in this event' using errcode = 'insufficient_privilege';
  end if;

  update public.events set status = 'completed'
  where id = p_event_id and status = 'closed';

  if not found then
    raise exception 'only a closed event can be completed' using errcode = 'check_violation';
  end if;
end;
$$;

revoke all on function public.create_event(text, public.split_method, text, integer) from public, anon;
revoke all on function public.get_invite(uuid) from public, anon;
revoke all on function public.join_unit(uuid, uuid) from public, anon;
revoke all on function public.add_unit_via_invite(uuid, text, integer) from public, anon;
revoke all on function public.rotate_invite_token(uuid) from public, anon;
revoke all on function public.complete_event(uuid) from public, anon;

grant execute on function public.create_event(text, public.split_method, text, integer) to authenticated;
grant execute on function public.get_invite(uuid) to authenticated;
grant execute on function public.join_unit(uuid, uuid) to authenticated;
grant execute on function public.add_unit_via_invite(uuid, text, integer) to authenticated;
grant execute on function public.rotate_invite_token(uuid) to authenticated;
grant execute on function public.complete_event(uuid) to authenticated;
