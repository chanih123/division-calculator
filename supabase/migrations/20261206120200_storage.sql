-- Stage 3: private bucket for receipt photos.
-- Files are stored as "<event_id>/<file name>"; only the event's participants can see them.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('receipts', 'receipts', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "receipts: participants read" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'receipts'
    and private.is_event_participant(private.event_id_from_path(name))
  );

create policy "receipts: participants upload while open" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'receipts'
    and private.is_event_participant(private.event_id_from_path(name))
    and private.event_status(private.event_id_from_path(name)) = 'open'
  );

create policy "receipts: uploader or organizer delete" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'receipts'
    and (
      owner_id = (select auth.uid())::text
      or private.is_event_organizer(private.event_id_from_path(name))
    )
  );
