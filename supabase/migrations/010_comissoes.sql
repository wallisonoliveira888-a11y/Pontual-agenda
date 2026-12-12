-- =====================================================================
-- Pontual Agenda - Comissão por profissional
-- Rode no Supabase: SQL Editor > New query > cole tudo > Run.
-- Pode rodar de novo sem problema.
-- =====================================================================

-- Liga/desliga em Ajustes (começa desligado)
alter table public.businesses add column if not exists commissions_enabled boolean not null default false;

-- Porcentagem de cada profissional sobre os serviços (ex.: 40 = 40%)
alter table public.professionals add column if not exists commission_percent numeric(5,2) not null default 0
  check (commission_percent between 0 and 100);

-- Comissão calculada quando o atendimento é concluído (fica guardada:
-- mudar a porcentagem depois não muda o que já foi feito)
alter table public.appointments add column if not exists commission_cents int;

create or replace function public.set_appointment_commission()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_percent numeric;
begin
  if new.status <> 'done' then
    new.commission_cents := null;
    return new;
  end if;
  if tg_op = 'INSERT' or old.status <> 'done'
     or new.paid_cents is distinct from old.paid_cents
     or new.price_cents is distinct from old.price_cents
     or new.professional_id is distinct from old.professional_id
     or new.commission_cents is null then
    select commission_percent into v_percent from professionals where id = new.professional_id;
    new.commission_cents := round(coalesce(new.paid_cents, new.price_cents, 0) * coalesce(v_percent, 0) / 100.0)::int;
  end if;
  return new;
end;
$$;
drop trigger if exists appointments_commission on public.appointments;
create trigger appointments_commission before insert or update on public.appointments
  for each row execute function public.set_appointment_commission();

-- O link público (visitantes) não enxerga a comissão: só as colunas necessárias para agendar
revoke select on public.professionals from anon;
grant select (id, business_id, name, active, sort, schedule, created_at) on public.professionals to anon;
