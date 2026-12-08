-- =====================================================================
-- Pontual Agenda - Ficha do cliente
-- Rode no Supabase: SQL Editor > New query > cole tudo > Run.
-- =====================================================================

alter table public.customers add column if not exists notes text;     -- preferências (ex.: máquina 2 na lateral)
alter table public.customers add column if not exists birthday date;  -- aniversário (opcional)

-- Lista de clientes com resumo (visitas, faltas, quanto gastou). Respeita a segurança: cada dono só vê os seus.
create or replace function public.customer_stats(p_search text default null)
returns table (
  id uuid, name text, phone text, visits int, no_shows int, total_cents int,
  last_visit timestamptz, next_visit timestamptz
)
language sql stable set search_path = public as $$
  select c.id, c.name, c.phone,
    (count(a.id) filter (where a.status = 'done'))::int,
    (count(a.id) filter (where a.status = 'no_show'))::int,
    coalesce(sum(coalesce(a.paid_cents, a.price_cents, 0)) filter (where a.status = 'done'), 0)::int,
    max(a.starts_at) filter (where a.status = 'done'),
    min(a.starts_at) filter (where a.status in ('pending', 'confirmed') and a.starts_at > now())
  from customers c
  left join appointments a on a.customer_id = c.id
  where p_search is null or p_search = ''
     or c.name ilike '%' || p_search || '%'
     or (regexp_replace(p_search, '\D', '', 'g') <> '' and c.phone like '%' || regexp_replace(p_search, '\D', '', 'g') || '%')
  group by c.id
  order by coalesce(max(a.starts_at) filter (where a.status = 'done'), c.created_at) desc
  limit 300;
$$;
grant execute on function public.customer_stats(text) to authenticated;
revoke execute on function public.customer_stats(text) from anon;
