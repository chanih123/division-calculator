-- Stage 8: polish and the final security review.
-- 1. Sign-up: the phone in the profile must match the login e-mail.
-- 2. The login e-mail cannot be changed to anything that does not match the profile phone.
-- 3. One receipt photo belongs to one expense only.
-- 4. admin_find_user(): the site admin looks up a user by phone (for a password reset).

-- ---------------------------------------------------------------------------
-- The internal login e-mail for a phone: "0501234567" -> "972501234567@phone.invalid".
-- Same rule as lib/auth/phone.ts (phoneToInternalEmail).
-- ---------------------------------------------------------------------------
create function private.internal_email(p_phone text)
returns text
language sql immutable set search_path = ''
as $$
  select '972' || substr(p_phone, 2) || '@phone.invalid';
$$;

-- ---------------------------------------------------------------------------
-- 1. Sign-up through the Supabase API directly (with the public key) could set any
--    phone in the metadata. Now the profile phone must be the one the e-mail is for.
-- ---------------------------------------------------------------------------
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_phone text := new.raw_user_meta_data ->> 'phone';
begin
  if v_phone is null or new.email is distinct from private.internal_email(v_phone) then
    raise exception 'the phone does not match the login e-mail' using errcode = 'check_violation';
  end if;

  insert into public.profiles (id, display_name, phone)
  values (new.id, new.raw_user_meta_data ->> 'display_name', v_phone);
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. With e-mail confirmation off, a user could change their own e-mail to the internal
--    e-mail of another phone, and sign in with that phone from then on. The e-mail may
--    change only to the one that matches the profile phone (so the phone itself can be
--    changed from the SQL Editor: first the profile, then the e-mail).
-- ---------------------------------------------------------------------------
create function private.auth_users_keep_email()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.email is distinct from (
    select private.internal_email(phone) from public.profiles where id = new.id
  ) then
    raise exception 'the login e-mail cannot be changed' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger auth_users_keep_email
  before update of email on auth.users
  for each row
  when (new.email is distinct from old.email)
  execute function private.auth_users_keep_email();

-- ---------------------------------------------------------------------------
-- 3. Two expenses cannot point to the same photo. Otherwise removing the photo from one
--    expense would delete the file that the other one still shows.
-- ---------------------------------------------------------------------------
create unique index expenses_receipt_path_unique
  on public.expenses (receipt_path)
  where receipt_path is not null;

-- ---------------------------------------------------------------------------
-- 4. Site admin: app_metadata.site_admin = true on the user (set from the SQL Editor).
--    Users cannot change their own app_metadata, unlike user_metadata.
-- ---------------------------------------------------------------------------
create function private.is_site_admin()
returns boolean
language sql stable set search_path = ''
as $$
  select coalesce((auth.jwt() -> 'app_metadata' ->> 'site_admin')::boolean, false);
$$;

-- The user with this phone (local format, "0501234567"): id and name only.
create function public.admin_find_user(p_phone text)
returns table (id uuid, display_name text)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.is_site_admin() then
    raise exception 'site admins only' using errcode = 'insufficient_privilege';
  end if;

  return query
    select p.id, p.display_name from public.profiles p where p.phone = p_phone;
end;
$$;

-- New functions are granted to anon and authenticated by default in Supabase: be explicit.
revoke all on function private.internal_email(text) from public, anon;
revoke all on function private.auth_users_keep_email() from public, anon, authenticated;
revoke all on function private.is_site_admin() from public, anon;
revoke all on function public.admin_find_user(text) from public, anon;

grant execute on function private.internal_email(text) to authenticated;
grant execute on function private.is_site_admin() to authenticated;
grant execute on function public.admin_find_user(text) to authenticated;
