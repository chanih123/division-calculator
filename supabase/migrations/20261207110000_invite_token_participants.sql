-- Any participant of the event may see and share the invite link (not only organizers).
-- The token column stays hidden from plain "select"; this function is the only way to read it.
create or replace function public.get_invite_token(p_event_id uuid)
returns uuid
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_token uuid;
begin
  if not private.is_event_participant(p_event_id) then
    raise exception 'only participants can see the invite link'
      using errcode = 'insufficient_privilege';
  end if;

  select invite_token into v_token from public.events where id = p_event_id;
  return v_token;
end;
$$;
