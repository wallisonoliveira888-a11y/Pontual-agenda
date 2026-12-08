-- =====================================================================
-- Pontual Agenda - Finalizar o dia e fechamento de caixa
-- Rode no Supabase: SQL Editor > New query > cole tudo > Run.
-- Pode rodar de novo sem problema.
-- =====================================================================

-- Forma de pagamento e valor cobrado em cada atendimento concluído
alter table public.appointments add column if not exists payment_method text
  check (payment_method in ('dinheiro', 'pix', 'cartao', 'outro'));
alter table public.appointments add column if not exists paid_cents int check (paid_cents >= 0);

-- Opções do dono (Ajustes)
alter table public.businesses add column if not exists ask_payment boolean not null default true;
alter table public.businesses add column if not exists pending_days_mode text not null default 'warn'
  check (pending_days_mode in ('off', 'warn', 'lock'));
alter table public.businesses add column if not exists cash_closing_enabled boolean not null default true;

-- Fechamento de caixa por dia
create table if not exists public.cash_closings (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  day date not null,
  opening_cents int not null default 0 check (opening_cents >= 0),   -- fundo de troco
  counted_cents int check (counted_cents >= 0),                      -- dinheiro contado na gaveta
  expected_cash_cents int,                                           -- troco + recebido em dinheiro
  total_cents int,                                                   -- faturado no dia
  notes text,
  closed_at timestamptz not null default now(),
  unique (business_id, day)
);

alter table public.cash_closings enable row level security;
drop policy if exists "dono gerencia caixa" on public.cash_closings;
create policy "dono gerencia caixa" on public.cash_closings for all
  using (public.is_owner(business_id)) with check (public.is_owner(business_id));
grant select, insert, update, delete on public.cash_closings to authenticated;
