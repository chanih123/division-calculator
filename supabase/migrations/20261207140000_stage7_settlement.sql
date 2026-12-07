-- Stage 7: closing the event and the settlement report.
-- 1. events.closed_at: when the event was last closed. The report lists as "paid"
--    only the transfers marked since then (older ones already count in the balances).
-- 2. events.settlement_version: goes up on every mark, unmark and status change, so
--    a mark is saved only if the app calculated it on the latest state.
-- 3. New status change: completed -> closed (unmarking after the event was completed).
-- 4. Marking and unmarking go only through mark_transfer() / unmark_transfer().
--    Anyone who may mark (a member of the paying unit, or an organizer) may unmark.
-- 5. complete_event() can check the version too, so it never completes on a stale state.

-- ---------------------------------------------------------------------------
-- 1 + 2. New columns, readable by participants (never writable directly)
-- ---------------------------------------------------------------------------
alter table public.events
  add column closed_at timestamptz,
  add column settlement_version integer not null default 0;

grant select (closed_at, settlement_version) on public.events to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Status changes: also completed -> closed. Closing stamps closed_at; every
--    status change bumps the version.
-- ---------------------------------------------------------------------------
create or replace function private.events_before_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.split_method is distinct from old.split_method and old.status <> 'open' then
    raise exception 'split method can change only while the event is open'
      using errcode = 'check_violation';
  end if;

  if new.status is distinct from old.status then
    if not (
         (old.status = 'open' and new.status = 'closed')
      or (old.status = 'closed' and new.status in ('open', 'completed'))
      or (old.status = 'completed' and new.status in ('open', 'closed'))
    ) then
      raise exception 'invalid status change from % to %', old.status, new.status
        using errcode = 'check_violation';
    end if;

    if old.status = 'open' and new.status = 'closed' then
      new.closed_at := now();
    end if;
    new.settlement_version := old.settlement_version + 1;
  end if;

  return new;
end;
$$;

-- Every added or removed transfer bumps the event's version.
create function private.transfers_bump_version()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.events
  set settlement_version = settlement_version + 1
  where id = coalesce(new.event_id, old.event_id);
  return null;
end;
$$;

create trigger transfers_bump_version
  after insert or delete on public.transfers
  for each row execute function private.transfers_bump_version();

revoke all on function private.transfers_bump_version() from public;

-- ---------------------------------------------------------------------------
-- 4. Marking and unmarking only through the functions below.
-- ---------------------------------------------------------------------------
revoke insert, delete on public.transfers from authenticated;
drop policy "transfers: payer or organizer marks while closed" on public.transfers;
drop policy "transfers: marker or organizer unmarks while closed" on public.transfers;

-- "I paid": saves one transfer, in the exact amount (agorot) the app calculated.
-- Locks the event row, so two marks at the same moment run one after the other;
-- the second sees a new version and fails instead of saving the same payment twice.
create function public.mark_transfer(
  p_event_id uuid,
  p_from_unit_id uuid,
  p_to_unit_id uuid,
  p_amount integer,
  p_expected_version integer
)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_event public.events;
  v_id uuid;
begin
  if v_user is null then
    raise exception 'not signed in' using errcode = 'insufficient_privilege';
  end if;

  select * into v_event from public.events where id = p_event_id for update;
  if not found or not private.is_event_participant(p_event_id) then
    raise exception 'not a participant in this event' using errcode = 'insufficient_privilege';
  end if;

  if v_event.status <> 'closed' then
    raise exception 'transfers can be marked only while the event is closed'
      using errcode = 'check_violation';
  end if;

  if not exists (select 1 from public.units where id = p_from_unit_id and event_id = p_event_id)
     or not exists (select 1 from public.units where id = p_to_unit_id and event_id = p_event_id) then
    raise exception 'unit is not part of this event' using errcode = 'no_data_found';
  end if;

  if not (private.is_unit_member(p_from_unit_id) or private.is_event_organizer(p_event_id)) then
    raise exception 'only the paying unit or an organizer can mark this transfer'
      using errcode = 'insufficient_privilege';
  end if;

  if p_expected_version is distinct from v_event.settlement_version then
    raise exception 'the settlement changed, recalculate and try again'
      using errcode = 'serialization_failure';
  end if;

  insert into public.transfers (event_id, from_unit_id, to_unit_id, amount, created_by)
  values (p_event_id, p_from_unit_id, p_to_unit_id, p_amount, v_user)
  returning id into v_id;

  return v_id;
end;
$$;

-- Cancel a mark made by mistake. Only marks from the current round (since the last
-- close). If the event was completed, it goes back to closed.
create function public.unmark_transfer(p_transfer_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_transfer public.transfers;
  v_event public.events;
begin
  if auth.uid() is null then
    raise exception 'not signed in' using errcode = 'insufficient_privilege';
  end if;

  select * into v_transfer from public.transfers where id = p_transfer_id;
  if not found or not private.is_event_participant(v_transfer.event_id) then
    raise exception 'transfer not found' using errcode = 'no_data_found';
  end if;

  select * into v_event from public.events where id = v_transfer.event_id for update;

  if not (private.is_unit_member(v_transfer.from_unit_id) or private.is_event_organizer(v_transfer.event_id)) then
    raise exception 'only the paying unit or an organizer can unmark this transfer'
      using errcode = 'insufficient_privilege';
  end if;

  if v_event.status not in ('closed', 'completed') then
    raise exception 'transfers can be unmarked only while the event is closed'
      using errcode = 'check_violation';
  end if;

  if v_event.closed_at is null or v_transfer.created_at < v_event.closed_at then
    raise exception 'this transfer belongs to an earlier round and cannot be unmarked'
      using errcode = 'check_violation';
  end if;

  delete from public.transfers where id = p_transfer_id;

  if v_event.status = 'completed' then
    update public.events set status = 'closed' where id = v_event.id;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. complete_event with an optional version check.
-- ---------------------------------------------------------------------------
drop function public.complete_event(uuid);

create function public.complete_event(p_event_id uuid, p_expected_version integer default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_event public.events;
begin
  if not private.is_event_participant(p_event_id) then
    raise exception 'not a participant in this event' using errcode = 'insufficient_privilege';
  end if;

  select * into v_event from public.events where id = p_event_id for update;

  if v_event.status <> 'closed' then
    raise exception 'only a closed event can be completed' using errcode = 'check_violation';
  end if;

  if p_expected_version is not null and p_expected_version <> v_event.settlement_version then
    raise exception 'the settlement changed, recalculate and try again'
      using errcode = 'serialization_failure';
  end if;

  update public.events set status = 'completed' where id = p_event_id;
end;
$$;

revoke all on function public.mark_transfer(uuid, uuid, uuid, integer, integer) from public, anon;
revoke all on function public.unmark_transfer(uuid) from public, anon;
revoke all on function public.complete_event(uuid, integer) from public, anon;

grant execute on function public.mark_transfer(uuid, uuid, uuid, integer, integer) to authenticated;
grant execute on function public.unmark_transfer(uuid) to authenticated;
grant execute on function public.complete_event(uuid, integer) to authenticated;
