-- Stage 3: core tables for events, payment units, expenses and transfers.
-- Money is always stored in agorot (integers). Names match lib/calc/types.ts.

create schema if not exists private;

create type public.split_method as enum ('byHeadcount', 'equalPerUnit');
create type public.event_status as enum ('open', 'closed', 'completed');

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

-- One row per auth user. Created by a trigger on sign-up.
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 60),
  phone text not null unique check (phone ~ '^0[0-9]{8,9}$'),
  created_at timestamptz not null default now()
);

create table public.events (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 100),
  split_method public.split_method not null default 'byHeadcount',
  status public.event_status not null default 'open',
  -- Secret part of the invite link. Random, 122 bits.
  invite_token uuid not null unique default gen_random_uuid(),
  created_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now()
);

create table public.event_organizers (
  event_id uuid not null references public.events (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (event_id, user_id)
);

create table public.units (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  headcount integer not null check (headcount between 1 and 100),
  payment_phone text check (payment_phone ~ '^0[0-9]{8,9}$'),
  created_at timestamptz not null default now(),
  unique (event_id, name),
  -- Target of composite foreign keys that keep rows inside one event.
  unique (id, event_id)
);

create table public.unit_members (
  unit_id uuid not null,
  event_id uuid not null,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (unit_id, user_id),
  -- A user belongs to at most one unit per event.
  unique (event_id, user_id),
  foreign key (unit_id, event_id) references public.units (id, event_id) on delete cascade
);

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  amount integer not null check (amount > 0 and amount <= 100000000),
  paid_by_unit_id uuid not null,
  description text check (char_length(description) <= 200),
  -- Path inside the "receipts" storage bucket: <event_id>/<file name>.
  receipt_path text,
  created_by uuid not null default auth.uid() references public.profiles (id),
  created_at timestamptz not null default now(),
  unique (id, event_id),
  -- Not cascade: a unit that paid for something cannot be deleted. Deferred to the
  -- end of the transaction, so deleting a whole event (which cascades) still works.
  foreign key (paid_by_unit_id, event_id) references public.units (id, event_id)
    deferrable initially deferred
);

create table public.expense_participants (
  expense_id uuid not null,
  unit_id uuid not null,
  event_id uuid not null,
  -- Headcount for this expense only. Null means the unit's full headcount.
  headcount_override integer check (headcount_override >= 1),
  primary key (expense_id, unit_id),
  foreign key (expense_id, event_id) references public.expenses (id, event_id) on delete cascade,
  foreign key (unit_id, event_id) references public.units (id, event_id)
    deferrable initially deferred
);

-- A transfer between units that someone marked as paid.
create table public.transfers (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  from_unit_id uuid not null,
  to_unit_id uuid not null,
  amount integer not null check (amount > 0 and amount <= 100000000),
  created_by uuid not null default auth.uid() references public.profiles (id),
  created_at timestamptz not null default now(),
  check (from_unit_id <> to_unit_id),
  foreign key (from_unit_id, event_id) references public.units (id, event_id)
    deferrable initially deferred,
  foreign key (to_unit_id, event_id) references public.units (id, event_id)
    deferrable initially deferred
);

create index on public.units (event_id);
create index on public.unit_members (user_id);
create index on public.event_organizers (user_id);
create index on public.expenses (event_id);
create index on public.expense_participants (unit_id, event_id);
create index on public.transfers (event_id);
create index on public.transfers (from_unit_id, event_id);
create index on public.transfers (to_unit_id, event_id);

-- ---------------------------------------------------------------------------
-- Integrity triggers
-- ---------------------------------------------------------------------------

-- Create the profile from the sign-up metadata (display_name, phone).
create function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name, phone)
  values (new.id, new.raw_user_meta_data ->> 'display_name', new.raw_user_meta_data ->> 'phone');
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- Valid status changes, and split method only while open.
create function private.events_before_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.split_method is distinct from old.split_method and old.status <> 'open' then
    raise exception 'split method can change only while the event is open'
      using errcode = 'check_violation';
  end if;

  if new.status is distinct from old.status and not (
       (old.status = 'open' and new.status = 'closed')
    or (old.status = 'closed' and new.status in ('open', 'completed'))
    or (old.status = 'completed' and new.status = 'open')
  ) then
    raise exception 'invalid status change from % to %', old.status, new.status
      using errcode = 'check_violation';
  end if;

  return new;
end;
$$;

create trigger events_before_update
  before update on public.events
  for each row execute function private.events_before_update();

-- Name and headcount change only while the event is open (payment phone always).
create function private.units_before_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (new.name is distinct from old.name or new.headcount is distinct from old.headcount)
     and (select status from public.events where id = old.event_id) <> 'open' then
    raise exception 'unit name and headcount can change only while the event is open'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger units_before_update
  before update on public.units
  for each row execute function private.units_before_update();

-- When a unit's headcount drops, per-expense headcounts above it drop with it.
create function private.units_after_headcount_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.expense_participants
  set headcount_override = new.headcount
  where unit_id = new.id
    and headcount_override > new.headcount;
  return null;
end;
$$;

create trigger units_after_headcount_update
  after update of headcount on public.units
  for each row
  when (new.headcount < old.headcount)
  execute function private.units_after_headcount_update();

-- A per-expense headcount cannot exceed the unit's headcount.
create function private.expense_participants_check_headcount()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.headcount_override is not null
     and new.headcount_override > (select headcount from public.units where id = new.unit_id) then
    raise exception 'headcount for this expense exceeds the unit headcount'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger expense_participants_check_headcount
  before insert or update on public.expense_participants
  for each row execute function private.expense_participants_check_headcount();

-- The first user to join a unit becomes its payment phone, if none was set.
create function private.unit_members_fill_payment_phone()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.units u
  set payment_phone = p.phone
  from public.profiles p
  where u.id = new.unit_id
    and p.id = new.user_id
    and u.payment_phone is null;
  return null;
end;
$$;

create trigger unit_members_fill_payment_phone
  after insert on public.unit_members
  for each row execute function private.unit_members_fill_payment_phone();

-- An event always keeps at least one organizer (unless the event itself is deleted).
create function private.event_organizers_keep_one()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.events where id = old.event_id)
     and not exists (
       select 1 from public.event_organizers
       where event_id = old.event_id and user_id <> old.user_id
     ) then
    raise exception 'an event must keep at least one organizer'
      using errcode = 'check_violation';
  end if;
  return old;
end;
$$;

create trigger event_organizers_keep_one
  before delete on public.event_organizers
  for each row execute function private.event_organizers_keep_one();
