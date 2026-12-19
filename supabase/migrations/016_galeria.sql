-- =====================================================================
-- Pontual Agenda - Fotos de antes e depois no link de agendamento
-- Rode no Supabase: SQL Editor > New query > cole tudo > Run.
-- Pode rodar de novo sem problema.
-- =====================================================================

-- Opção do dono (começa desligado)
alter table public.businesses add column if not exists gallery_enabled boolean not null default false;

-- Cada trabalho: foto do depois (obrigatória) e do antes (opcional)
create table if not exists public.gallery_photos (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  before_path text,                               -- caminho no Storage (bucket "galeria")
  after_path text not null,
  caption text check (char_length(caption) <= 120),
  sort int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists gallery_photos_business_idx on public.gallery_photos (business_id, sort, created_at);

alter table public.gallery_photos enable row level security;
drop policy if exists "dono gerencia fotos" on public.gallery_photos;
create policy "dono gerencia fotos" on public.gallery_photos for all
  using (public.is_owner(business_id)) with check (public.is_owner(business_id));
-- Cliente vê as fotos só quando o dono ligou a galeria
drop policy if exists "publico ve fotos" on public.gallery_photos;
create policy "publico ve fotos" on public.gallery_photos for select
  using (exists (select 1 from public.businesses b where b.id = business_id and b.gallery_enabled));
grant select on public.gallery_photos to anon, authenticated;
grant insert, update, delete on public.gallery_photos to authenticated;
grant select on public.gallery_photos to service_role;

-- Pasta das fotos (pública para leitura; até 5 MB, só imagem)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('galeria', 'galeria', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Cada dono só mexe na pasta do próprio estabelecimento: galeria/<id do estabelecimento>/...
create or replace function public.owns_gallery_path(p_name text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from businesses
    where id::text = split_part(p_name, '/', 1) and owner_id = auth.uid()
  );
$$;
grant execute on function public.owns_gallery_path(text) to authenticated;

drop policy if exists "dono envia fotos da galeria" on storage.objects;
create policy "dono envia fotos da galeria" on storage.objects for insert to authenticated
  with check (bucket_id = 'galeria' and public.owns_gallery_path(name));
drop policy if exists "dono ve fotos da galeria" on storage.objects;
create policy "dono ve fotos da galeria" on storage.objects for select to authenticated
  using (bucket_id = 'galeria' and public.owns_gallery_path(name));
drop policy if exists "dono apaga fotos da galeria" on storage.objects;
create policy "dono apaga fotos da galeria" on storage.objects for delete to authenticated
  using (bucket_id = 'galeria' and public.owns_gallery_path(name));
