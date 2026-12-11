-- =====================================================================
-- Pontual Agenda - Painel do dono do Pontual (/admin)
-- Rode no Supabase: SQL Editor > New query > cole tudo > Run.
-- Pode rodar mais de uma vez sem problema.
-- (O painel funciona mesmo sem rodar isto; só não guarda o histórico.)
-- =====================================================================

-- Histórico do que o admin fez em cada estabelecimento
-- (liberou plano, encerrou, cortesia, estendeu teste).
-- Só o servidor do Pontual (chave secreta) lê e grava: o dono do estabelecimento não vê.
create table if not exists public.admin_actions (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  action text not null,
  detail text,
  note text,
  admin_email text,
  created_at timestamptz not null default now()
);
create index if not exists admin_actions_business_idx on public.admin_actions (business_id, created_at desc);

alter table public.admin_actions enable row level security;
revoke all on public.admin_actions from anon, authenticated;
grant all on public.admin_actions to service_role;
