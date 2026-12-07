-- =====================================================================
-- Pontual Agenda - banco de dados (Supabase / Postgres)
-- Rode este arquivo inteiro no Supabase: SQL Editor > New query > Run.
-- Pode rodar de novo sem problema (ele recria as funções).
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- Tabelas
-- ---------------------------------------------------------------------

-- Estabelecimento (barbearia, salão...). Cada dono tem um.
create table if not exists public.businesses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 2 and 80),
  slug text not null unique check (slug ~ '^[a-z0-9](?:[a-z0-9-]{1,38})[a-z0-9]$'),
  business_type text not null default 'barbearia',
  phone text,
  address text,
  about text,
  timezone text not null default 'America/Sao_Paulo',
  -- Regras de agendamento (todas configuráveis pelo dono)
  booking_mode text not null default 'auto'
    check (booking_mode in ('auto', 'approval', 'off')),
  allow_choose_professional boolean not null default true,
  min_advance_minutes int not null default 60 check (min_advance_minutes between 0 and 10080),
  max_advance_days int not null default 30 check (max_advance_days between 1 and 365),
  buffer_minutes int not null default 0 check (buffer_minutes between 0 and 120),
  slot_step_minutes int not null default 15 check (slot_step_minutes in (5, 10, 15, 20, 30, 60)),
  created_at timestamptz not null default now()
);

-- Profissionais (barbeiros, cabeleireiras...). schedule = horário por dia da semana.
-- Formato: {"0": {"open": false}, "1": {"open": true, "start": "09:00", "end": "19:00",
--           "break_start": "12:00", "break_end": "13:00"}, ...}  (0 = domingo)
create table if not exists public.professionals (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  active boolean not null default true,
  sort int not null default 0,
  schedule jsonb not null default '{
    "0": {"open": false},
    "1": {"open": true, "start": "09:00", "end": "19:00", "break_start": "12:00", "break_end": "13:00"},
    "2": {"open": true, "start": "09:00", "end": "19:00", "break_start": "12:00", "break_end": "13:00"},
    "3": {"open": true, "start": "09:00", "end": "19:00", "break_start": "12:00", "break_end": "13:00"},
    "4": {"open": true, "start": "09:00", "end": "19:00", "break_start": "12:00", "break_end": "13:00"},
    "5": {"open": true, "start": "09:00", "end": "19:00", "break_start": "12:00", "break_end": "13:00"},
    "6": {"open": true, "start": "09:00", "end": "17:00", "break_start": "12:00", "break_end": "13:00"}
  }'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists professionals_business_idx on public.professionals (business_id);

-- Folgas e bloqueios de horário de um profissional
create table if not exists public.blocks (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  professional_id uuid not null references public.professionals (id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null check (ends_at > starts_at),
  reason text,
  created_at timestamptz not null default now()
);
create index if not exists blocks_prof_idx on public.blocks (professional_id, starts_at);

-- Serviços. price_cents = null quer dizer "preço ainda não cadastrado".
create table if not exists public.services (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  duration_min int not null check (duration_min between 5 and 600),
  price_cents int check (price_cents >= 0),
  active boolean not null default true,
  sort int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists services_business_idx on public.services (business_id);

-- Combinações com tempo/preço próprio (ex.: corte + barba = 45 min)
create table if not exists public.combos (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  duration_min int not null check (duration_min between 5 and 600),
  price_cents int check (price_cents >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create table if not exists public.combo_services (
  combo_id uuid not null references public.combos (id) on delete cascade,
  service_id uuid not null references public.services (id) on delete cascade,
  primary key (combo_id, service_id)
);

-- Clientes (sem conta: só nome e telefone)
create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  name text not null,
  phone text not null,
  created_at timestamptz not null default now(),
  unique (business_id, phone)
);

-- Agendamentos
create table if not exists public.appointments (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  professional_id uuid not null references public.professionals (id) on delete cascade,
  customer_id uuid references public.customers (id) on delete set null,
  starts_at timestamptz not null,
  ends_at timestamptz not null check (ends_at > starts_at),
  status text not null default 'confirmed'
    check (status in ('pending', 'confirmed', 'done', 'no_show', 'cancelled')),
  services_label text not null,
  price_cents int,
  notes text,
  source text not null default 'client' check (source in ('client', 'owner')),
  created_at timestamptz not null default now()
);
create index if not exists appointments_prof_idx on public.appointments (professional_id, starts_at);
create index if not exists appointments_business_idx on public.appointments (business_id, starts_at);

create table if not exists public.appointment_services (
  appointment_id uuid not null references public.appointments (id) on delete cascade,
  service_id uuid references public.services (id) on delete set null,
  name text not null,
  duration_min int not null,
  price_cents int
);
create index if not exists appointment_services_idx on public.appointment_services (appointment_id);

-- ---------------------------------------------------------------------
-- Segurança (cada dono só enxerga os dados do próprio estabelecimento)
-- ---------------------------------------------------------------------

create or replace function public.is_owner(p_business_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from businesses where id = p_business_id and owner_id = auth.uid());
$$;

alter table public.businesses enable row level security;
alter table public.professionals enable row level security;
alter table public.blocks enable row level security;
alter table public.services enable row level security;
alter table public.combos enable row level security;
alter table public.combo_services enable row level security;
alter table public.customers enable row level security;
alter table public.appointments enable row level security;
alter table public.appointment_services enable row level security;

drop policy if exists "publico ve estabelecimentos" on public.businesses;
create policy "publico ve estabelecimentos" on public.businesses for select using (true);
drop policy if exists "dono altera estabelecimento" on public.businesses;
create policy "dono altera estabelecimento" on public.businesses for update
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());

drop policy if exists "publico ve profissionais ativos" on public.professionals;
create policy "publico ve profissionais ativos" on public.professionals for select
  using (active or public.is_owner(business_id));
drop policy if exists "dono gerencia profissionais" on public.professionals;
create policy "dono gerencia profissionais" on public.professionals for all
  using (public.is_owner(business_id)) with check (public.is_owner(business_id));

drop policy if exists "publico ve servicos ativos" on public.services;
create policy "publico ve servicos ativos" on public.services for select
  using (active or public.is_owner(business_id));
drop policy if exists "dono gerencia servicos" on public.services;
create policy "dono gerencia servicos" on public.services for all
  using (public.is_owner(business_id)) with check (public.is_owner(business_id));

drop policy if exists "publico ve combos ativos" on public.combos;
create policy "publico ve combos ativos" on public.combos for select
  using (active or public.is_owner(business_id));
drop policy if exists "dono gerencia combos" on public.combos;
create policy "dono gerencia combos" on public.combos for all
  using (public.is_owner(business_id)) with check (public.is_owner(business_id));

drop policy if exists "publico ve itens de combos" on public.combo_services;
create policy "publico ve itens de combos" on public.combo_services for select using (true);
drop policy if exists "dono gerencia itens de combos" on public.combo_services;
create policy "dono gerencia itens de combos" on public.combo_services for all
  using (exists (select 1 from combos c where c.id = combo_id and public.is_owner(c.business_id)))
  with check (exists (select 1 from combos c where c.id = combo_id and public.is_owner(c.business_id)));

drop policy if exists "dono gerencia bloqueios" on public.blocks;
create policy "dono gerencia bloqueios" on public.blocks for all
  using (public.is_owner(business_id)) with check (public.is_owner(business_id));

drop policy if exists "dono gerencia clientes" on public.customers;
create policy "dono gerencia clientes" on public.customers for all
  using (public.is_owner(business_id)) with check (public.is_owner(business_id));

drop policy if exists "dono gerencia agendamentos" on public.appointments;
create policy "dono gerencia agendamentos" on public.appointments for all
  using (public.is_owner(business_id)) with check (public.is_owner(business_id));

drop policy if exists "dono ve itens do agendamento" on public.appointment_services;
create policy "dono ve itens do agendamento" on public.appointment_services for all
  using (exists (select 1 from appointments a where a.id = appointment_id and public.is_owner(a.business_id)))
  with check (exists (select 1 from appointments a where a.id = appointment_id and public.is_owner(a.business_id)));

-- ---------------------------------------------------------------------
-- Funções do sistema
-- ---------------------------------------------------------------------

-- Endereços que não podem virar link de estabelecimento
create or replace function public.slug_is_reserved(p_slug text)
returns boolean language sql immutable as $$
  select p_slug = any (array[
    'painel','entrar','cadastro','sair','auth','api','admin','app','www','login',
    'ajuda','suporte','termos','privacidade','planos','precos','blog','contato',
    'esqueci','nova-senha','pontual','agenda','static','public','manifest','icon','apple-icon'
  ]);
$$;

-- Cria o estabelecimento do dono logado, já com um profissional e os serviços iniciais
create or replace function public.create_business(
  p_name text, p_slug text, p_owner_name text, p_business_type text default 'barbearia'
) returns text
language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
  v_slug text := lower(trim(p_slug));
begin
  if auth.uid() is null then
    raise exception 'Faça login primeiro.';
  end if;
  if exists (select 1 from businesses where owner_id = auth.uid()) then
    raise exception 'Você já tem um estabelecimento cadastrado.';
  end if;
  if v_slug !~ '^[a-z0-9](?:[a-z0-9-]{1,38})[a-z0-9]$' then
    raise exception 'O link deve ter de 3 a 40 letras minúsculas, números ou hífen.';
  end if;
  if slug_is_reserved(v_slug) or exists (select 1 from businesses where slug = v_slug) then
    raise exception 'Esse link já está em uso. Escolha outro.';
  end if;

  insert into businesses (owner_id, name, slug, business_type)
  values (auth.uid(), trim(p_name), v_slug, coalesce(p_business_type, 'barbearia'))
  returning id into v_id;

  insert into professionals (business_id, name, sort)
  values (v_id, coalesce(nullif(trim(p_owner_name), ''), 'Profissional'), 0);

  -- Serviços iniciais (preço em branco para o dono cadastrar)
  if coalesce(p_business_type, 'barbearia') = 'barbearia' then
    insert into services (business_id, name, duration_min, price_cents, sort) values
      (v_id, 'Corte', 30, null, 1),
      (v_id, 'Barba', 30, null, 2),
      (v_id, 'Pezinho', 15, null, 3),
      (v_id, 'Sobrancelha', 15, null, 4);
  end if;

  return v_slug;
end;
$$;

-- Calcula duração, preço e nome de um conjunto de serviços.
-- Se existir um combo com exatamente esses serviços, usa o tempo/preço do combo.
create or replace function public._services_summary(p_business_id uuid, p_service_ids uuid[])
returns table (duration_min int, price_cents int, label text)
language plpgsql stable security definer set search_path = public as $$
declare
  v_count int;
  v_ids uuid[];
begin
  select array_agg(distinct x) into v_ids from unnest(p_service_ids) x;
  if v_ids is null or array_length(v_ids, 1) = 0 then
    raise exception 'Escolha pelo menos um serviço.';
  end if;
  select count(*) into v_count from services
    where id = any (v_ids) and business_id = p_business_id and active;
  if v_count <> array_length(v_ids, 1) then
    raise exception 'Serviço indisponível. Atualize a página.';
  end if;

  return query
    select c.duration_min, c.price_cents,
           (select string_agg(s.name, ' + ' order by s.sort, s.name) from services s where s.id = any (v_ids))
    from combos c
    where c.business_id = p_business_id and c.active
      and (select array_agg(cs.service_id order by cs.service_id) from combo_services cs where cs.combo_id = c.id)
          = (select array_agg(x order by x) from unnest(v_ids) x)
    limit 1;
  if found then return; end if;

  return query
    select sum(s.duration_min)::int,
           case when bool_and(s.price_cents is not null) then sum(s.price_cents)::int end,
           string_agg(s.name, ' + ' order by s.sort, s.name)
    from services s where s.id = any (v_ids);
end;
$$;

-- O horário cabe no expediente do profissional (dia, abertura, fechamento, intervalo)?
create or replace function public._fits_schedule(
  p_schedule jsonb, p_tz text, p_start timestamptz, p_end timestamptz
) returns boolean language plpgsql stable as $$
declare
  v_local_start timestamp := p_start at time zone p_tz;
  v_local_end timestamp := p_end at time zone p_tz;
  v_day jsonb := p_schedule -> extract(dow from v_local_start)::int::text;
  v_t1 time := v_local_start::time;
  v_t2 time := v_local_end::time;
begin
  if v_local_end::date <> v_local_start::date then return false; end if;
  if v_day is null or coalesce((v_day ->> 'open')::boolean, false) = false then return false; end if;
  if v_t1 < (v_day ->> 'start')::time or v_t2 > (v_day ->> 'end')::time then return false; end if;
  if nullif(v_day ->> 'break_start', '') is not null and nullif(v_day ->> 'break_end', '') is not null
     and v_t1 < (v_day ->> 'break_end')::time and v_t2 > (v_day ->> 'break_start')::time then
    return false;
  end if;
  return true;
end;
$$;

-- O profissional está livre nesse intervalo? (considera intervalo entre clientes)
create or replace function public._is_free(
  p_professional_id uuid, p_start timestamptz, p_end timestamptz, p_buffer int
) returns boolean language sql stable security definer set search_path = public as $$
  select not exists (
    select 1 from appointments a
    where a.professional_id = p_professional_id
      and a.status in ('pending', 'confirmed', 'done')
      and a.starts_at < p_end + make_interval(mins => p_buffer)
      and a.ends_at + make_interval(mins => p_buffer) > p_start
  ) and not exists (
    select 1 from blocks b
    where b.professional_id = p_professional_id
      and b.starts_at < p_end and b.ends_at > p_start
  );
$$;

-- Horários ocupados (para a página do cliente montar os horários livres). Não expõe dados de clientes.
create or replace function public.public_busy(p_slug text, p_from timestamptz, p_to timestamptz)
returns table (professional_id uuid, starts_at timestamptz, ends_at timestamptz)
language sql stable security definer set search_path = public as $$
  with b as (select id, buffer_minutes from businesses where slug = p_slug)
  select a.professional_id,
         a.starts_at - make_interval(mins => b.buffer_minutes),
         a.ends_at + make_interval(mins => b.buffer_minutes)
  from appointments a join b on a.business_id = b.id
  where a.status in ('pending', 'confirmed', 'done')
    and a.starts_at < p_to and a.ends_at > p_from
  union all
  select k.professional_id, k.starts_at, k.ends_at
  from blocks k join b on k.business_id = b.id
  where k.starts_at < p_to and k.ends_at > p_from;
$$;

-- Normaliza telefone: só dígitos
create or replace function public._digits(p text)
returns text language sql immutable as $$ select regexp_replace(coalesce(p, ''), '\D', '', 'g'); $$;

-- Agendamento feito pelo cliente no link público
create or replace function public.book_appointment(
  p_slug text,
  p_professional_id uuid,       -- null = sem preferência
  p_service_ids uuid[],
  p_starts_at timestamptz,
  p_name text,
  p_phone text
) returns json
language plpgsql security definer set search_path = public as $$
declare
  b businesses%rowtype;
  v_sum record;
  v_end timestamptz;
  v_prof professionals%rowtype;
  v_chosen professionals%rowtype;
  v_customer uuid;
  v_appt uuid;
  v_status text;
  v_phone text := _digits(p_phone);
  v_name text := trim(coalesce(p_name, ''));
begin
  select * into b from businesses where slug = lower(p_slug);
  if not found then raise exception 'Estabelecimento não encontrado.'; end if;
  if b.booking_mode = 'off' then
    raise exception 'Este estabelecimento não está recebendo agendamentos pelo link.';
  end if;
  if char_length(v_name) < 2 or char_length(v_name) > 80 then
    raise exception 'Informe seu nome.';
  end if;
  if char_length(v_phone) < 10 or char_length(v_phone) > 13 then
    raise exception 'Informe um telefone válido com DDD.';
  end if;
  if p_starts_at < now() + make_interval(mins => b.min_advance_minutes) then
    raise exception 'Esse horário não está mais disponível. Escolha outro.';
  end if;
  if p_starts_at > now() + make_interval(days => b.max_advance_days) then
    raise exception 'Ainda não é possível agendar para essa data.';
  end if;

  select * into v_sum from _services_summary(b.id, p_service_ids);
  v_end := p_starts_at + make_interval(mins => v_sum.duration_min);

  -- Evita dois clientes pegarem o mesmo horário ao mesmo tempo
  perform pg_advisory_xact_lock(hashtext(b.id::text));

  for v_prof in
    select * from professionals
    where business_id = b.id and active
      and (p_professional_id is null or not b.allow_choose_professional or id = p_professional_id)
    order by sort, created_at
  loop
    if _fits_schedule(v_prof.schedule, b.timezone, p_starts_at, v_end)
       and _is_free(v_prof.id, p_starts_at, v_end, b.buffer_minutes) then
      v_chosen := v_prof;
      exit;
    end if;
  end loop;

  if v_chosen.id is null then
    raise exception 'Esse horário acabou de ser ocupado. Escolha outro.';
  end if;

  insert into customers (business_id, name, phone) values (b.id, v_name, v_phone)
  on conflict (business_id, phone) do update set name = excluded.name
  returning id into v_customer;

  v_status := case when b.booking_mode = 'approval' then 'pending' else 'confirmed' end;

  insert into appointments (business_id, professional_id, customer_id, starts_at, ends_at,
                            status, services_label, price_cents, source)
  values (b.id, v_chosen.id, v_customer, p_starts_at, v_end, v_status, v_sum.label, v_sum.price_cents, 'client')
  returning id into v_appt;

  insert into appointment_services (appointment_id, service_id, name, duration_min, price_cents)
  select v_appt, s.id, s.name, s.duration_min, s.price_cents
  from services s where s.id = any (p_service_ids);

  return json_build_object(
    'id', v_appt, 'status', v_status, 'professional', v_chosen.name,
    'starts_at', p_starts_at, 'ends_at', v_end, 'services', v_sum.label, 'price_cents', v_sum.price_cents
  );
end;
$$;

-- Agendamento feito pelo dono no painel (pode "encaixar" mesmo com conflito)
create or replace function public.owner_book(
  p_professional_id uuid,
  p_service_ids uuid[],
  p_starts_at timestamptz,
  p_name text,
  p_phone text,
  p_notes text default null,
  p_force boolean default false
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  b businesses%rowtype;
  v_sum record;
  v_end timestamptz;
  v_customer uuid;
  v_appt uuid;
  v_phone text := _digits(p_phone);
begin
  select bz.* into b from businesses bz
    join professionals p on p.business_id = bz.id
    where p.id = p_professional_id and bz.owner_id = auth.uid();
  if not found then raise exception 'Sem permissão.'; end if;
  if char_length(trim(coalesce(p_name, ''))) < 1 then raise exception 'Informe o nome do cliente.'; end if;

  select * into v_sum from _services_summary(b.id, p_service_ids);
  v_end := p_starts_at + make_interval(mins => v_sum.duration_min);

  perform pg_advisory_xact_lock(hashtext(b.id::text));
  if not p_force and not _is_free(p_professional_id, p_starts_at, v_end, b.buffer_minutes) then
    raise exception 'CONFLITO: já existe um horário marcado nesse período.';
  end if;

  if char_length(v_phone) >= 8 then
    insert into customers (business_id, name, phone) values (b.id, trim(p_name), v_phone)
    on conflict (business_id, phone) do update set name = excluded.name
    returning id into v_customer;
  else
    insert into customers (business_id, name, phone)
    values (b.id, trim(p_name), 'sem-telefone-' || gen_random_uuid())
    returning id into v_customer;
  end if;

  insert into appointments (business_id, professional_id, customer_id, starts_at, ends_at,
                            status, services_label, price_cents, notes, source)
  values (b.id, p_professional_id, v_customer, p_starts_at, v_end, 'confirmed',
          v_sum.label, v_sum.price_cents, nullif(trim(coalesce(p_notes, '')), ''), 'owner')
  returning id into v_appt;

  insert into appointment_services (appointment_id, service_id, name, duration_min, price_cents)
  select v_appt, s.id, s.name, s.duration_min, s.price_cents
  from services s where s.id = any (p_service_ids);

  return v_appt;
end;
$$;

-- Permissões das funções
revoke all on function public._services_summary(uuid, uuid[]) from public, anon, authenticated;
revoke all on function public._is_free(uuid, timestamptz, timestamptz, int) from public, anon, authenticated;
grant execute on function public.public_busy(text, timestamptz, timestamptz) to anon, authenticated;
grant execute on function public.book_appointment(text, uuid, uuid[], timestamptz, text, text) to anon, authenticated;
grant execute on function public.create_business(text, text, text, text) to authenticated;
grant execute on function public.owner_book(uuid, uuid[], timestamptz, text, text, text, boolean) to authenticated;
revoke execute on function public.create_business(text, text, text, text) from anon;
revoke execute on function public.owner_book(uuid, uuid[], timestamptz, text, text, text, boolean) from anon;

-- ---------------------------------------------------------------------
-- Permissões das tabelas (projetos novos do Supabase não liberam as tabelas sozinhos).
-- As regras de segurança (RLS) acima continuam valendo: cada dono só vê o que é dele.
grant usage on schema public to anon, authenticated;
grant select on public.businesses, public.professionals, public.services,
  public.combos, public.combo_services to anon;
grant select, insert, update, delete on public.businesses, public.professionals, public.blocks,
  public.services, public.combos, public.combo_services, public.customers,
  public.appointments, public.appointment_services to authenticated;
