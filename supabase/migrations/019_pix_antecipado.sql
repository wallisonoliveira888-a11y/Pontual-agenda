-- =====================================================================
-- Pontual Agenda - Pix antecipado para quem faltou
-- Rode no Supabase: SQL Editor > New query > cole tudo > Run.
-- Pode rodar de novo sem problema.
-- =====================================================================

-- Liga/desliga (começa desligado). As outras regras ficam em tabela separada porque
-- "businesses" é pública e a chave Pix (às vezes um CPF) não pode ficar aberta para qualquer um.
alter table public.businesses add column if not exists prepay_enabled boolean not null default false;

create table if not exists public.prepay_rules (
  business_id uuid primary key references public.businesses (id) on delete cascade,
  fault_limit int not null default 2 check (fault_limit between 1 and 20),       -- pede Pix a partir de quantas faltas
  charge_mode text not null default 'fixed' check (charge_mode in ('fixed', 'percent')),
  amount_cents int not null default 2000 check (amount_cents between 100 and 1000000),
  percent int not null default 50 check (percent between 1 and 100),
  hold_minutes int not null default 30 check (hold_minutes between 5 and 1440),  -- tempo que o horário fica reservado
  reset_after_visit boolean not null default true,                               -- pagou e veio: volta ao normal
  key_type text not null check (key_type in ('cpf', 'cnpj', 'telefone', 'email', 'aleatoria')),
  pix_key text not null check (char_length(pix_key) between 5 and 77),
  holder_name text not null check (char_length(holder_name) between 2 and 60),
  note text check (char_length(note) <= 200),
  updated_at timestamptz not null default now()
);
alter table public.prepay_rules enable row level security;
drop policy if exists "dono gerencia pix antecipado" on public.prepay_rules;
create policy "dono gerencia pix antecipado" on public.prepay_rules for all
  using (public.is_owner(business_id)) with check (public.is_owner(business_id));
revoke all on public.prepay_rules from anon;
grant select, insert, update, delete on public.prepay_rules to authenticated;
grant select on public.prepay_rules to service_role;

-- No horário: awaiting (esperando o Pix), informed (cliente avisou que pagou), received (dono confirmou),
-- waived (dono aceitou sem Pix), expired (passou o prazo)
alter table public.appointments add column if not exists prepay_status text
  check (prepay_status in ('awaiting', 'informed', 'received', 'waived', 'expired'));
alter table public.appointments add column if not exists prepay_cents int check (prepay_cents >= 0);
alter table public.appointments add column if not exists prepay_due_at timestamptz;

-- "Liberar do Pix" na ficha do cliente: faltas antes desta data não contam mais
alter table public.customers add column if not exists prepay_cleared_at timestamptz;

-- Quantas faltas contam hoje para um cliente. Respeita a segurança: o dono só vê os seus.
create or replace function public.prepay_faults(p_customer_id uuid)
returns int language sql stable set search_path = public as $$
  select count(*)::int
  from appointments a
  join customers c on c.id = a.customer_id
  left join prepay_rules r on r.business_id = c.business_id
  where a.customer_id = p_customer_id and a.status = 'no_show'
    and a.starts_at > coalesce(c.prepay_cleared_at, '-infinity'::timestamptz)
    and (not coalesce(r.reset_after_visit, true) or a.starts_at > coalesce((
      select max(p.starts_at) from appointments p
      where p.customer_id = p_customer_id and p.status = 'done' and p.prepay_status = 'received'
    ), '-infinity'::timestamptz));
$$;
revoke all on function public.prepay_faults(uuid) from public, anon;
grant execute on function public.prepay_faults(uuid) to authenticated;

-- Libera os horários em que o Pix não foi feito no prazo
create or replace function public._expire_prepay(p_business_id uuid)
returns void language sql security definer set search_path = public as $$
  update appointments set status = 'cancelled', prepay_status = 'expired'
  where business_id = p_business_id and status = 'pending'
    and prepay_status = 'awaiting' and prepay_due_at <= now();
$$;
revoke all on function public._expire_prepay(uuid) from public, anon, authenticated;

-- Situação da reserva, para a tela do cliente. O id é sorteado e só quem reservou recebe.
create or replace function public.public_prepay(p_appointment_id uuid)
returns json language plpgsql volatile security definer set search_path = public as $$
declare
  a appointments%rowtype;
  r prepay_rules%rowtype;
  v_prof text;
begin
  select * into a from appointments where id = p_appointment_id and prepay_status is not null;
  if not found then return null; end if;
  if a.status = 'pending' and a.prepay_status = 'awaiting' and a.prepay_due_at <= now() then
    perform _expire_prepay(a.business_id);
    select * into a from appointments where id = p_appointment_id;
  end if;
  select * into r from prepay_rules where business_id = a.business_id;
  select name into v_prof from professionals where id = a.professional_id;
  return json_build_object(
    'id', a.id, 'business_id', a.business_id, 'status', a.status, 'prepay_status', a.prepay_status,
    'cents', a.prepay_cents, 'due_at', a.prepay_due_at,
    'starts_at', a.starts_at, 'ends_at', a.ends_at, 'services', a.services_label,
    'price_cents', a.price_cents, 'professional', v_prof,
    -- Os dados do Pix só aparecem enquanto a reserva espera o pagamento
    'pix', case when a.status = 'pending' and r.business_id is not null then json_build_object(
      'key_type', r.key_type, 'key', r.pix_key, 'holder', r.holder_name, 'note', r.note) end
  );
end;
$$;
revoke all on function public.public_prepay(uuid) from public;
grant execute on function public.public_prepay(uuid) to anon, authenticated;

-- Cliente tocou em "Já fiz o Pix": o horário fica guardado até o dono conferir.
-- Se o prazo acabou de passar e o horário continua livre, a reserva volta.
create or replace function public.prepay_informed(p_appointment_id uuid)
returns json language plpgsql security definer set search_path = public as $$
declare
  a appointments%rowtype;
  v_buffer int;
begin
  select * into a from appointments where id = p_appointment_id and prepay_status is not null;
  if not found then raise exception 'Reserva não encontrada.'; end if;
  perform pg_advisory_xact_lock(hashtext(a.business_id::text));
  select * into a from appointments where id = p_appointment_id for update;
  select buffer_minutes into v_buffer from businesses where id = a.business_id;
  if a.status = 'pending' and a.prepay_status = 'awaiting' then
    update appointments set prepay_status = 'informed' where id = a.id;
  elsif a.status = 'cancelled' and a.prepay_status = 'expired' and a.starts_at > now()
        and _is_free(a.professional_id, a.starts_at, a.ends_at, v_buffer) then
    update appointments set status = 'pending', prepay_status = 'informed' where id = a.id;
  end if;
  return public_prepay(p_appointment_id);
end;
$$;
revoke all on function public.prepay_informed(uuid) from public;
grant execute on function public.prepay_informed(uuid) to anon, authenticated;

-- Agendamento pelo link: igual ao de antes, mais a regra do Pix antecipado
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
  pr prepay_rules%rowtype;
  v_faults int := 0;
  v_prepay boolean := false;
  v_prepay_cents int;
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
  perform _expire_prepay(b.id);
  -- Só uma reserva esperando Pix por cliente: ao marcar de novo, a anterior sem pagamento é liberada
  update appointments a set status = 'cancelled', prepay_status = 'expired'
  from customers c
  where c.business_id = b.id and c.phone = v_phone and a.customer_id = c.id
    and a.status = 'pending' and a.prepay_status = 'awaiting';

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

  -- Pix antecipado: cliente que já faltou o número de vezes que o dono escolheu
  if b.prepay_enabled then
    select * into pr from prepay_rules where business_id = b.id;
    if found then
      v_faults := prepay_faults(v_customer);
      v_prepay_cents := case
        when pr.charge_mode = 'fixed' then least(pr.amount_cents, coalesce(v_sum.price_cents, pr.amount_cents))
        else round(v_sum.price_cents * pr.percent / 100.0)::int  -- serviço sem preço: fica em branco
      end;
      v_prepay := v_faults >= pr.fault_limit and coalesce(v_prepay_cents, 1) > 0;
    end if;
  end if;

  v_status := case when v_prepay or b.booking_mode = 'approval' then 'pending' else 'confirmed' end;

  insert into appointments (business_id, professional_id, customer_id, starts_at, ends_at,
                            status, services_label, price_cents, source,
                            prepay_status, prepay_cents, prepay_due_at)
  values (b.id, v_chosen.id, v_customer, p_starts_at, v_end, v_status, v_sum.label, v_sum.price_cents, 'client',
          case when v_prepay then 'awaiting' end,
          case when v_prepay then v_prepay_cents end,
          case when v_prepay then least(now() + make_interval(mins => pr.hold_minutes), p_starts_at) end)
  returning id into v_appt;

  insert into appointment_services (appointment_id, service_id, name, duration_min, price_cents)
  select v_appt, s.id, s.name, s.duration_min, s.price_cents
  from services s where s.id = any (p_service_ids);

  return json_build_object(
    'id', v_appt, 'status', v_status, 'professional', v_chosen.name,
    'starts_at', p_starts_at, 'ends_at', v_end, 'services', v_sum.label, 'price_cents', v_sum.price_cents,
    'prepay', case when v_prepay then public_prepay(v_appt) end
  );
end;
$$;

-- Horários ocupados e agenda: antes de responder, liberam as reservas sem Pix no prazo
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
  perform _expire_prepay(v_id);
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

create or replace function public.ensure_recurring()
returns void language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  select id into v_id from businesses where owner_id = auth.uid();
  if v_id is not null then
    perform _generate_recurring(v_id);
    perform _expire_prepay(v_id);
  end if;
end;
$$;
