# Modelos de mensagem para cadastrar na Meta

WhatsApp Manager > Modelos de mensagem > Criar modelo. Idioma: **Português (BR)**. Nome exatamente como abaixo.
Os exemplos servem para preencher as "amostras" que a Meta pede.

## 1. `confirmacao_agendamento` (categoria Utilidade)

```
Olá, {{1}}! Seu horário na {{2}} está confirmado.

📅 {{3}} às {{4}}
Serviço: {{5}}
Profissional: {{6}}

Para remarcar ou cancelar, fale com o estabelecimento: {{7}}. Esta é uma mensagem automática do Pontual Agenda.
```

Amostras: João / Barbearia do Zé / sexta, 12/12 / 18:00 / Corte + Barba / Carlos / (41) 99999-9999

## 2. `lembrete_horario` (categoria Utilidade)

```
Olá, {{1}}! Lembrete do seu horário marcado na {{2}}.

📅 {{3}} às {{4}}
Serviço: {{5}}
Profissional: {{6}}

Se não puder ir, avise o estabelecimento: {{7}}. Esta é uma mensagem automática do Pontual Agenda.
```

Amostras: as mesmas do modelo 1.

## 3. `lembrete_retorno` (categoria Marketing)

```
Olá, {{1}}! Já faz {{2}} dias desde a sua última visita na {{3}}.

Que tal marcar o próximo horário? Escolha o melhor dia aqui: {{4}}

Dúvidas ou não quer mais receber este lembrete? Fale com o estabelecimento: {{5}}. Mensagem automática do Pontual Agenda.
```

Amostras: João / 20 / Barbearia do Zé / https://www.pontualagenda.com.br/barbearia-do-ze / (41) 99999-9999

## Ligar o envio

1. Na Vercel: `WHATSAPP_TOKEN` e `WHATSAPP_PHONE_NUMBER_ID`, depois Redeploy.
2. No Supabase: rodar `supabase/migrations/018_lembretes_automaticos.sql`.
