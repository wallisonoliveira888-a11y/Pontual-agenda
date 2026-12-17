import type { Metadata } from "next";
import Link from "next/link";
import { Contact, LegalPage } from "@/components/LegalPage";
import { GRACE_DAYS } from "@/lib/plans";

export const metadata: Metadata = { title: "Termos de Uso" };

export default function Page() {
  return (
    <LegalPage title="Termos de Uso">
      <div className="box">
        <p className="!mt-0">
          <strong>Resumo em poucas palavras:</strong> o Pontual é uma ferramenta de agenda para estabelecimentos
          que trabalham com horário marcado (barbearias, salões, estética, lash, estética automotiva e afins). Você testa grátis por 14 dias, depois paga o plano que escolher e pode
          cancelar quando quiser. Os dados dos seus clientes são seus: nós só guardamos e processamos esses dados
          para o sistema funcionar, nunca vendemos nem usamos para outra coisa. Você é responsável pelo seu
          atendimento e por usar os dados dos seus clientes de forma correta.
        </p>
      </div>

      <h2>1. Quem somos</h2>
      <p>
        O Pontual Agenda (&quot;Pontual&quot;, &quot;nós&quot;) é um sistema on-line de agendamento e gestão, disponível em
        pontualagenda.com.br, oferecido por Wallison Oliveira, pessoa física responsável pelo serviço. Você pode falar com a gente <Contact />.
      </p>
      <p>
        Estes Termos valem para quem cria uma conta no Pontual para usar no seu estabelecimento (&quot;Estabelecimento&quot;,
        &quot;você&quot;), incluindo as pessoas da equipe que usam a conta. Ao marcar a caixa &quot;Li e aceito&quot; no cadastro,
        você concorda com estes Termos e com a <Link href="/privacidade">Política de Privacidade</Link>.
      </p>

      <h2>2. O que o Pontual faz</h2>
      <ul>
        <li>Página (link) onde os clientes do Estabelecimento marcam horário sem criar conta, informando nome e WhatsApp.</li>
        <li>Agenda no celular e no computador, cadastro de serviços, equipe, horários, clientes fixos e ficha do cliente.</li>
        <li>Controle de caixa, despesas e relatórios.</li>
        <li>Mensagens por WhatsApp (confirmação, lembretes e avisos), quando incluídas no plano e ligadas pelo Estabelecimento.</li>
      </ul>
      <p>Novas funções podem ser adicionadas, alteradas ou retiradas para melhorar o serviço.</p>

      <h2>3. Conta e cadastro</h2>
      <ul>
        <li>Você precisa ter 18 anos ou mais e informar dados verdadeiros.</li>
        <li>A senha é pessoal. Você responde pelo que for feito na sua conta, inclusive pela equipe a quem der acesso.</li>
        <li>Pode usar o Pontual com ou sem CNPJ.</li>
        <li>Se notar uso indevido da sua conta, avise a gente o quanto antes.</li>
      </ul>

      <h2>4. Teste grátis, planos e pagamento</h2>
      <ul>
        <li>Toda conta nova tem 14 dias de teste grátis, sem precisar informar cartão.</li>
        <li>
          Depois do teste, o uso depende de um plano pago. Planos, preços, limites (como número de profissionais e de
          mensagens de WhatsApp) e descontos por período ficam na aba Plano do painel.
        </li>
        <li>
          O pagamento é feito pelo Mercado Pago. No Pix, você paga o período escolhido (mensal, trimestral, semestral ou
          anual). No cartão, a cobrança mensal é renovada automaticamente até você cancelar. Nós não recebemos nem guardamos
          os dados do seu cartão.
        </li>
        <li>
          Se o pagamento atrasar, o painel continua funcionando por mais {GRACE_DAYS} dias. Depois disso, o acesso fica
          bloqueado até o pagamento, mas seus dados continuam guardados (veja o item 9).
        </li>
        <li>
          Podemos mudar os preços. Quem já paga é avisado com pelo menos 30 dias de antecedência, e o novo valor só vale a
          partir da próxima renovação.
        </li>
      </ul>

      <h2>5. Cancelamento e reembolso</h2>
      <ul>
        <li>Você pode cancelar quando quiser, sem multa. A renovação no cartão pode ser cancelada pela aba Plano.</li>
        <li>O acesso continua até o fim do período já pago. Não devolvemos valor proporcional de período em andamento.</li>
        <li>
          Arrependimento: se desistir em até 7 dias depois do primeiro pagamento, devolvemos o valor integral. É só pedir
          pelo nosso contato.
        </li>
      </ul>

      <h2>6. Suas responsabilidades como Estabelecimento</h2>
      <ul>
        <li>
          O atendimento, os preços, os serviços, os horários, os sinais cobrados e qualquer combinado com os seus clientes
          são de sua responsabilidade. O Pontual é só a ferramenta.
        </li>
        <li>
          <strong>Dados dos seus clientes (LGPD):</strong> você é o <em>controlador</em> dos dados dos seus clientes e o
          Pontual é o <em>operador</em>, ou seja, guardamos e tratamos esses dados só em seu nome e conforme suas
          configurações. Você se compromete a usar esses dados apenas para atender e se comunicar com seus clientes, a
          respeitar a Lei Geral de Proteção de Dados (Lei 13.709/2018) e a atender os pedidos dos seus clientes sobre os
          dados deles (veja a <Link href="/privacidade">Política de Privacidade</Link>).
        </li>
        <li>
          Só cadastre no sistema informações necessárias ao atendimento. Evite anotar dados sensíveis (como saúde, religião
          ou orientação sexual) na ficha do cliente, a não ser que seja realmente necessário para o serviço e o cliente
          esteja de acordo.
        </li>
        <li>
          Mensagens de WhatsApp devem ser sobre o atendimento (confirmações, lembretes, retorno). Não use o Pontual para
          enviar spam ou mensagens para quem pediu para não receber.
        </li>
      </ul>

      <h2>7. O que não é permitido</h2>
      <ul>
        <li>Usar o Pontual para atividades ilegais, fraudes ou para enganar clientes.</li>
        <li>Tentar invadir, copiar, revender ou sobrecarregar o sistema, ou acessar dados de outros estabelecimentos.</li>
        <li>Publicar no seu link conteúdo ofensivo, falso ou que viole direitos de terceiros.</li>
      </ul>
      <p>Se isso acontecer, podemos suspender ou encerrar a conta, avisando sempre que possível.</p>

      <h2>8. Funcionamento e limites de responsabilidade</h2>
      <ul>
        <li>
          Trabalhamos para o Pontual ficar no ar o tempo todo, mas podem acontecer falhas, manutenções ou problemas em
          serviços de terceiros (internet, hospedagem, WhatsApp, Mercado Pago). Avisaremos quando possível.
        </li>
        <li>
          O Pontual não responde por prejuízos indiretos, como lucro que deixou de ganhar, nem por problemas entre o
          Estabelecimento e seus clientes. Se houver responsabilidade nossa, ela fica limitada ao valor pago por você nos
          últimos 12 meses, salvo o que a lei não permitir limitar.
        </li>
        <li>Recomendamos conferir a agenda com frequência e manter seus próprios controles importantes.</li>
      </ul>

      <h2>9. Fim da conta e seus dados</h2>
      <ul>
        <li>
          Com o plano vencido, guardamos seus dados por até 12 meses para você poder voltar. Depois disso, eles podem ser
          apagados.
        </li>
        <li>
          Você pode pedir a qualquer momento a exclusão da conta e de todos os dados, ou uma cópia dos dados dos seus
          clientes. Atendemos em até 15 dias. Alguns registros (como pagamentos) podem ser mantidos pelo tempo exigido por lei.
        </li>
      </ul>

      <h2>10. Propriedade</h2>
      <p>
        O sistema, a marca Pontual Agenda e o visual do site pertencem ao Pontual. Os dados, fotos e textos que você
        cadastra continuam sendo seus; você nos autoriza a usá-los apenas para fazer o serviço funcionar (por exemplo,
        mostrar seus serviços no seu link).
      </p>

      <h2>11. Mudanças nestes Termos</h2>
      <p>
        Podemos atualizar estes Termos. Quando a mudança for importante, avisaremos no painel e pediremos um novo aceite.
        A data da última atualização fica no topo desta página.
      </p>

      <h2>12. Lei e foro</h2>
      <p>
        Estes Termos seguem as leis do Brasil. Qualquer conflito será resolvido no foro do domicílio do Estabelecimento,
        mas antes disso a gente prefere conversar: fale com a gente <Contact />.
      </p>
    </LegalPage>
  );
}
