-- Стікер-паки. Запусти один раз: SQL Editor → New query → встав → Run.

create table if not exists public.sticker_packs (
  id bigint generated always as identity primary key,
  name text not null check (char_length(name) between 1 and 40),
  owner uuid not null references auth.users(id) on delete cascade default auth.uid(),
  created_at timestamptz not null default now()
);

create table if not exists public.stickers (
  id bigint generated always as identity primary key,
  pack_id bigint not null references public.sticker_packs(id) on delete cascade,
  path text not null,
  owner uuid not null references auth.users(id) on delete cascade default auth.uid(),
  created_at timestamptz not null default now()
);

alter table public.notes add column if not exists sticker text;

grant select, insert, update, delete on public.sticker_packs to authenticated;
grant select, insert, delete on public.stickers to authenticated;

alter table public.sticker_packs enable row level security;
alter table public.stickers enable row level security;

-- Паки й стікери бачать обидві; створює кожна свої; видаляє лише авторка.
drop policy if exists "packs read" on public.sticker_packs;
create policy "packs read" on public.sticker_packs for select to authenticated using (true);
drop policy if exists "packs insert" on public.sticker_packs;
create policy "packs insert" on public.sticker_packs for insert to authenticated with check (owner = auth.uid());
drop policy if exists "packs update" on public.sticker_packs;
create policy "packs update" on public.sticker_packs for update to authenticated using (owner = auth.uid()) with check (owner = auth.uid());
drop policy if exists "packs delete" on public.sticker_packs;
create policy "packs delete" on public.sticker_packs for delete to authenticated using (owner = auth.uid());

drop policy if exists "stickers read" on public.stickers;
create policy "stickers read" on public.stickers for select to authenticated using (true);
-- Додавати стікери можна в будь-який пак (паки спільні).
drop policy if exists "stickers insert" on public.stickers;
create policy "stickers insert" on public.stickers for insert to authenticated with check (owner = auth.uid());
drop policy if exists "stickers delete" on public.stickers;
create policy "stickers delete" on public.stickers for delete to authenticated using (owner = auth.uid());

-- Сховище: ще й GIF, і можна видаляти свої файли.
update storage.buckets
set allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'audio/wav']
where id = 'photos';
drop policy if exists "photos delete own" on storage.objects;
create policy "photos delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
