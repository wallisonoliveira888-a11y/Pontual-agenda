-- =====================================================================
-- Pontual Agenda - Assinatura dos estabelecimentos (Mercado Pago)
-- Rode no Supabase: SQL Editor > New query > cole tudo > Run.
-- Pode rodar mais de uma vez sem problema.
-- =====================================================================

-- Uma linha por estabelecimento: teste grátis, plano e até quando está pago.
-- O dono só LÊ esta tabela. Quem grava é o servidor do Pontual (chave secreta),
-- depois de confirmar o pagamento direto no Mercado Pago.
create table if not exists public.subscriptions (
  business_id uuid primary key references public.businesses (id) on delete cascade,
  plan text check (plan in ('basico', 'profissional', 'premium', 'rede')),
  period text check (period in ('mensal', 'trimestral', 'semestral', 'anual')),
  trial_ends_at timestamptz not null default (now() + interval '14 days'),
  paid_until timestamptz,
  courtesy boolean not null default false,       -- true = grátis para sempre (ex.: conta de teste)
  mp_preapproval_id text,                        -- assinatura com renovação automática (cartão)
  mp_preapproval_status text,
  pending_ref text,                              -- último pagamento iniciado (para conferir se caiu)
  synced_at timestamptz,
  updated_at timestamptz not null default now()
);

-- Histórico de pagamentos aprovados (um pagamento nunca conta duas vezes)
create table if not exists public.subscription_payments (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  mp_payment_id text not null unique,
  plan text not null,
  period text not null,
  months int not null check (months between 1 and 24),
  amount_cents int not null,
  recurring boolean not null default false,
  paid_until_after timestamptz not null,
  created_at timestamptz not null default now()
);
create index if not exists subscription_payments_business_idx on public.subscription_payments (business_id, created_at);

-- Quem já tinha conta ganha 14 dias de teste a partir de hoje
insert into public.subscriptions (business_id, trial_ends_at)
select id, now() + interval '14 days' from public.businesses
on conflict (business_id) do nothing;

-- Estabelecimento novo começa com 14 dias de teste
create or replace function public.start_trial()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into subscriptions (business_id) values (new.id) on conflict do nothing;
  return new;
end;
$$;
drop trigger if exists businesses_start_trial on public.businesses;
create trigger businesses_start_trial after insert on public.businesses
  for each row execute function public.start_trial();

alter table public.subscriptions enable row level security;
alter table public.subscription_payments enable row level security;
drop policy if exists "dono vê a assinatura" on public.subscriptions;
create policy "dono vê a assinatura" on public.subscriptions for select using (public.is_owner(business_id));
drop policy if exists "dono vê os pagamentos" on public.subscription_payments;
create policy "dono vê os pagamentos" on public.subscription_payments for select using (public.is_owner(business_id));
revoke all on public.subscriptions, public.subscription_payments from anon, authenticated;
grant select on public.subscriptions, public.subscription_payments to authenticated;
grant all on public.subscriptions, public.subscription_payments to service_role;

-- Está liberado? (cortesia, teste, pago, ou até 3 dias de tolerância depois do vencimento)
create or replace function public.business_is_active(p_business_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((
    select s.courtesy
        or s.trial_ends_at > now()
        or coalesce(s.paid_until + interval '3 days' > now(), false)
    from subscriptions s where s.business_id = p_business_id
  ), true);
$$;
grant execute on function public.business_is_active(uuid) to anon, authenticated;

-- O link do cliente não aceita agendamento de quem está bloqueado
create or replace function public.check_business_active()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.source = 'client' and not business_is_active(new.business_id) then
    raise exception 'O agendamento online está indisponível no momento. Fale direto com o estabelecimento.';
  end if;
  return new;
end;
$$;
drop trigger if exists appointments_check_active on public.appointments;
create trigger appointments_check_active before insert on public.appointments
  for each row execute function public.check_business_active();

-- Registra um pagamento aprovado e estende o acesso (só o servidor chama)
create or replace function public.apply_subscription_payment(
  p_business_id uuid, p_payment_id text, p_plan text, p_period text,
  p_months int, p_amount_cents int, p_recurring boolean
) returns timestamptz
language plpgsql security definer set search_path = public as $$
declare
  v_sub subscriptions;
  v_base timestamptz;
  v_until timestamptz;
begin
  if exists (select 1 from subscription_payments where mp_payment_id = p_payment_id) then
    return null; -- já contado
  end if;
  insert into subscriptions (business_id) values (p_business_id) on conflict do nothing;
  select * into v_sub from subscriptions where business_id = p_business_id for update;
  -- Começa a contar do que for mais tarde: hoje, fim do teste ou fim do que já estava pago
  v_base := greatest(now(), v_sub.trial_ends_at, coalesce(v_sub.paid_until, now()));
  v_until := v_base + make_interval(months => p_months);
  insert into subscription_payments (business_id, mp_payment_id, plan, period, months, amount_cents, recurring, paid_until_after)
  values (p_business_id, p_payment_id, p_plan, p_period, p_months, p_amount_cents, p_recurring, v_until);
  update subscriptions
     set paid_until = v_until, plan = p_plan, period = p_period,
         pending_ref = null, updated_at = now()
   where business_id = p_business_id;
  return v_until;
end;
$$;
revoke execute on function public.apply_subscription_payment(uuid, text, text, text, int, int, boolean) from public, anon, authenticated;
grant execute on function public.apply_subscription_payment(uuid, text, text, text, int, int, boolean) to service_role;
