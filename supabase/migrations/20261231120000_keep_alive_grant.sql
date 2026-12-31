-- The keep-alive task (app/api/cron/keep-alive) reads events with the secret key, as the
-- service_role role. This project gives tables to the API roles only through explicit
-- grants, and the earlier migrations granted nothing to service_role, so the read failed
-- with "permission denied for table events".
-- Only the id column: all the task needs.
grant select (id) on public.events to service_role;
