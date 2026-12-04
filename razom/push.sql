-- Сповіщення. Запусти один раз: SQL Editor → New query → встав → Run.

-- Куди слати пуші (один рядок на кожен телефон чи браузер).
create table if not exists public.push_subs (
  endpoint text primary key,
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  sub jsonb not null,
  created_at timestamptz not null default now()
);

-- Історія натівок, щоб їх було видно і в самій апці.
create table if not exists public.notes (
  id bigint generated always as identity primary key,
  from_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  from_name text not null default '',
  title text not null check (char_length(title) between 1 and 80),
  body text not null default '' check (char_length(body) <= 300),
  created_at timestamptz not null default now()
);

grant select, insert, update, delete on public.push_subs to authenticated;
grant select, insert on public.notes to authenticated;
-- Серверна функція send-push читає підписки й видаляє мертві.
grant select, delete on public.push_subs to service_role;

alter table public.push_subs enable row level security;
alter table public.notes enable row level security;

drop policy if exists "own subs" on public.push_subs;
create policy "own subs" on public.push_subs for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "read notes" on public.notes;
create policy "read notes" on public.notes for select to authenticated using (true);
drop policy if exists "write own notes" on public.notes;
create policy "write own notes" on public.notes for insert to authenticated with check (from_id = auth.uid());

do $$ begin
  alter publication supabase_realtime add table public.notes;
exception when duplicate_object then null; end $$;
