-- PHOTAY: лобі з назвою й паролем + посилання-запрошення. Запускати після security.sql.
-- Пароль зберігається лише як bcrypt-хеш, у окремій закритій таблиці.
-- Зайти можна: назва + пароль, або посилання з секретним ключем. Голий 4-значний код більше не пускає.

alter table public.hunt_rooms add column if not exists title text;
do $$ begin
  alter table public.hunt_rooms add constraint hunt_rooms_title_len check (title is null or char_length(title) between 2 and 24);
exception when duplicate_object then null; end $$;
create index if not exists hunt_rooms_title on public.hunt_rooms (lower(title), created_at desc);

create table if not exists public.hunt_room_keys (
  room text primary key references public.hunt_rooms(code) on delete cascade,
  pass_hash text,
  invite text not null unique default encode(extensions.gen_random_bytes(12), 'hex')
);
alter table public.hunt_room_keys enable row level security;
revoke all on public.hunt_room_keys from public, anon, authenticated;

-- Спроби входу за паролем (захист від підбору)
create table if not exists public.hunt_join_tries (
  user_id uuid not null,
  at timestamptz not null default now()
);
create index if not exists hunt_join_tries_user on public.hunt_join_tries (user_id, at);
alter table public.hunt_join_tries enable row level security;
revoke all on public.hunt_join_tries from public, anon, authenticated;

-- Посадити поточного користувача в кімнату (внутрішня). Повертає id гравця або 'full'.
create or replace function public.hunt_seat(c text, nm text) returns text
language plpgsql volatile security definer set search_path = '' as $$
declare me text; mine text; col int;
begin
  select player_id into me from public.hunt_ids where user_id = auth.uid() order by created_at limit 1;
  if me is null then raise exception 'not signed in'; end if;
  perform 1 from public.hunt_rooms where code = c for update;
  select id into mine from public.hunt_players
   where room = c and id in (select player_id from public.hunt_ids where user_id = auth.uid()) limit 1;
  if mine is not null then return mine; end if;
  select g into col from generate_series(0, 3) g
   where g not in (select color from public.hunt_players where room = c) order by g limit 1;
  if col is null then return 'full'; end if;
  insert into public.hunt_players(room, id, name, color) values (c, me, left(btrim(coalesce(nm, '')), 16), col);
  return me;
end $$;

-- Створити лобі. Повертає {code} або {error:'taken'|'title'|'pass'}.
create or replace function public.hunt_create(t text, pw text, nm text, tasks text[]) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me text; c text; i int := 0;
begin
  select player_id into me from public.hunt_ids where user_id = auth.uid() order by created_at limit 1;
  if me is null then raise exception 'not signed in'; end if;
  t := btrim(coalesce(t, ''));
  if char_length(t) not between 2 and 24 then return jsonb_build_object('error', 'title'); end if;
  if char_length(coalesce(pw, '')) not between 4 and 32 then return jsonb_build_object('error', 'pass'); end if;
  if char_length(btrim(coalesce(nm, ''))) = 0 then raise exception 'no name'; end if;
  if exists (select 1 from public.hunt_rooms where lower(title) = lower(t) and created_at > now() - interval '7 days') then
    return jsonb_build_object('error', 'taken');
  end if;
  loop
    c := (1000 + floor(random() * 9000))::int::text;
    exit when not exists (select 1 from public.hunt_rooms where code = c);
    i := i + 1; if i > 50 then raise exception 'no free code'; end if;
  end loop;
  insert into public.hunt_rooms(code, host, tasks, title) values (c, me, coalesce(tasks, '{}'), t);
  insert into public.hunt_room_keys(room, pass_hash) values (c, extensions.crypt(pw, extensions.gen_salt('bf', 8)));
  perform public.hunt_seat(c, nm);
  return jsonb_build_object('code', c);
end $$;

-- Зайти за назвою й паролем. Повертає {code} або {error:'none'|'bad'|'full'|'slow'}.
create or replace function public.hunt_join_pw(t text, pw text, nm text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare c text; h text; r text;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  delete from public.hunt_join_tries where at < now() - interval '1 day';
  if (select count(*) from public.hunt_join_tries where user_id = auth.uid() and at > now() - interval '10 minutes') >= 10 then
    return jsonb_build_object('error', 'slow');
  end if;
  select k.room, k.pass_hash into c, h from public.hunt_rooms rm join public.hunt_room_keys k on k.room = rm.code
   where lower(rm.title) = lower(btrim(coalesce(t, ''))) order by rm.created_at desc limit 1;
  if c is null then
    insert into public.hunt_join_tries(user_id) values (auth.uid());
    return jsonb_build_object('error', 'none');
  end if;
  if h is null or h <> extensions.crypt(coalesce(pw, ''), h) then
    insert into public.hunt_join_tries(user_id) values (auth.uid());
    return jsonb_build_object('error', 'bad');
  end if;
  r := public.hunt_seat(c, nm);
  if r = 'full' then return jsonb_build_object('error', 'full'); end if;
  return jsonb_build_object('code', c);
end $$;

-- Зайти за посиланням-запрошенням.
create or replace function public.hunt_join_invite(inv text, nm text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare c text; r text;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select room into c from public.hunt_room_keys where invite = inv;
  if c is null then return jsonb_build_object('error', 'none'); end if;
  r := public.hunt_seat(c, nm);
  if r = 'full' then return jsonb_build_object('error', 'full'); end if;
  return jsonb_build_object('code', c);
end $$;

-- Ключ запрошення — лише учасникам кімнати (для старих кімнат створюється на льоту).
create or replace function public.hunt_invite(c text) returns text
language plpgsql volatile security definer set search_path = '' as $$
declare inv text;
begin
  if not public.hunt_is_member(c) then return null; end if;
  insert into public.hunt_room_keys(room) values (c) on conflict (room) do nothing;
  select invite into inv from public.hunt_room_keys where room = c;
  return inv;
end $$;

revoke execute on function public.hunt_seat(text, text) from public, anon, authenticated;
revoke execute on function public.hunt_create(text, text, text, text[]), public.hunt_join_pw(text, text, text),
  public.hunt_join_invite(text, text), public.hunt_invite(text) from public, anon;
grant execute on function public.hunt_create(text, text, text, text[]), public.hunt_join_pw(text, text, text),
  public.hunt_join_invite(text, text), public.hunt_invite(text) to authenticated;

-- Старий вхід за голим кодом закрито; кімнати бачать і створюють лише через функції вище
revoke execute on function public.hunt_join(text, text) from public, anon, authenticated;
revoke insert on public.hunt_rooms from authenticated;
drop policy if exists "hunt rooms read" on public.hunt_rooms;
create policy "hunt rooms read" on public.hunt_rooms for select to authenticated using (public.hunt_is_member(code));

-- Короткий ключ запрошення: 8 символів без схожих (0/o, 1/l/i)
create or replace function public.hunt_short_key() returns text
language sql volatile set search_path = '' as $$
  select string_agg(substr('abcdefghjkmnpqrstuvwxyz23456789', 1 + get_byte(b, i) % 31, 1), '')
  from (select extensions.gen_random_bytes(8) b) x, generate_series(0, 7) i
$$;
revoke execute on function public.hunt_short_key() from public, anon, authenticated;
alter table public.hunt_room_keys alter column invite set default public.hunt_short_key();

-- Вхід за посиланням теж з обмеженням спроб
create or replace function public.hunt_join_invite(inv text, nm text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare c text; r text;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if (select count(*) from public.hunt_join_tries where user_id = auth.uid() and at > now() - interval '10 minutes') >= 10 then
    return jsonb_build_object('error', 'slow');
  end if;
  select room into c from public.hunt_room_keys where invite = lower(btrim(coalesce(inv, '')));
  if c is null then
    insert into public.hunt_join_tries(user_id) values (auth.uid());
    return jsonb_build_object('error', 'none');
  end if;
  r := public.hunt_seat(c, nm);
  if r = 'full' then return jsonb_build_object('error', 'full'); end if;
  return jsonb_build_object('code', c);
end $$;
