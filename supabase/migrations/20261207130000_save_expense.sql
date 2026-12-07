-- Stage 6: expenses screen.
-- 1. save_expense(): adds or edits an expense together with its participants, in one
--    transaction, so an expense is never left without participants.
-- 2. A receipt path must point inside the expense's own event folder.

-- ---------------------------------------------------------------------------
-- 1. save_expense
-- Security invoker: runs with the caller's rights, so every existing Row Level
-- Security policy applies (participants add while open; the author or an
-- organizer edits while open). It opens no new permission.
-- p_expense_id null = new expense. p_participants is a JSON array of
-- {"unit_id": uuid, "headcount_override": integer or null}.
-- ---------------------------------------------------------------------------
create function public.save_expense(
  p_expense_id uuid,
  p_event_id uuid,
  p_amount integer,
  p_paid_by_unit_id uuid,
  p_description text,
  p_expense_date date,
  p_receipt_path text,
  p_participants jsonb
)
returns uuid
language plpgsql security invoker set search_path = ''
as $$
declare
  v_id uuid;
begin
  if auth.uid() is null then
    raise exception 'not signed in' using errcode = 'insufficient_privilege';
  end if;

  if p_participants is null
     or jsonb_typeof(p_participants) <> 'array'
     or jsonb_array_length(p_participants) = 0 then
    raise exception 'an expense needs at least one participant' using errcode = 'check_violation';
  end if;

  if (select count(distinct value ->> 'unit_id') from jsonb_array_elements(p_participants))
     <> jsonb_array_length(p_participants) then
    raise exception 'the same participant appears twice' using errcode = 'check_violation';
  end if;

  if p_expense_id is null then
    insert into public.expenses (event_id, amount, paid_by_unit_id, description, expense_date, receipt_path)
    values (
      p_event_id,
      p_amount,
      p_paid_by_unit_id,
      nullif(btrim(p_description), ''),
      coalesce(p_expense_date, (now() at time zone 'Asia/Jerusalem')::date),
      nullif(p_receipt_path, '')
    )
    returning id into v_id;
  else
    update public.expenses
    set amount = p_amount,
        paid_by_unit_id = p_paid_by_unit_id,
        description = nullif(btrim(p_description), ''),
        expense_date = coalesce(p_expense_date, expense_date),
        receipt_path = nullif(p_receipt_path, '')
    where id = p_expense_id and event_id = p_event_id
    returning id into v_id;

    -- Row Level Security hides rows the caller may not edit, so "nothing updated"
    -- means: no such expense, not allowed, or the event is not open.
    if v_id is null then
      raise exception 'expense not found or not editable' using errcode = 'insufficient_privilege';
    end if;

    delete from public.expense_participants where expense_id = v_id;
  end if;

  insert into public.expense_participants (expense_id, unit_id, event_id, headcount_override)
  select v_id, (p ->> 'unit_id')::uuid, p_event_id, (p ->> 'headcount_override')::integer
  from jsonb_array_elements(p_participants) as p;

  return v_id;
end;
$$;

revoke all on function public.save_expense(uuid, uuid, integer, uuid, text, date, text, jsonb) from public, anon;
grant execute on function public.save_expense(uuid, uuid, integer, uuid, text, date, text, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Receipts live in "<event_id>/<file name>" (see the storage migration).
-- ---------------------------------------------------------------------------
alter table public.expenses
  add constraint expenses_receipt_path_in_event
  check (receipt_path is null or starts_with(receipt_path, event_id::text || '/'));
