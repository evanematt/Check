-- Пошук задач на Freelancehunt для апки «Конверти». Можна запускати повторно.
-- До таблиць ходить тільки функція robota (service_role), ззовні вони закриті.

create table if not exists public.fh_jobs (
  id bigint primary key,                    -- номер проєкту на Freelancehunt
  status text not null default 'off' check (status in ('off','todo','new','skip','sent')),
  kind text,                                -- art | film | web
  name text, url text, descr text, skills text,
  budget numeric, currency text, bids int,
  published_at timestamptz,
  why text, price numeric, days int, bid text, ai boolean not null default false,
  tries int not null default 0, claimed_at timestamptz,
  seen_at timestamptz not null default now(), acted_at timestamptz
);
create index if not exists fh_jobs_status on public.fh_jobs (status, published_at desc);

create table if not exists public.fh_state (
  id int primary key default 1 check (id = 1),
  about text not null default '',           -- що ШІ може сказати про виконавця
  min_uah int not null default 3000,
  last_run timestamptz, last_error text,
  ai_day date, ai_count int not null default 0
);
insert into public.fh_state (id) values (1) on conflict do nothing;

create table if not exists public.fh_subs (
  endpoint text primary key, sub jsonb not null, created_at timestamptz not null default now()
);

alter table public.fh_jobs enable row level security;
alter table public.fh_state enable row level security;
alter table public.fh_subs enable row level security;
revoke all on public.fh_jobs, public.fh_state, public.fh_subs from anon, authenticated;
grant select, insert, update, delete on public.fh_jobs, public.fh_state, public.fh_subs to service_role;
