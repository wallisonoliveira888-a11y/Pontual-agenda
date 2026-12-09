-- =====================================================================
-- Pontual Agenda - Confirmação do agendamento pelo WhatsApp
-- Rode no Supabase: SQL Editor > New query > cole tudo > Run.
-- Pode rodar mais de uma vez sem problema.
-- =====================================================================

-- O dono liga/desliga a confirmação e escreve o próprio texto.
-- Texto vazio (null) = usa o texto padrão do Pontual.
alter table public.businesses
  add column if not exists whatsapp_confirm_enabled boolean not null default true,
  add column if not exists whatsapp_confirm_text text
    check (whatsapp_confirm_text is null or char_length(whatsapp_confirm_text) <= 600);

-- Histórico das mensagens automáticas (conta o limite do plano por mês).
-- O dono só LÊ. Quem grava é o servidor do Pontual (chave secreta).
create table if not exists public.whatsapp_messages (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  appointment_id uuid references public.appointments (id) on delete set null,
  kind text not null default 'confirmation',
  to_phone text not null,
  status text not null check (status in ('sent', 'failed', 'no_quota')),
  provider_message_id text,
  error text,
  created_at timestamptz not null default now()
);
create index if not exists whatsapp_messages_business_idx on public.whatsapp_messages (business_id, created_at);

alter table public.whatsapp_messages enable row level security;
drop policy if exists "dono vê as mensagens" on public.whatsapp_messages;
create policy "dono vê as mensagens" on public.whatsapp_messages for select using (public.is_owner(business_id));
revoke all on public.whatsapp_messages from anon, authenticated;
grant select on public.whatsapp_messages to authenticated;
grant all on public.whatsapp_messages to service_role;
