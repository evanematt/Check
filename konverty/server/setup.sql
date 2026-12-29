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

-- Інші джерела: freelance.ua і публічні Telegram-канали.
-- id Freelancehunt лишається номером проєкту; решта отримує номери від 10^12, а справжній ключ лежить в ext.
create sequence if not exists public.fh_ext_id start 1000000000000;
grant usage on sequence public.fh_ext_id to service_role;
revoke all on sequence public.fh_ext_id from anon, authenticated;
alter table public.fh_jobs alter column id set default nextval('public.fh_ext_id');
alter table public.fh_jobs add column if not exists src text not null default 'fh' check (src in ('fh','fua','tg'));
alter table public.fh_jobs add column if not exists ext text unique;
alter table public.fh_state add column if not exists channels text[] not null default '{}';
alter table public.fh_state add column if not exists more_at timestamptz;
alter table public.fh_state add column if not exists more_error text;
alter table public.fh_state add column if not exists tg_count int not null default 0;

-- Відповіді замовників: чим закінчилася ставка і непрочитані листування (лише тема й від кого, без тексту).
alter table public.fh_jobs add column if not exists outcome text check (outcome in ('won','lost','back','move'));
alter table public.fh_jobs add column if not exists outcome_note text;
alter table public.fh_jobs add column if not exists outcome_at timestamptz;
alter table public.fh_state add column if not exists inbox jsonb not null default '[]';
alter table public.fh_state add column if not exists threads_at timestamptz;
alter table public.fh_state add column if not exists bids_at timestamptz;
alter table public.fh_state add column if not exists track_error text;
alter table public.fh_jobs drop constraint if exists fh_jobs_outcome_check;
alter table public.fh_jobs add constraint fh_jobs_outcome_check check (outcome in ('won','lost','back','move','miss'));

-- freelancers.in.ua (через їхній відкритий Telegram-канал)
alter table public.fh_jobs drop constraint if exists fh_jobs_src_check;
alter table public.fh_jobs add constraint fh_jobs_src_check check (src in ('fh','fua','tg','fin'));

-- Черга для ноутбука: queue чекає, busy подається зараз, stuck не вийшло (причина в note).
alter table public.fh_jobs drop constraint if exists fh_jobs_status_check;
alter table public.fh_jobs add constraint fh_jobs_status_check check (status in ('off','todo','new','skip','sent','queue','busy','stuck'));
alter table public.fh_jobs add column if not exists own boolean not null default false; -- текст написала людина, подати дослівно
alter table public.fh_jobs add column if not exists note text;
alter table public.fh_state add column if not exists desk_at timestamptz;               -- коли ноутбук востаннє дивився в чергу
