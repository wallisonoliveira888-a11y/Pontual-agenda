-- =====================================================================
-- Pontual Agenda - Venda de produtos junto ao atendimento
-- Precisa da atualização 011 (estoque) rodada antes.
-- Rode no Supabase: SQL Editor > New query > cole tudo > Run.
-- Pode rodar de novo sem problema.
-- =====================================================================

-- Liga/desliga em Ajustes (começa desligado)
alter table public.businesses add column if not exists sales_enabled boolean not null default false;

-- Produto à venda e preço
alter table public.products add column if not exists for_sale boolean not null default false;
alter table public.products add column if not exists sale_price_cents int check (sale_price_cents >= 0);

-- Comissão do profissional sobre produtos vendidos (separada da dos serviços)
alter table public.professionals add column if not exists product_commission_percent numeric(5,2) not null default 0
  check (product_commission_percent between 0 and 100);

-- Quanto do valor do atendimento é de produtos (o price_cents passa a incluir os produtos)
alter table public.appointments add column if not exists products_cents int not null default 0;

-- Produtos vendidos em cada atendimento
create table if not exists public.appointment_products (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  appointment_id uuid not null references public.appointments (id) on delete cascade,
  product_id uuid references public.products (id) on delete set null,
  name text not null,
  qty int not null check (qty between 1 and 999),
  unit_price_cents int not null check (unit_price_cents >= 0),
  movement_id uuid,               -- saída do estoque correspondente
  created_at timestamptz not null default now()
);
create index if not exists appointment_products_appt_idx on public.appointment_products (appointment_id);
create index if not exists appointment_products_business_idx on public.appointment_products (business_id, created_at);

alter table public.appointment_products enable row level security;
drop policy if exists "dono gerencia vendas" on public.appointment_products;
create policy "dono gerencia vendas" on public.appointment_products for all
  using (public.is_owner(business_id)) with check (public.is_owner(business_id));
grant select, insert, delete on public.appointment_products to authenticated;
grant select on public.appointment_products to service_role;

-- Vender: soma no valor do atendimento e tira do estoque. Remover: desfaz.
create or replace function public.apply_appointment_product()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_total int;
  v_cost numeric;
  v_mov uuid;
begin
  if tg_op = 'INSERT' then
    if not exists (select 1 from appointments where id = new.appointment_id and business_id = new.business_id) then
      raise exception 'Atendimento não encontrado.';
    end if;
    v_total := new.qty * new.unit_price_cents;
    update appointments set
      price_cents = coalesce(price_cents, 0) + v_total,
      paid_cents = case when paid_cents is not null then paid_cents + v_total end,
      products_cents = products_cents + v_total
    where id = new.appointment_id;
    if new.product_id is not null then
      select unit_cost_cents into v_cost from products where id = new.product_id and business_id = new.business_id;
      if found then
        insert into stock_movements (business_id, product_id, kind, qty, cost_cents, appointment_id)
        values (new.business_id, new.product_id, 'venda', -new.qty, round(new.qty * coalesce(v_cost, 0))::int, new.appointment_id)
        returning id into v_mov;
        new.movement_id := v_mov;
      end if;
    end if;
    return new;
  else
    v_total := old.qty * old.unit_price_cents;
    update appointments set
      price_cents = greatest(coalesce(price_cents, 0) - v_total, 0),
      paid_cents = case when paid_cents is not null then greatest(paid_cents - v_total, 0) end,
      products_cents = greatest(products_cents - v_total, 0)
    where id = old.appointment_id;
    if old.movement_id is not null then
      delete from stock_movements where id = old.movement_id;
    end if;
    return old;
  end if;
end;
$$;
drop trigger if exists appointment_products_apply on public.appointment_products;
create trigger appointment_products_apply before insert or delete on public.appointment_products
  for each row execute function public.apply_appointment_product();

-- Comissão: % de serviço sobre a parte dos serviços + % de produto sobre os produtos
create or replace function public.set_appointment_commission()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_percent numeric;
  v_product_percent numeric;
  v_total int;
begin
  if new.status <> 'done' then
    new.commission_cents := null;
    return new;
  end if;
  if tg_op = 'INSERT' or old.status <> 'done'
     or new.paid_cents is distinct from old.paid_cents
     or new.price_cents is distinct from old.price_cents
     or new.products_cents is distinct from old.products_cents
     or new.professional_id is distinct from old.professional_id
     or new.commission_cents is null then
    select commission_percent, product_commission_percent into v_percent, v_product_percent
      from professionals where id = new.professional_id;
    v_total := coalesce(new.paid_cents, new.price_cents, 0);
    new.commission_cents := round(
      greatest(v_total - new.products_cents, 0) * coalesce(v_percent, 0) / 100.0
      + least(new.products_cents, v_total) * coalesce(v_product_percent, 0) / 100.0
    )::int;
  end if;
  return new;
end;
$$;

-- O link público continua sem ver comissões
revoke select on public.professionals from anon;
grant select (id, business_id, name, active, sort, schedule, created_at) on public.professionals to anon;
