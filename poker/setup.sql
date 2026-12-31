-- Полупокєр: акаунти й друзі. Запусти один раз: Supabase → SQL Editor → New query → встав усе → Run.
-- Можна запускати повторно. Усе з префіксом river_, чужих таблиць не чіпає.
-- Напряму до таблиць доступу нема ні в кого: лише через функції нижче, а запис вимагає секрет власника.

create table if not exists public.river_people (
  code text primary key check (code ~ '^[A-Z0-9]{6}$'),
  secret text not null,                      -- sha256, сам секрет сервер не зберігає
  card jsonb not null,                       -- публічна візитка
  data jsonb not null,                       -- повний акаунт, видно лише власнику
  rev bigint not null default 0,
  seen timestamptz not null default now(),
  created_at timestamptz not null default now(),
  check (pg_column_size(card) < 4000 and pg_column_size(data) < 60000)
);
create table if not exists public.river_friends (
  a text not null references public.river_people(code) on delete cascade,
  b text not null references public.river_people(code) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (a, b), check (a <> b)
);
create index if not exists river_friends_b on public.river_friends(b);

alter table public.river_people enable row level security;
alter table public.river_friends enable row level security;
revoke all on public.river_people, public.river_friends from anon, authenticated;

create or replace function public.river_hash(s text) returns text language sql immutable set search_path = '' as
$$ select encode(sha256(convert_to(s, 'UTF8')), 'hex') $$;

create or replace function public.river_owner(p_code text, p_secret text) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.river_people where code = p_code and secret = public.river_hash(p_secret)) $$;

-- Зберегти акаунт. p_base: версія, яку пристрій бачив востаннє. Якщо на сервері вже інша, повертаємо її, а не затираємо.
create or replace function public.river_save(p_code text, p_secret text, p_base bigint, p_card jsonb, p_data jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r public.river_people;
begin
  if p_secret is null or length(p_secret) < 20 then return '{"error":"secret"}'; end if;
  select * into r from public.river_people where code = p_code for update;
  if not found then
    insert into public.river_people(code, secret, card, data, rev) values (p_code, public.river_hash(p_secret), p_card, p_data, 1) on conflict do nothing;
    if not found then return '{"error":"taken"}'; end if;
    return '{"rev":1}';
  end if;
  if r.secret is distinct from public.river_hash(p_secret) then return '{"error":"taken"}'; end if;
  if r.rev is distinct from p_base then return jsonb_build_object('conflict', true, 'rev', r.rev, 'data', r.data, 'card', r.card); end if;
  update public.river_people set card = p_card, data = p_data, rev = r.rev + 1, seen = now() where code = p_code;
  return jsonb_build_object('rev', r.rev + 1);
end $$;

create or replace function public.river_load(p_code text, p_secret text) returns jsonb language sql stable security definer set search_path = '' as
$$ select jsonb_build_object('rev', rev, 'data', data, 'card', card) from public.river_people where code = p_code and public.river_owner(p_code, p_secret) $$;

create or replace function public.river_find(p_code text) returns jsonb language sql stable security definer set search_path = '' as
$$ select card || jsonb_build_object('code', code) from public.river_people where code = p_code $$;

-- Додати або прибрати друга. Прибирання знімає звʼязок з обох боків.
create or replace function public.river_friend(p_code text, p_secret text, p_other text, p_on boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not public.river_owner(p_code, p_secret) then return '{"error":"secret"}'; end if;
  if p_on then
    if (select count(*) from public.river_friends where a = p_code) >= 200 then return '{"error":"many"}'; end if;
    if not exists (select 1 from public.river_people where code = p_other) or p_other = p_code then return '{"error":"none"}'; end if;
    insert into public.river_friends(a, b) values (p_code, p_other) on conflict do nothing;
  else
    delete from public.river_friends where (a = p_code and b = p_other) or (a = p_other and b = p_code);
  end if;
  return '{"ok":true}';
end $$;

-- Мої друзі й ті, хто просить додати. Заодно позначає, що я зараз у грі.
create or replace function public.river_friends_of(p_code text, p_secret text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not public.river_owner(p_code, p_secret) then return '{"error":"secret"}'; end if;
  update public.river_people set seen = now() where code = p_code;
  return coalesce((
    select jsonb_agg(jsonb_build_object('card', p.card || jsonb_build_object('code', p.code), 'seen', extract(epoch from now() - p.seen)::int, 'mine', x.mine, 'theirs', x.theirs))
    from (select who, bool_or(mine) mine, bool_or(not mine) theirs from (
        select b who, true mine from public.river_friends where a = p_code union all select a, false from public.river_friends where b = p_code) u group by who limit 300) x
    join public.river_people p on p.code = x.who), '[]');
end $$;

revoke all on function public.river_owner(text, text), public.river_hash(text) from public, anon, authenticated;
grant execute on function public.river_save(text, text, bigint, jsonb, jsonb), public.river_load(text, text), public.river_find(text),
  public.river_friend(text, text, text, boolean), public.river_friends_of(text, text) to anon, authenticated;
