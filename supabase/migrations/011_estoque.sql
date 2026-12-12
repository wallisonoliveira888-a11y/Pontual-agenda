-- =====================================================================
-- Pontual Agenda - Estoque e ficha de consumo por serviço
-- Rode no Supabase: SQL Editor > New query > cole tudo > Run.
-- Pode rodar de novo sem problema.
-- =====================================================================

-- Liga/desliga em Ajustes (começa desligado)
alter table public.businesses add column if not exists stock_enabled boolean not null default false;

-- Produtos e materiais (o que é usado nos serviços e, depois, o que é vendido)
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  unit text not null default 'un' check (unit in ('un', 'ml', 'g')),  -- como é contado
  stock_qty numeric(12,2) not null default 0,                          -- quanto tem agora
  min_qty numeric(12,2) not null default 0,                            -- avisa quando chegar nisso
  unit_cost_cents numeric(12,4) not null default 0 check (unit_cost_cents >= 0), -- custo de 1 unidade/ml/g
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists products_business_idx on public.products (business_id);

-- Ficha de consumo: quanto de cada material um serviço gasta (ex.: Barba = 10 ml de óleo)
create table if not exists public.service_materials (
  service_id uuid not null references public.services (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  qty numeric(12,2) not null check (qty > 0),
  primary key (service_id, product_id)
);

-- Movimentos de estoque: entrada (compra), consumo (serviço concluído), ajuste (contagem)
create table if not exists public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  kind text not null check (kind in ('entrada', 'consumo', 'ajuste', 'venda')),
  qty numeric(12,2) not null,            -- positivo entra, negativo sai
  cost_cents int not null default 0,     -- entrada: quanto pagou; consumo/venda: custo do que saiu
  appointment_id uuid references public.appointments (id) on delete set null,
  note text,
  created_at timestamptz not null default now()
);
create index if not exists stock_movements_business_idx on public.stock_movements (business_id, created_at);
create index if not exists stock_movements_appt_idx on public.stock_movements (appointment_id);

alter table public.products enable row level security;
alter table public.service_materials enable row level security;
alter table public.stock_movements enable row level security;
drop policy if exists "dono gerencia produtos" on public.products;
create policy "dono gerencia produtos" on public.products for all
  using (public.is_owner(business_id)) with check (public.is_owner(business_id));
drop policy if exists "dono gerencia ficha de consumo" on public.service_materials;
create policy "dono gerencia ficha de consumo" on public.service_materials for all
  using (exists (select 1 from services s where s.id = service_id and public.is_owner(s.business_id)))
  with check (
    exists (select 1 from services s where s.id = service_id and public.is_owner(s.business_id))
    and exists (select 1 from products p where p.id = product_id and public.is_owner(p.business_id))
  );
drop policy if exists "dono gerencia movimentos de estoque" on public.stock_movements;
create policy "dono gerencia movimentos de estoque" on public.stock_movements for all
  using (public.is_owner(business_id)) with check (public.is_owner(business_id));
grant select, insert, update, delete on public.products, public.service_materials, public.stock_movements to authenticated;
grant select on public.products, public.service_materials, public.stock_movements to service_role;

-- Cada movimento atualiza a quantidade do produto. Entrada também atualiza o custo médio.
create or replace function public.apply_stock_movement()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  p products%rowtype;
begin
  if tg_op = 'INSERT' then
    select * into p from products where id = new.product_id for update;
    if new.kind = 'entrada' and new.qty > 0 and new.cost_cents > 0 then
      update products set
        unit_cost_cents = (greatest(p.stock_qty, 0) * p.unit_cost_cents + new.cost_cents) / (greatest(p.stock_qty, 0) + new.qty),
        stock_qty = p.stock_qty + new.qty
      where id = new.product_id;
    else
      update products set stock_qty = p.stock_qty + new.qty where id = new.product_id;
    end if;
    return new;
  else
    update products set stock_qty = stock_qty - old.qty where id = old.product_id;
    return old;
  end if;
end;
$$;
drop trigger if exists stock_movements_apply on public.stock_movements;
create trigger stock_movements_apply after insert or delete on public.stock_movements
  for each row execute function public.apply_stock_movement();

-- Concluir um atendimento desconta os materiais da ficha de cada serviço.
-- Desfazer (voltar de "concluído") devolve ao estoque.
create or replace function public.consume_stock_on_done()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'done' and (tg_op = 'INSERT' or old.status <> 'done') then
    if exists (select 1 from businesses where id = new.business_id and stock_enabled) then
      insert into stock_movements (business_id, product_id, kind, qty, cost_cents, appointment_id)
      select new.business_id, m.product_id, 'consumo', -sum(m.qty),
             round(sum(m.qty) * max(p.unit_cost_cents))::int, new.id
      from appointment_services aps
      join service_materials m on m.service_id = aps.service_id
      join products p on p.id = m.product_id and p.active
      where aps.appointment_id = new.id
      group by m.product_id;
    end if;
  elsif tg_op = 'UPDATE' and old.status = 'done' and new.status <> 'done' then
    delete from stock_movements where appointment_id = new.id and kind = 'consumo';
  end if;
  return null;
end;
$$;
drop trigger if exists appointments_consume_stock on public.appointments;
create trigger appointments_consume_stock after insert or update of status on public.appointments
  for each row execute function public.consume_stock_on_done();
