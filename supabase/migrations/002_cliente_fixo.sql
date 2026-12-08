-- =====================================================================
-- Pontual Agenda - Cliente fixo (horário que se repete sozinho)
-- Rode no Supabase: SQL Editor > New query > cole tudo > Run.
-- Pode rodar de novo sem problema.
-- =====================================================================

create table if not exists public.recurring_bookings (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  professional_id uuid not null references public.professionals (id) on delete cascade,
  customer_id uuid not null references public.customers (id) on delete cascade,
  service_ids uuid[] not null,
  start_date date not null,                -- primeira data (define o dia da semana)
  start_time time not null,
  interval_weeks int not null default 1 check (interval_weeks between 1 and 8),
  end_date date,                           -- null = sem data para terminar
  active boolean not null default true,
  notes text,
  generated_until date,                    -- até que dia os horários já foram reservados
  created_at timestamptz not null default now()
);
create index if not exists recurring_business_idx on public.recurring_bookings (business_id);

alter table public.appointments
  add column if not exists recurring_id uuid references public.recurring_bookings (id) on delete set null;
create index if not exists appointments_recurring_idx on public.appointments (recurring_id);

alter table public.recurring_bookings enable row level security;
drop policy if exists "dono gerencia clientes fixos" on public.recurring_bookings;
create policy "dono gerencia clientes fixos" on public.recurring_bookings for all
  using (public.is_owner(business_id)) with check (public.is_owner(business_id));
grant select, insert, update, delete on public.recurring_bookings to authenticated;

-- Cliente: acha pelo telefone ou cria
create or replace function public._upsert_customer(p_business_id uuid, p_name text, p_phone text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_phone text := _digits(p_phone);
  v_id uuid;
begin
  if char_length(trim(coalesce(p_name, ''))) < 1 then raise exception 'Informe o nome do cliente.'; end if;
  if char_length(v_phone) >= 8 then
    insert into customers (business_id, name, phone) values (p_business_id, trim(p_name), v_phone)
    on conflict (business_id, phone) do update set name = excluded.name
    returning id into v_id;
  else
    insert into customers (business_id, name, phone)
    values (p_business_id, trim(p_name), 'sem-telefone-' || gen_random_uuid())
    returning id into v_id;
  end if;
  return v_id;
end;
$$;

-- Reserva na agenda os próximos horários dos clientes fixos (até 60 dias ou o limite do link, o que for maior)
create or replace function public._generate_recurring(p_business_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  b businesses%rowtype;
  r recurring_bookings%rowtype;
  v_horizon date;
  v_date date;
  v_step int;
  v_sum record;
  v_start timestamptz;
  v_appt uuid;
begin
  select * into b from businesses where id = p_business_id;
  if not found then return; end if;
  v_horizon := (now() at time zone b.timezone)::date + greatest(b.max_advance_days, 60);

  for r in
    select * from recurring_bookings
    where business_id = p_business_id and active
      and coalesce(generated_until, '1900-01-01'::date) < v_horizon
    for update skip locked
  loop
    v_step := 7 * r.interval_weeks;
    v_date := r.start_date;
    if r.generated_until is not null and r.generated_until >= r.start_date then
      v_date := r.start_date + ((r.generated_until - r.start_date) / v_step + 1) * v_step;
    end if;

    begin
      select * into v_sum from _services_summary(b.id, r.service_ids);
    exception when others then
      continue; -- algum serviço foi desativado/excluído: não reserva
    end;

    while v_date <= v_horizon and (r.end_date is null or v_date <= r.end_date) loop
      v_start := (v_date + r.start_time) at time zone b.timezone;
      if v_start > now() then
        insert into appointments (business_id, professional_id, customer_id, starts_at, ends_at, status,
                                  services_label, price_cents, notes, source, recurring_id)
        values (b.id, r.professional_id, r.customer_id, v_start,
                v_start + make_interval(mins => v_sum.duration_min), 'confirmed',
                v_sum.label, v_sum.price_cents, r.notes, 'owner', r.id)
        returning id into v_appt;
        insert into appointment_services (appointment_id, service_id, name, duration_min, price_cents)
        select v_appt, s.id, s.name, s.duration_min, s.price_cents from services s where s.id = any (r.service_ids);
      end if;
      v_date := v_date + v_step;
    end loop;

    update recurring_bookings set generated_until = v_horizon where id = r.id;
  end loop;
end;
$$;

-- Chamado pelo painel ao abrir a agenda
create or replace function public.ensure_recurring()
returns void language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  select id into v_id from businesses where owner_id = auth.uid();
  if v_id is not null then perform _generate_recurring(v_id); end if;
end;
$$;

-- Tira da agenda os próximos horários (ainda não atendidos) de um cliente fixo
create or replace function public._cancel_future_recurring(p_id uuid)
returns void language sql security definer set search_path = public as $$
  delete from appointments
  where recurring_id = p_id and starts_at > now() and status in ('pending', 'confirmed', 'cancelled');
$$;

-- Criar ou editar um cliente fixo (p_id = null cria)
create or replace function public.owner_save_recurring(
  p_id uuid,
  p_professional_id uuid,
  p_service_ids uuid[],
  p_start_date date,
  p_time time,
  p_interval_weeks int,
  p_end_date date,
  p_name text,
  p_phone text,
  p_notes text
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  b businesses%rowtype;
  v_customer uuid;
  v_id uuid := p_id;
begin
  select bz.* into b from businesses bz
    join professionals p on p.business_id = bz.id
    where p.id = p_professional_id and bz.owner_id = auth.uid();
  if not found then raise exception 'Sem permissão.'; end if;
  if p_interval_weeks not between 1 and 8 then raise exception 'Frequência inválida.'; end if;
  if p_end_date is not null and p_end_date < p_start_date then
    raise exception 'A data final precisa ser depois da primeira data.';
  end if;
  perform _services_summary(b.id, p_service_ids); -- valida os serviços

  v_customer := _upsert_customer(b.id, p_name, p_phone);

  if v_id is null then
    insert into recurring_bookings (business_id, professional_id, customer_id, service_ids, start_date,
                                    start_time, interval_weeks, end_date, notes)
    values (b.id, p_professional_id, v_customer, p_service_ids, p_start_date, p_time, p_interval_weeks,
            p_end_date, nullif(trim(coalesce(p_notes, '')), ''))
    returning id into v_id;
  else
    if not exists (select 1 from recurring_bookings where id = v_id and business_id = b.id) then
      raise exception 'Sem permissão.';
    end if;
    perform _cancel_future_recurring(v_id);
    update recurring_bookings set
      professional_id = p_professional_id, customer_id = v_customer, service_ids = p_service_ids,
      start_date = p_start_date, start_time = p_time, interval_weeks = p_interval_weeks,
      end_date = p_end_date, notes = nullif(trim(coalesce(p_notes, '')), ''),
      active = true, generated_until = null
    where id = v_id;
  end if;

  perform _generate_recurring(b.id);
  return v_id;
end;
$$;

-- Encerrar um cliente fixo (apaga os próximos horários dele da agenda)
create or replace function public.owner_end_recurring(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from recurring_bookings r where r.id = p_id and public.is_owner(r.business_id)) then
    raise exception 'Sem permissão.';
  end if;
  perform _cancel_future_recurring(p_id);
  update recurring_bookings set active = false where id = p_id;
end;
$$;

-- Horários ocupados agora também reservam os clientes fixos antes de responder
create or replace function public.public_busy(p_slug text, p_from timestamptz, p_to timestamptz)
returns table (professional_id uuid, starts_at timestamptz, ends_at timestamptz)
language plpgsql volatile security definer set search_path = public as $$
declare
  v_id uuid;
  v_buffer int;
begin
  select id, buffer_minutes into v_id, v_buffer from businesses where slug = p_slug;
  if v_id is null then return; end if;
  perform _generate_recurring(v_id);
  return query
    select a.professional_id,
           a.starts_at - make_interval(mins => v_buffer),
           a.ends_at + make_interval(mins => v_buffer)
    from appointments a
    where a.business_id = v_id and a.status in ('pending', 'confirmed', 'done')
      and a.starts_at < p_to and a.ends_at > p_from
    union all
    select k.professional_id, k.starts_at, k.ends_at
    from blocks k
    where k.business_id = v_id and k.starts_at < p_to and k.ends_at > p_from;
end;
$$;

revoke all on function public._upsert_customer(uuid, text, text) from public, anon, authenticated;
revoke all on function public._generate_recurring(uuid) from public, anon, authenticated;
revoke all on function public._cancel_future_recurring(uuid) from public, anon, authenticated;
grant execute on function public.ensure_recurring() to authenticated;
grant execute on function public.owner_save_recurring(uuid, uuid, uuid[], date, time, int, date, text, text, text) to authenticated;
grant execute on function public.owner_end_recurring(uuid) to authenticated;
revoke execute on function public.ensure_recurring() from anon;
revoke execute on function public.owner_save_recurring(uuid, uuid, uuid[], date, time, int, date, text, text, text) from anon;
revoke execute on function public.owner_end_recurring(uuid) from anon;
grant execute on function public.public_busy(text, timestamptz, timestamptz) to anon, authenticated;
