-- =====================================================================
-- Pontual Agenda - Despesas e lucro
-- Rode no Supabase: SQL Editor > New query > cole tudo > Run.
-- =====================================================================

alter table public.businesses add column if not exists expenses_enabled boolean not null default true;

-- Despesas avulsas (uma vez só, numa data)
create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  description text not null check (char_length(description) between 1 and 80),
  category text not null default 'outros',
  amount_cents int not null check (amount_cents > 0),
  date date not null,
  created_at timestamptz not null default now()
);
create index if not exists expenses_business_idx on public.expenses (business_id, date);

-- Despesas fixas (todo mês, num dia do mês)
create table if not exists public.fixed_expenses (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  description text not null check (char_length(description) between 1 and 80),
  category text not null default 'outros',
  amount_cents int not null check (amount_cents > 0),
  day_of_month int not null check (day_of_month between 1 and 31),
  starts_on date not null default current_date,
  ends_on date,                                   -- preenchido quando o dono encerra
  created_at timestamptz not null default now()
);
create index if not exists fixed_expenses_business_idx on public.fixed_expenses (business_id);

alter table public.expenses enable row level security;
alter table public.fixed_expenses enable row level security;
drop policy if exists "dono gerencia despesas" on public.expenses;
create policy "dono gerencia despesas" on public.expenses for all
  using (public.is_owner(business_id)) with check (public.is_owner(business_id));
drop policy if exists "dono gerencia despesas fixas" on public.fixed_expenses;
create policy "dono gerencia despesas fixas" on public.fixed_expenses for all
  using (public.is_owner(business_id)) with check (public.is_owner(business_id));
grant select, insert, update, delete on public.expenses, public.fixed_expenses to authenticated;
