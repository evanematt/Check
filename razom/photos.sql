-- Фото в натівках. Запусти один раз: SQL Editor → New query → встав → Run.

alter table public.notes add column if not exists photo text;

-- Приватне сховище: фото бачать лише ви дві після входу.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

drop policy if exists "photos read" on storage.objects;
create policy "photos read" on storage.objects for select to authenticated
  using (bucket_id = 'photos');

-- Кожна завантажує фото лише у свою папку.
drop policy if exists "photos upload own" on storage.objects;
create policy "photos upload own" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
