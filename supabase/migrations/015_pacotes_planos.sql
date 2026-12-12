-- =====================================================================
-- Pontual Agenda - Pacotes e planos mensais
-- Rode no Supabase: SQL Editor > New query > cole tudo > Run.
-- Pode rodar de novo sem problema.
-- =====================================================================

-- Liga/desliga em Ajustes (começa desligado)
alter table public.businesses add column if not exists packages_enabled boolean not null default false;

-- Nova forma de pagamento: "pacote" (atendimento usado do pacote/plano do cliente)
alter table public.appointments drop constraint if exists appointments_payment_method_check;
alter table public.appointments add constraint appointments_payment_method_check
  check (payment_method in ('dinheiro', 'pix', 'cartao', 'outro', 'pacote'));

-- Modelos que o dono oferece. Pacote: X atendimentos pagos antes, com validade.
-- Plano mensal: paga por mês, X atendimentos no mês (vazio = à vontade).
create table if not exists public.package_templates (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  kind text not null default 'pacote' check (kind in ('pacote', 'plano')),
  service_ids uuid[] not null default '{}',
  uses int check (uses between 1 and 100),           -- null = à vontade (só plano)
  valid_days int not null default 30 check (valid_days between 1 and 730),
  price_cents int not null check (price_cents >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists package_templates_business_idx on public.package_templates (business_id);

-- Pacote/plano vendido para um cliente (plano: um registro por mês pago)
create table if not exists public.customer_packages (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  customer_id uuid not null references public.customers (id) on delete cascade,
  template_id uuid references public.package_templates (id) on delete set null,
  name text not null,
  kind text not null check (kind in ('pacote', 'plano')),
  service_ids uuid[] not null default '{}',
  uses_total int,                                    -- null = à vontade
  price_cents int not null check (price_cents >= 0),
  payment_method text check (payment_method in ('dinheiro', 'pix', 'cartao', 'outro')),
  starts_on date not null,
  ends_on date not null,
  cancelled_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists customer_packages_customer_idx on public.customer_packages (customer_id);
create index if not exists customer_packages_business_idx on public.customer_packages (business_id, starts_on);

-- Cada atendimento que usou o pacote/plano
create table if not exists public.package_uses (
  appointment_id uuid primary key references public.appointments (id) on delete cascade,
  customer_package_id uuid not null references public.customer_packages (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists package_uses_package_idx on public.package_uses (customer_package_id);

alter table public.package_templates enable row level security;
alter table public.customer_packages enable row level security;
alter table public.package_uses enable row level security;
drop policy if exists "dono gerencia modelos de pacote" on public.package_templates;
create policy "dono gerencia modelos de pacote" on public.package_templates for all
  using (public.is_owner(business_id)) with check (public.is_owner(business_id));
drop policy if exists "dono gerencia pacotes dos clientes" on public.customer_packages;
create policy "dono gerencia pacotes dos clientes" on public.customer_packages for all
  using (public.is_owner(business_id)) with check (public.is_owner(business_id));
drop policy if exists "dono ve usos de pacote" on public.package_uses;
create policy "dono ve usos de pacote" on public.package_uses for select
  using (exists (select 1 from customer_packages cp where cp.id = customer_package_id and public.is_owner(cp.business_id)));
grant select, insert, update, delete on public.package_templates, public.customer_packages to authenticated;
grant select on public.package_uses to authenticated;
grant select on public.package_templates, public.customer_packages, public.package_uses to service_role;

-- Pacotes/planos válidos de clientes, com quantos atendimentos restam
create or replace function public.active_packages(p_customer_ids uuid[], p_on date default null)
returns table (id uuid, customer_id uuid, name text, kind text, service_ids uuid[],
               uses_total int, used int, remaining int, starts_on date, ends_on date)
language sql stable set search_path = public as $$
  select cp.id, cp.customer_id, cp.name, cp.kind, cp.service_ids, cp.uses_total,
         (select count(*)::int from package_uses u where u.customer_package_id = cp.id),
         case when cp.uses_total is null then null
              else cp.uses_total - (select count(*)::int from package_uses u where u.customer_package_id = cp.id) end,
         cp.starts_on, cp.ends_on
  from customer_packages cp
  join businesses b on b.id = cp.business_id
  where cp.customer_id = any (p_customer_ids)
    and cp.cancelled_at is null
    and coalesce(p_on, (now() at time zone b.timezone)::date) between cp.starts_on and cp.ends_on
  order by cp.ends_on, cp.created_at;
$$;
grant execute on function public.active_packages(uuid[], date) to authenticated;
revoke execute on function public.active_packages(uuid[], date) from anon;

-- Concluir com pagamento "pacote" usa um atendimento do pacote/plano do cliente
-- (o que vence primeiro). Desfazer devolve.
create or replace function public.use_package_on_done()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_pkg uuid;
  v_day date;
begin
  if tg_op = 'UPDATE' and old.status = 'done' and (new.status <> 'done' or new.payment_method is distinct from 'pacote') then
    delete from package_uses where appointment_id = new.id;
  end if;
  if new.status = 'done' and new.payment_method = 'pacote'
     and not exists (select 1 from package_uses where appointment_id = new.id) then
    select (new.starts_at at time zone b.timezone)::date into v_day from businesses b where b.id = new.business_id;
    select cp.id into v_pkg
    from customer_packages cp
    where cp.customer_id = new.customer_id and cp.business_id = new.business_id
      and cp.cancelled_at is null and v_day between cp.starts_on and cp.ends_on
      and (cp.uses_total is null
           or cp.uses_total > (select count(*) from package_uses u where u.customer_package_id = cp.id))
    order by cp.ends_on, cp.created_at
    limit 1;
    if v_pkg is null then
      raise exception 'PACOTE: este cliente não tem pacote ou plano válido com atendimentos sobrando.';
    end if;
    insert into package_uses (appointment_id, customer_package_id) values (new.id, v_pkg);
  end if;
  return null;
end;
$$;
drop trigger if exists appointments_use_package on public.appointments;
create trigger appointments_use_package after update of status, payment_method on public.appointments
  for each row execute function public.use_package_on_done();
