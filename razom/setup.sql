-- Запусти цей код один раз у Supabase: SQL Editor → New query → встав → Run.

create table if not exists public.marks (
  user_id uuid primary key references auth.users(id) on delete cascade default auth.uid(),
  name text not null default '',
  days text[] not null default '{}',
  updated_at timestamptz not null default now()
);

create table if not exists public.show (
  id int primary key default 1,
  title text not null default '',
  ep int not null default 1 check (ep >= 1)
);
insert into public.show (id) values (1) on conflict do nothing;

-- Нові проєкти Supabase не дають доступ до таблиць автоматично.
grant select, insert, update on public.marks to authenticated;
grant select, update on public.show to authenticated;

alter table public.marks enable row level security;
alter table public.show enable row level security;

-- Обидві бачать усі позначки, але змінювати можна лише свої.
drop policy if exists "read marks" on public.marks;
create policy "read marks" on public.marks for select to authenticated using (true);
drop policy if exists "insert own" on public.marks;
create policy "insert own" on public.marks for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "update own" on public.marks;
create policy "update own" on public.marks for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Назву серіалу й номер серії можуть міняти обидві.
drop policy if exists "read show" on public.show;
create policy "read show" on public.show for select to authenticated using (true);
drop policy if exists "update show" on public.show;
create policy "update show" on public.show for update to authenticated using (true) with check (id = 1);

-- Живе оновлення: позначки подруги зʼявляються без перезавантаження.
do $$ begin
  alter publication supabase_realtime add table public.marks;
exception when duplicate_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.show;
exception when duplicate_object then null; end $$;
