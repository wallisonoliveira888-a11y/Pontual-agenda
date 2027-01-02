-- =====================================================================
-- Pontual Agenda - Relógio do envio automático dos lembretes
-- Rode SÓ quando o número do WhatsApp do Pontual já estiver ligado na Vercel
-- (e depois da 017_lembretes.sql).
-- Supabase: SQL Editor > New query > cole tudo > Run. Pode rodar de novo sem problema.
--
-- A cada 10 minutos o banco chama o site, e o site manda os lembretes que venceram.
-- Para desligar: select cron.unschedule('pontual-lembretes');
-- =====================================================================

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Senha entre o banco e o site. É criada aqui sozinha e só o servidor consegue ler.
create table if not exists public.app_secrets (
  name text primary key,
  value text not null
);
alter table public.app_secrets enable row level security;
revoke all on public.app_secrets from anon, authenticated;
grant select on public.app_secrets to service_role;
insert into public.app_secrets (name, value)
values ('reminders_cron', replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''))
on conflict (name) do nothing;

select cron.schedule('pontual-lembretes', '*/10 * * * *', $$
  select net.http_post(
    url := 'https://www.pontualagenda.com.br/api/lembretes',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select value from public.app_secrets where name = 'reminders_cron')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
$$);
