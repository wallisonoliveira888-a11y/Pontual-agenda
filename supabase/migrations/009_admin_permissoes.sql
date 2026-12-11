-- =====================================================================
-- Pontual Agenda - Permissão de leitura para o painel /admin
-- Rode no Supabase: SQL Editor > New query > cole tudo > Run.
-- Pode rodar mais de uma vez sem problema.
-- =====================================================================
-- O painel do admin lê com a chave secreta do servidor (service_role).
-- Projetos novos do Supabase não liberam as tabelas para ela sozinhos,
-- então liberamos só a LEITURA de todas as tabelas. Nada muda para os donos
-- nem para os clientes: as regras de segurança (RLS) continuam valendo para eles.
grant usage on schema public to service_role;
grant select on all tables in schema public to service_role;
