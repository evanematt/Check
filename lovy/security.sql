-- PHOTAY: закриті правила бази. Запускати після setup.sql.
-- Доступ мають лише ті, хто увійшов поштою. Фото й гравців бачать тільки учасники тієї ж гри.

-- Які ігрові id належать акаунту (з кожного телефона, де ти входила, — свій id; так старі фото не губляться)
create table if not exists public.hunt_ids (
  player_id text primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists hunt_ids_user on public.hunt_ids(user_id);
alter table public.hunt_ids enable row level security;
revoke all on public.hunt_ids from anon, authenticated;
grant select on public.hunt_ids to authenticated;
drop policy if exists "hunt ids own" on public.hunt_ids;
create policy "hunt ids own" on public.hunt_ids for select to authenticated using (user_id = auth.uid());

create or replace function public.hunt_my_ids() returns setof text
language sql stable security definer set search_path = '' as $$
  select player_id from public.hunt_ids where user_id = auth.uid() order by created_at
$$;

create or replace function public.hunt_is_member(r text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.hunt_players p
                 where p.room = r and p.id in (select player_id from public.hunt_ids where user_id = auth.uid()))
$$;

-- Привʼязати id цього телефона до акаунта (якщо його ще ніхто не забрав). Повертає всі id акаунта, перший — основний.
create or replace function public.hunt_claim(pid text) returns text[]
language plpgsql volatile security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if pid ~ '^[0-9a-f-]{36}$' then
    insert into public.hunt_ids(player_id, user_id) values (pid, auth.uid()) on conflict (player_id) do nothing;
  end if;
  if not exists (select 1 from public.hunt_ids where user_id = auth.uid()) then
    insert into public.hunt_ids(player_id, user_id) values (gen_random_uuid()::text, auth.uid());
  end if;
  return array(select player_id from public.hunt_ids where user_id = auth.uid() order by created_at);
end $$;

-- Зайти в кімнату: сервер сам вибирає вільний колір. Повертає id гравця, 'full' або 'none'.
create or replace function public.hunt_join(c text, nm text) returns text
language plpgsql volatile security definer set search_path = '' as $$
declare me text; mine text; col int;
begin
  select player_id into me from public.hunt_ids where user_id = auth.uid() order by created_at limit 1;
  if me is null then raise exception 'not signed in'; end if;
  perform 1 from public.hunt_rooms where code = c for update;
  if not found then return 'none'; end if;
  select id into mine from public.hunt_players
   where room = c and id in (select player_id from public.hunt_ids where user_id = auth.uid()) limit 1;
  if mine is not null then return mine; end if;
  select g into col from generate_series(0, 3) g
   where g not in (select color from public.hunt_players where room = c) order by g limit 1;
  if col is null then return 'full'; end if;
  insert into public.hunt_players(room, id, name, color) values (c, me, left(btrim(nm), 16), col);
  return me;
end $$;

create or replace function public.hunt_now() returns timestamptz language sql stable set search_path = '' as $$ select now() $$;

revoke execute on function public.hunt_my_ids(), public.hunt_is_member(text), public.hunt_claim(text), public.hunt_join(text, text), public.hunt_now() from public, anon;
grant execute on function public.hunt_my_ids(), public.hunt_is_member(text), public.hunt_claim(text), public.hunt_join(text, text), public.hunt_now() to authenticated;

-- Без входу — нічого
revoke all on public.hunt_rooms, public.hunt_players, public.hunt_photos from anon;
revoke all on public.hunt_rooms, public.hunt_players, public.hunt_photos from authenticated;
grant select, insert, update on public.hunt_rooms to authenticated;
grant select on public.hunt_players to authenticated;
grant select, insert on public.hunt_photos to authenticated;

drop policy if exists "hunt rooms read" on public.hunt_rooms;
drop policy if exists "hunt rooms add" on public.hunt_rooms;
drop policy if exists "hunt rooms edit" on public.hunt_rooms;
drop policy if exists "hunt players read" on public.hunt_players;
drop policy if exists "hunt players add" on public.hunt_players;
drop policy if exists "hunt photos read" on public.hunt_photos;
drop policy if exists "hunt photos add" on public.hunt_photos;

-- Кімнату можна знайти за кодом (щоб зайти), але змінювати — лише її гравцям
create policy "hunt rooms read" on public.hunt_rooms for select to authenticated using (true);
create policy "hunt rooms add" on public.hunt_rooms for insert to authenticated
  with check (host in (select public.hunt_my_ids()));
create policy "hunt rooms edit" on public.hunt_rooms for update to authenticated
  using (public.hunt_is_member(code)) with check (public.hunt_is_member(code));

-- Гравців і фото бачать тільки учасники гри; фото — лише від свого імені
create policy "hunt players read" on public.hunt_players for select to authenticated using (public.hunt_is_member(room));
create policy "hunt photos read" on public.hunt_photos for select to authenticated using (public.hunt_is_member(room));
create policy "hunt photos add" on public.hunt_photos for insert to authenticated
  with check (player_id in (select public.hunt_my_ids()) and public.hunt_is_member(room));

-- Завантаження фото: лише гравцям кімнати, у папку цієї кімнати
drop policy if exists "hunt upload" on storage.objects;
create policy "hunt upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'hunt' and public.hunt_is_member((storage.foldername(name))[1]));
