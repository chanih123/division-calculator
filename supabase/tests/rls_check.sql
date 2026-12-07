-- Permission check on the real Supabase project.
-- How to run: Supabase dashboard -> SQL Editor -> paste this whole file -> Run.
-- Every row in the result should say "עבר".
--
-- The script creates 4 test users (phones 0000000001-0000000004) and one test event,
-- runs every check as those users (through Row Level Security), and deletes all
-- the test data at the end. Running it again is safe.
-- Receipt photos are not checked here (Supabase blocks writing directly to
-- storage tables); they are covered by the automatic tests (npm test).

reset role;
select set_config('request.jwt.claims', '', false);

-- Leftovers from a previous run that stopped in the middle.
delete from public.events where id = 'e0000000-0000-4000-8000-000000000001';
delete from auth.users where id in (
  'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000002',
  'a0000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000004'
);

drop table if exists rls_results;
create temp table rls_results (
  at timestamptz not null default clock_timestamp(),
  test text not null,
  passed boolean not null
);
grant select, insert on rls_results to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Test data (as the database owner). a...01 organizer, 02 Alice, 03 Bob, 04 outsider.
-- ---------------------------------------------------------------------------

insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-4000-8000-000000000001', 'rls-test-1@example.invalid', '{"display_name":"בדיקה מארגנת","phone":"0000000001"}'),
  ('a0000000-0000-4000-8000-000000000002', 'rls-test-2@example.invalid', '{"display_name":"בדיקה אליס","phone":"0000000002"}'),
  ('a0000000-0000-4000-8000-000000000003', 'rls-test-3@example.invalid', '{"display_name":"בדיקה בוב","phone":"0000000003"}'),
  ('a0000000-0000-4000-8000-000000000004', 'rls-test-4@example.invalid', '{"display_name":"בדיקה זר","phone":"0000000004"}');

insert into public.events (id, name, invite_token, created_by) values
  ('e0000000-0000-4000-8000-000000000001', 'אירוע בדיקה', 'f0000000-0000-4000-8000-000000000001',
   'a0000000-0000-4000-8000-000000000001');
insert into public.event_organizers (event_id, user_id) values
  ('e0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001');
insert into public.units (id, event_id, name, headcount) values
  ('b0000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000001', 'יחידת מארגנת', 4),
  ('b0000000-0000-4000-8000-000000000002', 'e0000000-0000-4000-8000-000000000001', 'יחידת אליס', 3),
  ('b0000000-0000-4000-8000-000000000003', 'e0000000-0000-4000-8000-000000000001', 'יחידת בוב', 1);
insert into public.unit_members (unit_id, event_id, user_id) values
  ('b0000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001'),
  ('b0000000-0000-4000-8000-000000000002', 'e0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000002'),
  ('b0000000-0000-4000-8000-000000000003', 'e0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000003');
insert into public.expenses (id, event_id, amount, paid_by_unit_id, description, created_by) values
  ('c0000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000001', 10000,
   'b0000000-0000-4000-8000-000000000002', 'הוצאה של אליס', 'a0000000-0000-4000-8000-000000000002');
insert into public.expense_participants (expense_id, unit_id, event_id) values
  ('c0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000002', 'e0000000-0000-4000-8000-000000000001'),
  ('c0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000003', 'e0000000-0000-4000-8000-000000000001');

-- ---------------------------------------------------------------------------
-- As the outsider
-- ---------------------------------------------------------------------------
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-4000-8000-000000000004","role":"authenticated"}', false);

insert into rls_results (test, passed)
select 'מי שלא משתתף לא רואה את האירוע',
  not exists (select 1 from public.events where id = 'e0000000-0000-4000-8000-000000000001');
insert into rls_results (test, passed)
select 'מי שלא משתתף לא רואה הוצאות ויחידות',
  not exists (select 1 from public.expenses where event_id = 'e0000000-0000-4000-8000-000000000001')
  and not exists (select 1 from public.units where event_id = 'e0000000-0000-4000-8000-000000000001');
insert into rls_results (test, passed)
select 'מי שלא משתתף לא רואה פרופילים של המשתתפים',
  not exists (select 1 from public.profiles where id = 'a0000000-0000-4000-8000-000000000002');
insert into rls_results (test, passed)
select 'קישור הזמנה נכון מציג רק שם ויחידות',
  (public.get_invite('f0000000-0000-4000-8000-000000000001') ->> 'name') = 'אירוע בדיקה'
  and jsonb_array_length(public.get_invite('f0000000-0000-4000-8000-000000000001') -> 'units') = 3;
insert into rls_results (test, passed)
select 'קישור הזמנה שגוי לא מציג כלום',
  public.get_invite('f0000000-0000-4000-8000-000000000999') is null;

do $$ begin
  begin
    perform public.join_unit('f0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000003');
    insert into rls_results (test, passed) values ('אי אפשר להצטרף למשתמש שכל הנפשות שלו מחוברות', false);
  exception when check_violation then
    insert into rls_results (test, passed) values ('אי אפשר להצטרף למשתמש שכל הנפשות שלו מחוברות', true);
  end;
end $$;

insert into rls_results (test, passed)
select 'דף ההזמנה מציג כמה אנשים מחוברים בכל משתמש',
  (public.get_invite('f0000000-0000-4000-8000-000000000001') -> 'units' -> 0 ->> 'member_count') = '1';

do $$ begin
  begin
    perform public.get_invite_token('e0000000-0000-4000-8000-000000000001');
    insert into rls_results (test, passed) values ('מי שלא משתתף לא מקבל את קישור ההזמנה', false);
  exception when insufficient_privilege then
    insert into rls_results (test, passed) values ('מי שלא משתתף לא מקבל את קישור ההזמנה', true);
  end;
end $$;

do $$ begin
  begin
    insert into public.expenses (event_id, amount, paid_by_unit_id)
    values ('e0000000-0000-4000-8000-000000000001', 100, 'b0000000-0000-4000-8000-000000000002');
    insert into rls_results (test, passed) values ('מי שלא משתתף לא מוסיף הוצאה', false);
  exception when insufficient_privilege then
    insert into rls_results (test, passed) values ('מי שלא משתתף לא מוסיף הוצאה', true);
  end;
end $$;

-- Stage 6: expenses are saved through save_expense() (expense + participants together).
do $$ begin
  begin
    perform public.save_expense(null, 'e0000000-0000-4000-8000-000000000001', 5000, 'b0000000-0000-4000-8000-000000000002', 'בדיקה', current_date, null,
      '[{"unit_id":"b0000000-0000-4000-8000-000000000002"}]'::jsonb);
    insert into rls_results (test, passed) values ('מי שלא משתתף לא מוסיף הוצאה דרך save_expense', false);
  exception when insufficient_privilege then
    insert into rls_results (test, passed) values ('מי שלא משתתף לא מוסיף הוצאה דרך save_expense', true);
  end;
end $$;

-- ---------------------------------------------------------------------------
-- As Bob (regular participant)
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-4000-8000-000000000003","role":"authenticated"}', false);

insert into rls_results (test, passed)
select 'משתתף רואה את האירוע ואת ההוצאות',
  exists (select 1 from public.events where id = 'e0000000-0000-4000-8000-000000000001')
  and exists (select 1 from public.expenses where id = 'c0000000-0000-4000-8000-000000000001');

with changed as (
  update public.expenses set amount = 1
  where id = 'c0000000-0000-4000-8000-000000000001' returning 1
)
insert into rls_results (test, passed)
select 'משתמש לא עורך הוצאה של מישהו אחר', (select count(*) from changed) = 0;

with removed as (
  delete from public.expenses where id = 'c0000000-0000-4000-8000-000000000001' returning 1
)
insert into rls_results (test, passed)
select 'משתמש לא מוחק הוצאה של מישהו אחר', (select count(*) from removed) = 0;

do $$
declare v_id uuid;
begin
  v_id := public.save_expense(null, 'e0000000-0000-4000-8000-000000000001', 16000, 'b0000000-0000-4000-8000-000000000003', 'יין', current_date, null,
    '[{"unit_id":"b0000000-0000-4000-8000-000000000002","headcount_override":1},{"unit_id":"b0000000-0000-4000-8000-000000000003"}]'::jsonb);
  insert into rls_results (test, passed)
  select 'משתתף מוסיף הוצאה עם משתתפים דרך save_expense',
    (select count(*) from public.expense_participants where expense_id = v_id) = 2;
end $$;

do $$ begin
  begin
    perform public.save_expense('c0000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000001', 5000, 'b0000000-0000-4000-8000-000000000003', 'בדיקה', current_date, null,
      '[{"unit_id":"b0000000-0000-4000-8000-000000000002"}]'::jsonb);
    insert into rls_results (test, passed) values ('משתמש לא עורך דרך save_expense הוצאה של מישהו אחר', false);
  exception when insufficient_privilege then
    insert into rls_results (test, passed) values ('משתמש לא עורך דרך save_expense הוצאה של מישהו אחר', true);
  end;
end $$;

with changed as (
  update public.events set split_method = 'equalPerUnit'
  where id = 'e0000000-0000-4000-8000-000000000001' returning 1
)
insert into rls_results (test, passed)
select 'משתמש רגיל לא משנה שיטת חלוקה', (select count(*) from changed) = 0;

with changed as (
  update public.events set status = 'closed'
  where id = 'e0000000-0000-4000-8000-000000000001' returning 1
)
insert into rls_results (test, passed)
select 'משתמש רגיל לא סוגר אירוע', (select count(*) from changed) = 0;

with removed as (
  delete from public.unit_members where user_id = 'a0000000-0000-4000-8000-000000000002' returning 1
)
insert into rls_results (test, passed)
select 'משתמש לא מסיר משתמש אחר מהאירוע', (select count(*) from removed) = 0;

with changed as (
  update public.units set headcount = 2
  where id = 'b0000000-0000-4000-8000-000000000003' returning 1
)
insert into rls_results (test, passed)
select 'משתמש משנה נפשות ביחידה שלו', (select count(*) from changed) = 1;

with changed as (
  update public.units set headcount = 1
  where id = 'b0000000-0000-4000-8000-000000000002' returning 1
)
insert into rls_results (test, passed)
select 'משתמש לא משנה נפשות ביחידה של אחר', (select count(*) from changed) = 0;

do $$ begin
  begin
    insert into public.event_organizers (event_id, user_id)
    values ('e0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000003');
    insert into rls_results (test, passed) values ('משתמש רגיל לא ממנה מארגן', false);
  exception when insufficient_privilege then
    insert into rls_results (test, passed) values ('משתמש רגיל לא ממנה מארגן', true);
  end;
end $$;

do $$ begin
  begin
    perform invite_token from public.events;
    insert into rls_results (test, passed) values ('משתמש רגיל לא קורא את קישור ההזמנה', false);
  exception when insufficient_privilege then
    insert into rls_results (test, passed) values ('משתמש רגיל לא קורא את קישור ההזמנה', true);
  end;
end $$;

do $$ begin
  begin
    perform public.get_invite_token('e0000000-0000-4000-8000-000000000001');
    insert into rls_results (test, passed) values ('משתתף מקבל את קישור ההזמנה', true);
  exception when insufficient_privilege then
    insert into rls_results (test, passed) values ('משתתף מקבל את קישור ההזמנה', false);
  end;
end $$;

with removed as (
  delete from public.units where id = 'b0000000-0000-4000-8000-000000000003' returning 1
)
insert into rls_results (test, passed)
select 'משתמש רגיל לא מוחק יחידה', (select count(*) from removed) = 0;

-- ---------------------------------------------------------------------------
-- As Alice (entered the expense)
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-4000-8000-000000000002","role":"authenticated"}', false);

with changed as (
  update public.expenses set amount = 12000
  where id = 'c0000000-0000-4000-8000-000000000001' returning 1
)
insert into rls_results (test, passed)
select 'מי שהזין הוצאה עורך אותה', (select count(*) from changed) = 1;

do $$ begin
  begin
    perform public.save_expense('c0000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000001', 5000, 'b0000000-0000-4000-8000-000000000002', 'בדיקה', current_date, null,
      '[{"unit_id":"b0000000-0000-4000-8000-000000000002","headcount_override":1},{"unit_id":"b0000000-0000-4000-8000-000000000003"}]'::jsonb);
    insert into rls_results (test, passed) values ('מי שהזין הוצאה עורך אותה דרך save_expense', true);
  exception when insufficient_privilege then
    insert into rls_results (test, passed) values ('מי שהזין הוצאה עורך אותה דרך save_expense', false);
  end;
end $$;

-- ---------------------------------------------------------------------------
-- As the organizer
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-4000-8000-000000000001","role":"authenticated"}', false);

with changed as (
  update public.expenses set description = 'תוקן ע"י מארגנת'
  where id = 'c0000000-0000-4000-8000-000000000001' returning 1
)
insert into rls_results (test, passed)
select 'מארגן עורך כל הוצאה', (select count(*) from changed) = 1;

do $$ begin
  begin
    perform public.save_expense('c0000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000001', 5000, 'b0000000-0000-4000-8000-000000000002', 'בדיקה', current_date, null,
      '[{"unit_id":"b0000000-0000-4000-8000-000000000002"}]'::jsonb);
    insert into rls_results (test, passed) values ('מארגן עורך דרך save_expense הוצאה של מישהו אחר', true);
  exception when insufficient_privilege then
    insert into rls_results (test, passed) values ('מארגן עורך דרך save_expense הוצאה של מישהו אחר', false);
  end;
end $$;

with changed as (
  update public.units set headcount = 3
  where id = 'b0000000-0000-4000-8000-000000000002' returning 1
)
insert into rls_results (test, passed)
select 'מארגן משנה נפשות בכל יחידה', (select count(*) from changed) = 1;

insert into rls_results (test, passed)
select 'מארגן מקבל את קישור ההזמנה',
  public.get_invite_token('e0000000-0000-4000-8000-000000000001') = 'f0000000-0000-4000-8000-000000000001';

do $$ begin
  begin
    perform public.rotate_invite_token('e0000000-0000-4000-8000-000000000001');
    insert into rls_results (test, passed) values ('מארגן מחדש את קישור ההזמנה', true);
  exception when insufficient_privilege then
    insert into rls_results (test, passed) values ('מארגן מחדש את קישור ההזמנה', false);
  end;
end $$;

do $$ begin
  begin
    delete from public.units where id = 'b0000000-0000-4000-8000-000000000003';
    insert into rls_results (test, passed) values ('מארגן לא מוחק יחידה שיש בה משתמשים', false);
  exception when check_violation then
    insert into rls_results (test, passed) values ('מארגן לא מוחק יחידה שיש בה משתמשים', true);
  end;
end $$;

with removed as (
  delete from public.unit_members where user_id = 'a0000000-0000-4000-8000-000000000003' returning 1
)
insert into rls_results (test, passed)
select 'מארגן מסיר משתמש מיחידה', (select count(*) from removed) = 1;

insert into public.units (id, event_id, name, headcount) values
  ('b0000000-0000-4000-8000-000000000009', 'e0000000-0000-4000-8000-000000000001', 'יחידה ריקה', 2);

with changed as (
  update public.units set payment_phone = '0501234567'
  where id = 'b0000000-0000-4000-8000-000000000009' returning 1
)
insert into rls_results (test, passed)
select 'מארגן מזין טלפון ליחידה בלי משתמשים', (select count(*) from changed) = 1;

with removed as (
  delete from public.units where id = 'b0000000-0000-4000-8000-000000000009' returning 1
)
insert into rls_results (test, passed)
select 'מארגן מוחק יחידה בלי משתמשים ובלי הוצאות', (select count(*) from removed) = 1;

with changed as (
  update public.events set status = 'closed'
  where id = 'e0000000-0000-4000-8000-000000000001' returning 1
)
insert into rls_results (test, passed)
select 'מארגן סוגר אירוע', (select count(*) from changed) = 1;

with changed as (
  update public.expenses set amount = 1
  where id = 'c0000000-0000-4000-8000-000000000001' returning 1
)
insert into rls_results (test, passed)
select 'באירוע סגור גם מארגן לא עורך הוצאה', (select count(*) from changed) = 0;

do $$ begin
  begin
    perform public.save_expense('c0000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000001', 5000, 'b0000000-0000-4000-8000-000000000002', 'בדיקה', current_date, null,
      '[{"unit_id":"b0000000-0000-4000-8000-000000000002"}]'::jsonb);
    insert into rls_results (test, passed) values ('באירוע סגור גם מארגן לא עורך דרך save_expense', false);
  exception when insufficient_privilege then
    insert into rls_results (test, passed) values ('באירוע סגור גם מארגן לא עורך דרך save_expense', true);
  end;
end $$;

-- ---------------------------------------------------------------------------
-- As Alice again, after closing
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-4000-8000-000000000002","role":"authenticated"}', false);

do $$ begin
  begin
    insert into public.expenses (event_id, amount, paid_by_unit_id)
    values ('e0000000-0000-4000-8000-000000000001', 100, 'b0000000-0000-4000-8000-000000000002');
    insert into rls_results (test, passed) values ('באירוע סגור אי אפשר להוסיף הוצאה', false);
  exception when insufficient_privilege then
    insert into rls_results (test, passed) values ('באירוע סגור אי אפשר להוסיף הוצאה', true);
  end;
end $$;

with changed as (
  update public.units set payment_phone = '0521111111'
  where id = 'b0000000-0000-4000-8000-000000000002' returning 1
)
insert into rls_results (test, passed)
select 'באירוע סגור משתמש עדיין משנה טלפון לתשלום ביחידה שלו', (select count(*) from changed) = 1;

with removed as (
  delete from public.expenses where id = 'c0000000-0000-4000-8000-000000000001' returning 1
)
insert into rls_results (test, passed)
select 'באירוע סגור אי אפשר למחוק הוצאה', (select count(*) from removed) = 0;

do $$ begin
  begin
    perform public.save_expense(null, 'e0000000-0000-4000-8000-000000000001', 5000, 'b0000000-0000-4000-8000-000000000002', 'בדיקה', current_date, null,
      '[{"unit_id":"b0000000-0000-4000-8000-000000000002"}]'::jsonb);
    insert into rls_results (test, passed) values ('באירוע סגור אי אפשר להוסיף הוצאה דרך save_expense', false);
  exception when insufficient_privilege then
    insert into rls_results (test, passed) values ('באירוע סגור אי אפשר להוסיף הוצאה דרך save_expense', true);
  end;
end $$;

do $$ begin
  begin
    perform public.save_expense('c0000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000001', 5000, 'b0000000-0000-4000-8000-000000000002', 'בדיקה', current_date, null,
      '[{"unit_id":"b0000000-0000-4000-8000-000000000002"}]'::jsonb);
    insert into rls_results (test, passed) values ('באירוע סגור אי אפשר לערוך הוצאה דרך save_expense', false);
  exception when insufficient_privilege then
    insert into rls_results (test, passed) values ('באירוע סגור אי אפשר לערוך הוצאה דרך save_expense', true);
  end;
end $$;

-- ---------------------------------------------------------------------------
-- Not signed in
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '', false);
set role anon;

do $$ begin
  begin
    perform 1 from public.events;
    insert into rls_results (test, passed) values ('מי שלא מחובר לא קורא כלום', false);
  exception when insufficient_privilege then
    insert into rls_results (test, passed) values ('מי שלא מחובר לא קורא כלום', true);
  end;
end $$;

-- ---------------------------------------------------------------------------
-- Clean up and show the results
-- ---------------------------------------------------------------------------
reset role;

delete from public.events where id = 'e0000000-0000-4000-8000-000000000001';
delete from auth.users where id in (
  'a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000002',
  'a0000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000004'
);

select test as "בדיקה", case when passed then 'עבר' else 'נכשל' end as "תוצאה"
from rls_results
order by at;
