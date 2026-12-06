-- The day of each expense, for grouping expenses by day in the event screen.
-- Defaults to today in Israel (the database clock runs in UTC); the app may send another day.

alter table public.expenses
  add column expense_date date not null default (now() at time zone 'Asia/Jerusalem')::date;

create index on public.expenses (event_id, expense_date);

-- The author or an organizer may change the day, under the same policy as the other fields.
grant update (expense_date) on public.expenses to authenticated;
