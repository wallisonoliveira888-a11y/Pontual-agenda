-- =====================================================================
-- Pontual Agenda - Programa de fidelidade (cartão de selos)
-- Rode no Supabase: SQL Editor > New query > cole tudo > Run.
-- Pode rodar de novo sem problema.
-- =====================================================================

-- Regras escolhidas pelo dono em Ajustes (começa desligado)
alter table public.businesses add column if not exists loyalty_enabled boolean not null default false;
alter table public.businesses add column if not exists loyalty_goal int not null default 10 check (loyalty_goal between 2 and 50);
alter table public.businesses add column if not exists loyalty_reward text not null default 'Um corte grátis'
  check (char_length(loyalty_reward) between 1 and 80);
alter table public.businesses add column if not exists loyalty_min_cents int not null default 0 check (loyalty_min_cents >= 0);
alter table public.businesses add column if not exists loyalty_since timestamptz;  -- visitas contam a partir daqui

-- Prêmios usados
create table if not exists public.loyalty_redemptions (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  customer_id uuid not null references public.customers (id) on delete cascade,
  appointment_id uuid references public.appointments (id) on delete set null,
  reward text not null,
  created_at timestamptz not null default now()
);
create index if not exists loyalty_redemptions_customer_idx on public.loyalty_redemptions (customer_id);

alter table public.loyalty_redemptions enable row level security;
drop policy if exists "dono gerencia premios" on public.loyalty_redemptions;
create policy "dono gerencia premios" on public.loyalty_redemptions for all
  using (public.is_owner(business_id)) with check (public.is_owner(business_id));
grant select, insert, delete on public.loyalty_redemptions to authenticated;
grant select on public.loyalty_redemptions to service_role;

-- Selos de cada cliente: visitas concluídas (valor mínimo, desde que o programa foi ligado)
-- menos (selos por prêmio × prêmios usados). Respeita a segurança: o dono só vê os seus.
create or replace function public.loyalty_status(p_customer_ids uuid[])
returns table (customer_id uuid, visits int, redeemed int, stamps int)
language sql stable set search_path = public as $$
  select c.id,
    v.visits,
    r.redeemed,
    greatest(v.visits - r.redeemed * b.loyalty_goal, 0)
  from customers c
  join businesses b on b.id = c.business_id
  cross join lateral (
    select count(*)::int as visits from appointments a
    where a.customer_id = c.id and a.status = 'done'
      and a.starts_at >= coalesce(b.loyalty_since, '-infinity'::timestamptz)
      and coalesce(a.paid_cents, a.price_cents, 0) >= greatest(b.loyalty_min_cents, 1)
  ) v
  cross join lateral (
    select count(*)::int as redeemed from loyalty_redemptions lr where lr.customer_id = c.id
  ) r
  where c.id = any (p_customer_ids);
$$;
grant execute on function public.loyalty_status(uuid[]) to authenticated;
revoke execute on function public.loyalty_status(uuid[]) from anon;

-- Para o cliente ver o próprio cartão no link (depois de agendar). Só mostra a contagem.
create or replace function public.public_loyalty(p_slug text, p_phone text)
returns json language plpgsql stable security definer set search_path = public as $$
declare
  b businesses%rowtype;
  v_customer uuid;
  v_stamps int;
begin
  select * into b from businesses where slug = lower(p_slug);
  if not found or not b.loyalty_enabled then return null; end if;
  select id into v_customer from customers where business_id = b.id and phone = _digits(p_phone);
  if v_customer is null then
    v_stamps := 0;
  else
    select greatest(
      (select count(*) from appointments a
        where a.customer_id = v_customer and a.status = 'done'
          and a.starts_at >= coalesce(b.loyalty_since, '-infinity'::timestamptz)
          and coalesce(a.paid_cents, a.price_cents, 0) >= greatest(b.loyalty_min_cents, 1))
      - (select count(*) from loyalty_redemptions where customer_id = v_customer) * b.loyalty_goal, 0)
    into v_stamps;
  end if;
  return json_build_object('stamps', v_stamps, 'goal', b.loyalty_goal, 'reward', b.loyalty_reward);
end;
$$;
grant execute on function public.public_loyalty(text, text) to anon, authenticated;
