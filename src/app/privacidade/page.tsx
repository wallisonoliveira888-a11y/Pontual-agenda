import type { Metadata } from "next";
import Link from "next/link";
import { Contact, LegalPage } from "@/components/LegalPage";
import { PRIVACY_UPDATED_LABEL } from "@/lib/legal";

export const metadata: Metadata = { title: "Política de Privacidade" };

export default function Page() {
  return (
    <LegalPage title="Política de Privacidade" updated={PRIVACY_UPDATED_LABEL}>
      <div className="box">
        <p className="!mt-0">
          <strong>Resumo:</strong> o Pontual guarda só o necessário para a agenda funcionar. Não vendemos dados, não
          mostramos anúncios e não usamos cookies de rastreamento. Se você marcou horário em um estabelecimento pelo
          nosso link, quem decide sobre os seus dados é esse estabelecimento; nós apenas operamos o sistema para ele.
        </p>
      </div>

      <h2>1. Para quem é esta política</h2>
      <p>
        O Pontual Agenda é oferecido por Wallison Oliveira, pessoa física responsável pelo serviço e pelo tratamento
        dos dados descrito aqui. Contato: <Contact />.
      </p>
      <p>Ela explica como tratamos dados pessoais, conforme a Lei Geral de Proteção de Dados (LGPD, Lei 13.709/2018), de dois grupos:</p>
      <ul>
        <li>
          <strong>Estabelecimentos</strong> (donos e equipe que usam o painel). Para esses dados, o Pontual é o
          <em> controlador</em>: somos nós que decidimos como tratá-los.
        </li>
        <li>
          <strong>Clientes dos estabelecimentos</strong> (quem marca horário pelo link ou é cadastrado pelo
          estabelecimento). Para esses dados, o <em>estabelecimento é o controlador</em> e o Pontual é o
          <em> operador</em>: tratamos os dados apenas em nome dele e conforme as configurações que ele escolhe.
        </li>
      </ul>

      <h2 id="clientes">2. Se você marcou um horário pelo link</h2>
      <h3>Quais dados</h3>
      <ul>
        <li>Seu nome e número de WhatsApp, que você informa ao marcar.</li>
        <li>Se o atendimento for a domicílio: o endereço que você informar, usado para ir até você.</li>
        <li>Outras informações que o link pedir para o atendimento, como veículo e placa em serviços automotivos.</li>
        <li>Os horários marcados, serviços, profissional, valores, faltas e comparecimentos.</li>
        <li>Informações que o estabelecimento anotar na sua ficha, como preferências de atendimento e data de aniversário (opcional).</li>
      </ul>
      <h3>Para quê</h3>
      <ul>
        <li>Registrar e organizar o seu agendamento.</li>
        <li>Enviar mensagens pelo WhatsApp sobre o seu horário: confirmação, lembrete, mudanças e cancelamentos.</li>
        <li>
          Se o estabelecimento ligar essas opções: lembrete de retorno (ex.: &quot;faz 20 dias do seu último atendimento&quot;),
          lista de espera e mensagem de aniversário.
        </li>
      </ul>
      <p>
        Base legal: a execução do serviço que você pediu (art. 7º, V, da LGPD) e o legítimo interesse do estabelecimento em
        manter contato com seus clientes (art. 7º, IX). Você pode pedir a qualquer momento para não receber mais lembretes
        de retorno ou outras mensagens que não sejam sobre um horário marcado.
      </p>
      <h3>Seus direitos</h3>
      <p>
        Você pode pedir para ver, corrigir ou apagar seus dados, entre outros direitos do art. 18 da LGPD. O melhor caminho
        é falar direto com o estabelecimento onde marcou, porque é ele quem decide sobre esses dados. Se não conseguir, fale
        com a gente <Contact /> e nós ajudamos a encaminhar o pedido.
      </p>
      <p>
        Para facilitar a próxima marcação, seu nome, WhatsApp e endereço (se você informou) podem ficar salvos só no navegador do seu celular. Você pode
        apagar isso limpando os dados do navegador.
      </p>

      <h2>3. Se você usa o Pontual no seu estabelecimento</h2>
      <h3>Quais dados</h3>
      <ul>
        <li>Nome, e-mail e senha (a senha é guardada de forma criptografada; nem nós conseguimos vê-la).</li>
        <li>Dados do estabelecimento: nome, endereço do link, telefone, endereço, serviços, preços, equipe e horários.</li>
        <li>Data e versão dos Termos que você aceitou.</li>
        <li>
          Dados da assinatura: plano, datas e situação dos pagamentos. O pagamento é feito no Mercado Pago; não recebemos
          nem guardamos dados de cartão.
        </li>
        <li>Registros técnicos de acesso (como data, hora e endereço IP), guardados pela nossa hospedagem por segurança.</li>
      </ul>
      <p>
        Contatos que você importar do celular na tela &quot;Novo horário&quot; ficam guardados só no seu aparelho e não são
        enviados para o Pontual. Só entra no sistema o cliente que você realmente agendar.
      </p>
      <h3>Para quê</h3>
      <ul>
        <li>Criar e manter sua conta e prestar o serviço (art. 7º, V, da LGPD).</li>
        <li>Cobrar a assinatura e cumprir obrigações legais e fiscais (art. 7º, II).</li>
        <li>Avisar sobre o serviço, segurança, mudanças e cobranças, e dar suporte (art. 7º, V e IX).</li>
        <li>Prevenir fraudes e proteger o sistema (art. 7º, IX).</li>
      </ul>

      <h2>4. Com quem compartilhamos</h2>
      <p>Não vendemos nem alugamos dados. Usamos apenas os fornecedores necessários para o serviço funcionar:</p>
      <ul>
        <li><strong>Supabase</strong>: banco de dados e login.</li>
        <li><strong>Vercel</strong>: hospedagem do site.</li>
        <li><strong>Mercado Pago</strong>: pagamento da assinatura dos estabelecimentos.</li>
        <li><strong>Meta (WhatsApp)</strong>: envio das mensagens de WhatsApp, quando ligadas.</li>
        <li><strong>Google Maps</strong>: recebe o endereço do atendimento a domicílio só quando o estabelecimento toca em &quot;Abrir no mapa&quot;.</li>
      </ul>
      <p>
        Também podemos compartilhar dados quando a lei ou uma ordem judicial exigir. Alguns desses fornecedores guardam
        dados em servidores fora do Brasil (por exemplo, nos Estados Unidos). Nesses casos, escolhemos empresas que
        oferecem garantias de proteção compatíveis com a LGPD (art. 33).
      </p>

      <h2>5. Cookies</h2>
      <p>
        Usamos apenas cookies necessários para manter você conectado ao painel. Não usamos cookies de propaganda nem
        ferramentas de rastreamento de terceiros.
      </p>

      <h2>6. Por quanto tempo guardamos</h2>
      <ul>
        <li>Enquanto a conta do estabelecimento estiver ativa.</li>
        <li>Depois que o plano vence, por até 12 meses, para o estabelecimento poder voltar. Depois disso, os dados podem ser apagados.</li>
        <li>Se o estabelecimento pedir a exclusão, apagamos em até 15 dias.</li>
        <li>Registros de pagamento e de acesso podem ser mantidos pelo prazo exigido em lei (como o Marco Civil da Internet e a legislação fiscal).</li>
      </ul>

      <h2>7. Segurança</h2>
      <p>
        Usamos conexão segura (HTTPS), senhas criptografadas e regras no banco de dados para que cada estabelecimento veja
        apenas os seus próprios dados. Nenhum sistema é 100% imune; se acontecer um incidente que possa causar risco ou dano
        relevante, avisaremos os afetados e a Autoridade Nacional de Proteção de Dados (ANPD), como manda a lei.
      </p>

      <h2>8. Seus direitos (LGPD, art. 18)</h2>
      <p>Você pode pedir, sem custo:</p>
      <ul>
        <li>confirmação de que tratamos seus dados e acesso a eles;</li>
        <li>correção de dados incompletos ou errados;</li>
        <li>exclusão, anonimização ou bloqueio de dados desnecessários;</li>
        <li>cópia dos dados (portabilidade);</li>
        <li>informação sobre com quem compartilhamos;</li>
        <li>revogação do consentimento, quando for essa a base legal.</li>
      </ul>
      <p>
        Peça <Contact />. Respondemos em até 15 dias. Você também pode reclamar na ANPD (gov.br/anpd). Clientes de
        estabelecimentos, veja o item 2.
      </p>

      <h2>9. Crianças e adolescentes</h2>
      <p>
        O painel do Pontual é para maiores de 18 anos. Quando o atendimento for para menor de idade, o agendamento deve ser
        feito pelo pai, mãe ou responsável.
      </p>

      <h2>10. Contato e mudanças</h2>
      <p>
        Dúvidas sobre privacidade: fale com a gente <Contact />. Podemos atualizar esta política; a data da última
        atualização fica no topo. Mudanças importantes serão avisadas no painel. Veja também os{" "}
        <Link href="/termos">Termos de Uso</Link>.
      </p>
    </LegalPage>
  );
}
