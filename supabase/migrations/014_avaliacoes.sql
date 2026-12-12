-- =====================================================================
-- Pontual Agenda - Avaliação pós-atendimento
-- Rode no Supabase: SQL Editor > New query > cole tudo > Run.
-- Pode rodar de novo sem problema.
-- =====================================================================

-- Opções do dono (começa desligado)
alter table public.businesses add column if not exists reviews_enabled boolean not null default false;
alter table public.businesses add column if not exists reviews_public boolean not null default false;  -- mostra a nota no link
alter table public.businesses add column if not exists google_review_url text;                         -- link "avaliar no Google"

-- Código secreto de cada atendimento para o link de avaliação (ninguém adivinha)
alter table public.appointments add column if not exists review_token uuid default gen_random_uuid();
update public.appointments set review_token = gen_random_uuid() where review_token is null;
create unique index if not exists appointments_review_token_idx on public.appointments (review_token);

create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  appointment_id uuid not null unique references public.appointments (id) on delete cascade,
  professional_id uuid references public.professionals (id) on delete set null,
  customer_id uuid references public.customers (id) on delete set null,
  rating int not null check (rating between 1 and 5),
  comment text check (char_length(comment) <= 500),
  hidden boolean not null default false,          -- dono pode esconder do link
  created_at timestamptz not null default now()
);
create index if not exists reviews_business_idx on public.reviews (business_id, created_at);

alter table public.reviews enable row level security;
drop policy if exists "dono gerencia avaliacoes" on public.reviews;
create policy "dono gerencia avaliacoes" on public.reviews for all
  using (public.is_owner(business_id)) with check (public.is_owner(business_id));
grant select, update, delete on public.reviews to authenticated;
grant select on public.reviews to service_role;

-- "avaliar" não pode virar link de estabelecimento
create or replace function public.slug_is_reserved(p_slug text)
returns boolean language sql immutable as $$
  select p_slug = any (array[
    'painel','entrar','cadastro','sair','auth','api','admin','app','www','login',
    'ajuda','suporte','termos','privacidade','planos','precos','blog','contato',
    'esqueci','nova-senha','pontual','agenda','static','public','manifest','icon','apple-icon',
    'avaliar','avaliacao'
  ]);
$$;

-- Dados para a tela de avaliação (link enviado ao cliente)
create or replace function public.review_info(p_token uuid)
returns json language sql stable security definer set search_path = public as $$
  select json_build_object(
    'business', b.name, 'slug', b.slug, 'services', a.services_label, 'starts_at', a.starts_at,
    'timezone', b.timezone, 'professional', p.name, 'customer', split_part(c.name, ' ', 1),
    'google_url', b.google_review_url, 'can_review', a.status = 'done',
    'rating', r.rating, 'comment', r.comment
  )
  from appointments a
  join businesses b on b.id = a.business_id
  left join professionals p on p.id = a.professional_id
  left join customers c on c.id = a.customer_id
  left join reviews r on r.appointment_id = a.id
  where a.review_token = p_token and b.reviews_enabled;
$$;
grant execute on function public.review_info(uuid) to anon, authenticated;

-- Cliente envia (ou corrige) a avaliação
create or replace function public.submit_review(p_token uuid, p_rating int, p_comment text)
returns json language plpgsql security definer set search_path = public as $$
declare
  a appointments%rowtype;
  v_google text;
begin
  select ap.* into a from appointments ap join businesses b on b.id = ap.business_id
    where ap.review_token = p_token and b.reviews_enabled;
  if not found then raise exception 'Link de avaliação inválido.'; end if;
  if a.status <> 'done' then raise exception 'Este atendimento ainda não foi concluído.'; end if;
  if p_rating is null or p_rating < 1 or p_rating > 5 then raise exception 'Escolha de 1 a 5 estrelas.'; end if;
  if a.starts_at < now() - interval '60 days' then raise exception 'O prazo para avaliar este atendimento acabou.'; end if;

  insert into reviews (business_id, appointment_id, professional_id, customer_id, rating, comment)
  values (a.business_id, a.id, a.professional_id, a.customer_id, p_rating, nullif(left(trim(coalesce(p_comment, '')), 500), ''))
  on conflict (appointment_id) do update set rating = excluded.rating, comment = excluded.comment;

  select google_review_url into v_google from businesses where id = a.business_id;
  return json_build_object('ok', true, 'google_url', v_google);
end;
$$;
grant execute on function public.submit_review(uuid, int, text) to anon, authenticated;

-- Nota no link público (só se o dono quiser mostrar)
create or replace function public.public_reviews(p_slug text)
returns json language sql stable security definer set search_path = public as $$
  select case when b.reviews_enabled and b.reviews_public and (select count(*) from reviews where business_id = b.id) > 0 then
    json_build_object(
      'average', (select round(avg(rating)::numeric, 1) from reviews where business_id = b.id),
      'count', (select count(*) from reviews where business_id = b.id),
      'latest', coalesce((
        select json_agg(x) from (
          select r.rating, r.comment, split_part(c.name, ' ', 1) as name, r.created_at
          from reviews r left join customers c on c.id = r.customer_id
          where r.business_id = b.id and not r.hidden and r.comment is not null
          order by r.created_at desc limit 5
        ) x), '[]'::json)
    )
  end
  from businesses b where b.slug = lower(p_slug);
$$;
grant execute on function public.public_reviews(text) to anon, authenticated;
