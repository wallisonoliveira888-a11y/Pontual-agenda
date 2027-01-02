-- =====================================================================
-- Pontual Agenda - Lembretes pelo WhatsApp
--   1) antes do horário (ex.: 2 horas antes)
--   2) para voltar (ex.: 20 dias sem visita)
-- Rode no Supabase: SQL Editor > New query > cole tudo > Run.
-- Pode rodar mais de uma vez sem problema.
-- =====================================================================

-- Escolhas do dono (tudo começa desligado). Texto vazio (null) = texto padrão do Pontual.
alter table public.businesses
  add column if not exists reminder_enabled boolean not null default false,
  add column if not exists reminder_minutes int[] not null default '{120}'
    check (cardinality(reminder_minutes) between 1 and 2 and 15 <= all (reminder_minutes) and 2880 >= all (reminder_minutes)),
  add column if not exists reminder_text text
    check (reminder_text is null or char_length(reminder_text) <= 600),
  add column if not exists return_enabled boolean not null default false,
  add column if not exists return_days int not null default 20 check (return_days between 5 and 365),
  add column if not exists return_text text
    check (return_text is null or char_length(return_text) <= 600);

-- Cliente que pediu para não receber lembretes
alter table public.customers add column if not exists no_reminders boolean not null default false;

-- Lembretes já feitos (pelo botão ou automáticos). ref evita mandar o mesmo duas vezes.
create table if not exists public.reminders (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  appointment_id uuid references public.appointments (id) on delete cascade,
  customer_id uuid references public.customers (id) on delete cascade,
  kind text not null check (kind in ('appointment', 'return')),
  channel text not null check (channel in ('manual', 'auto')),
  status text not null default 'sent' check (status in ('sending', 'sent', 'failed')),
  ref text not null unique,
  created_at timestamptz not null default now()
);
create index if not exists reminders_business_idx on public.reminders (business_id, created_at);
create index if not exists reminders_customer_idx on public.reminders (customer_id, kind, created_at);
create index if not exists reminders_appointment_idx on public.reminders (appointment_id);

alter table public.reminders enable row level security;
drop policy if exists "dono vê os lembretes" on public.reminders;
create policy "dono vê os lembretes" on public.reminders for select using (public.is_owner(business_id));
drop policy if exists "dono marca lembrete feito" on public.reminders;
create policy "dono marca lembrete feito" on public.reminders for insert
  with check (public.is_owner(business_id) and channel = 'manual' and status = 'sent' and ref like 'manual:%');
revoke all on public.reminders from anon, authenticated;
grant select, insert on public.reminders to authenticated;
grant all on public.reminders to service_role;

-- Clientes que já passaram do prazo de voltar: sem horário marcado e ainda não lembrados desde a última visita.
-- Respeita a segurança: cada dono só enxerga os próprios clientes.
create or replace function public.return_due(p_business_id uuid, p_days int, p_max_days int default null, p_limit int default 100)
returns table (id uuid, name text, phone text, last_visit timestamptz)
language sql stable set search_path = public as $$
  select c.id, c.name, c.phone, v.last_visit
  from customers c
  cross join lateral (
    select max(a.starts_at) as last_visit from appointments a
    where a.customer_id = c.id and a.status = 'done'
  ) v
  where c.business_id = p_business_id
    and not c.no_reminders
    and c.phone ~ '^\d{10,13}$'
    and v.last_visit <= now() - make_interval(days => p_days)
    and (p_max_days is null or v.last_visit > now() - make_interval(days => p_max_days))
    and not exists (
      select 1 from appointments a
      where a.customer_id = c.id and a.status in ('pending', 'confirmed') and a.starts_at > now()
    )
    and not exists (
      select 1 from reminders r
      where r.customer_id = c.id and r.kind = 'return' and r.status <> 'failed' and r.created_at > v.last_visit
    )
  order by v.last_visit desc
  limit least(greatest(p_limit, 1), 300);
$$;
revoke execute on function public.return_due(uuid, int, int, int) from public, anon;
grant execute on function public.return_due(uuid, int, int, int) to authenticated, service_role;
grant select on public.customers, public.appointments, public.professionals to service_role;
