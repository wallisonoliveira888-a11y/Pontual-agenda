-- =====================================================================
-- Pontual Agenda - Atendimento a domicílio (endereço do cliente)
-- Rode no Supabase: SQL Editor > New query > cole tudo > Run.
-- Pode rodar de novo sem problema.
-- =====================================================================

-- Opção do dono: off (desligado), only (só a domicílio), both (o cliente escolhe: no local ou a domicílio)
alter table public.businesses add column if not exists home_service_mode text not null default 'off'
  check (home_service_mode in ('off', 'only', 'both'));

-- Endereço do atendimento. Fica no horário, que só o dono lê (a tabela não é pública). Vazio = no local.
alter table public.appointments add column if not exists customer_address text
  check (char_length(customer_address) <= 200);

-- Agendamento pelo link com endereço: mesmas regras de sempre (book_appointment) e grava o endereço
-- junto. Se algo falhar, nada fica marcado pela metade.
create or replace function public.book_appointment_home(
  p_slug text,
  p_professional_id uuid,
  p_service_ids uuid[],
  p_starts_at timestamptz,
  p_name text,
  p_phone text,
  p_address text
) returns json
language plpgsql security definer set search_path = public as $$
declare
  v_address text := trim(regexp_replace(coalesce(p_address, ''), '\s+', ' ', 'g'));
  v_result json;
begin
  if not exists (select 1 from businesses where slug = lower(p_slug) and home_service_mode <> 'off') then
    raise exception 'Este estabelecimento não está atendendo a domicílio.';
  end if;
  if char_length(v_address) < 8 or char_length(v_address) > 200 then
    raise exception 'Informe o endereço completo.';
  end if;
  v_result := book_appointment(p_slug, p_professional_id, p_service_ids, p_starts_at, p_name, p_phone);
  update appointments set customer_address = v_address where id = (v_result ->> 'id')::uuid;
  return v_result;
end;
$$;
revoke all on function public.book_appointment_home(text, uuid, uuid[], timestamptz, text, text, text) from public;
grant execute on function public.book_appointment_home(text, uuid, uuid[], timestamptz, text, text, text) to anon, authenticated;

-- Correção: "Veículo e placa" do link (ramo automotivo) é gravado pelo servidor na observação do
-- horário, mas ele só tinha permissão de leitura. Libera só esse campo.
grant select, update (notes) on public.appointments to service_role;
