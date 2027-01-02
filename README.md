# Pontual Agenda

Agendamento online para qualquer negócio com horário marcado: barbearia, salão, lash, estética, estética automotiva (SaaS: cada estabelecimento tem seu link).

No ar (teste): https://pontual-agenda.vercel.app

- **Cliente:** agenda pelo link `pontualagenda.com.br/<estabelecimento>`, sem criar conta (só nome e WhatsApp).
- **Dono:** painel em `/painel` (celular ou computador, pode instalar na tela inicial).

## O que já funciona (Fases 1 e 2)

- Cadastro e login do dono (e-mail e senha, recuperação de senha).
- Criação do estabelecimento com link próprio, já com os serviços iniciais
  (Corte 30 min, Barba 30 min, Pezinho 15 min, Sobrancelha 15 min, preços em branco).
- **Serviços:** cadastrar, editar nome/tempo/preço, ativar/desativar, excluir.
- **Combinações:** tempo e preço especial quando o cliente escolhe vários serviços (ex.: Corte + Barba = 45 min).
- **Equipe:** profissionais, dias e horários de trabalho, almoço, folgas e bloqueios.
- **Ajustes:** modo de agendamento (cliente agenda sozinho / cliente pede e dono confirma / só o dono marca),
  cliente escolhe o profissional ou não, antecedência mínima e máxima, intervalo entre clientes,
  de quantos em quantos minutos os horários aparecem.
- **Agenda do dia:** ver horários, aceitar/recusar pedidos, concluir, marcar falta, cancelar, desfazer,
  filtro por profissional, total previsto e concluído.
- **Novo horário pelo dono:** com sugestão de horários livres e opção de encaixar.
- **Link do cliente:** serviços → profissional (ou sem preferência) → dia e horário → nome e WhatsApp → pronto.
  Quando o dia está lotado, sugere o próximo dia livre. Botão para salvar na agenda do celular.

- **Clientes fixos:** dia e horário que se repetem (semanal, quinzenal, mensal...), reservados sozinhos na agenda; pular uma data, editar ou encerrar.
- **Finalizar o dia:** baixa em todos de uma vez (marca só quem faltou), forma de pagamento e valor; aviso ou trava para dias que ficaram sem finalizar.
- **Caixa:** faturado por dia, semana e mês, por forma de pagamento e por profissional, com fechamento de caixa (troco, contado, diferença).
- **Clientes:** lista com busca, visitas, faltas e quanto gastou; ficha com anotações, aniversário, histórico, serviço preferido e intervalo médio de volta.
- **Lembretes pelo WhatsApp:** antes do horário e para quem não vem há um tempo, com um toque ou automático (ligação do número na tela `/admin/whatsapp`).
- **Pix antecipado para quem faltou:** a partir do número de faltas que o dono escolher, o link pede um Pix direto na chave dele e segura o horário até ele confirmar (`019_pix_antecipado.sql`).
- **Despesas e lucro:** despesas avulsas e fixas (todo mês), lucro por dia, semana e mês e para onde foi o dinheiro.

## Tecnologia

Next.js (PWA) na Vercel + Supabase (banco de dados e login).
O banco está em [`supabase/schema.sql`](supabase/schema.sql) mais as atualizações em [`supabase/migrations/`](supabase/migrations) (rodar em ordem), com regras de segurança
(cada dono só vê os próprios dados) e checagem de conflito de horário no próprio banco.

## Variáveis de ambiente

Veja [`.env.example`](.env.example).

## Rodar no computador (para programadores)

```bash
npm install
cp .env.example .env.local   # e preencha
npm run dev
```
