-- Stage 5: events and units screens.
-- 1. A unit with connected users cannot be deleted.
-- 2. The invite link is visible to organizers only.

-- ---------------------------------------------------------------------------
-- 1. Delete a unit only when it has no users.
-- unit_members cascades from units, so without this trigger deleting a unit
-- would silently remove its users from the event. Expenses already block the
-- delete through the foreign keys. Deleting a whole event still works.
-- ---------------------------------------------------------------------------
create function private.units_before_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.events where id = old.event_id)
     and exists (select 1 from public.unit_members where unit_id = old.id) then
    raise exception 'a unit with connected users cannot be deleted'
      using errcode = 'check_violation';
  end if;
  return old;
end;
$$;

create trigger units_before_delete
  before delete on public.units
  for each row execute function private.units_before_delete();

-- ---------------------------------------------------------------------------
-- 2. The invite token is no longer readable through "select" on events.
-- Organizers get it through get_invite_token(). Everyone else only has the link.
-- ---------------------------------------------------------------------------
revoke select on public.events from authenticated;
grant select (id, name, split_method, status, created_by, created_at) on public.events to authenticated;

create function public.get_invite_token(p_event_id uuid)
returns uuid
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_token uuid;
begin
  if not private.is_event_organizer(p_event_id) then
    raise exception 'only organizers can see the invite link'
      using errcode = 'insufficient_privilege';
  end if;

  select invite_token into v_token from public.events where id = p_event_id;
  return v_token;
end;
$$;

revoke all on function public.get_invite_token(uuid) from public, anon;
grant execute on function public.get_invite_token(uuid) to authenticated;
