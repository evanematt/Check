-- Лови! — фото-полювання. Запусти один раз: Supabase → SQL Editor → New query → встав → Run.
-- Усі таблиці з префіксом hunt_, тож у спільному проєкті вони нічого чужого не чіпають.

create table if not exists public.hunt_rooms (
  code text primary key check (code ~ '^[0-9]{4}$'),
  host text not null,
  status text not null default 'lobby' check (status in ('lobby', 'wheel', 'round', 'results')),
  game int not null default 1,
  tasks text[] not null default '{}',
  played text[] not null default '{}',
  rounds int not null default 3 check (rounds between 1 and 10),
  duration int not null default 600 check (duration between 30 and 3600),
  round int not null default 0,
  task text,
  task_index int,
  spin_seed double precision,
  round_started_at timestamptz,
  round_ends_at timestamptz,
  created_at timestamptz not null default now()
);

-- Колір 0–3 унікальний у кімнаті, тому більше 4 гравців не влізе.
create table if not exists public.hunt_players (
  room text not null references public.hunt_rooms(code) on delete cascade,
  id text not null,
  name text not null check (char_length(name) between 1 and 20),
  color int not null check (color between 0 and 3),
  joined_at timestamptz not null default now(),
  primary key (room, id),
  unique (room, color)
);

create table if not exists public.hunt_photos (
  id bigint generated always as identity primary key,
  room text not null references public.hunt_rooms(code) on delete cascade,
  game int not null default 1,
  player_id text not null,
  round int not null,
  task text,
  path text not null,
  created_at timestamptz not null default now()
);
create index if not exists hunt_photos_room on public.hunt_photos(room);

-- Час сервера: щоб таймер на всіх 4 телефонах збігався.
create or replace function public.hunt_now() returns timestamptz language sql stable as $$ select now() $$;
grant execute on function public.hunt_now() to anon, authenticated;

-- Гра без реєстрації: доступ має кожен, хто знає код кімнати. Видаляти не можна нікому.
grant select, insert, update on public.hunt_rooms to anon, authenticated;
grant select, insert on public.hunt_players to anon, authenticated;
grant select, insert on public.hunt_photos to anon, authenticated;

alter table public.hunt_rooms enable row level security;
alter table public.hunt_players enable row level security;
alter table public.hunt_photos enable row level security;

drop policy if exists "hunt rooms read" on public.hunt_rooms;
create policy "hunt rooms read" on public.hunt_rooms for select to anon, authenticated using (true);
drop policy if exists "hunt rooms add" on public.hunt_rooms;
create policy "hunt rooms add" on public.hunt_rooms for insert to anon, authenticated with check (true);
drop policy if exists "hunt rooms edit" on public.hunt_rooms;
create policy "hunt rooms edit" on public.hunt_rooms for update to anon, authenticated using (true) with check (true);

drop policy if exists "hunt players read" on public.hunt_players;
create policy "hunt players read" on public.hunt_players for select to anon, authenticated using (true);
drop policy if exists "hunt players add" on public.hunt_players;
create policy "hunt players add" on public.hunt_players for insert to anon, authenticated with check (true);

drop policy if exists "hunt photos read" on public.hunt_photos;
create policy "hunt photos read" on public.hunt_photos for select to anon, authenticated using (true);
drop policy if exists "hunt photos add" on public.hunt_photos;
create policy "hunt photos add" on public.hunt_photos for insert to anon, authenticated with check (true);

-- Публічне сховище для фото (до 5 МБ, лише JPEG — апка сама стискає).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('hunt', 'hunt', true, 5242880, array['image/jpeg'])
on conflict (id) do nothing;

drop policy if exists "hunt upload" on storage.objects;
create policy "hunt upload" on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'hunt');

-- Живе оновлення: колесо, гравці й фото зʼявляються в усіх одразу.
do $$ begin alter publication supabase_realtime add table public.hunt_rooms; exception when duplicate_object then null; end $$;
do $$ begin alter publication supabase_realtime add table public.hunt_players; exception when duplicate_object then null; end $$;
do $$ begin alter publication supabase_realtime add table public.hunt_photos; exception when duplicate_object then null; end $$;
