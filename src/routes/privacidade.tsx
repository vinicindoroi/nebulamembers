import { createFileRoute } from "@tanstack/react-router";
import { LegalPage, legalHead, LEGAL_COMPANY, LEGAL_CONTACT } from "@/components/legal/LegalPage";

export const Route = createFileRoute("/privacidade")({
  head: () => legalHead("Política de Privacidade", "Como a Nebula Members coleta, usa e protege seus dados."),
  component: () => (
    <LegalPage title="Política de Privacidade">
      <p>A Nebula Members é operada por {LEGAL_COMPANY}. Esta política explica quais dados tratamos e por quê.</p>
      <h2>Dados que coletamos</h2>
      <ul>
        <li>Dados de conta: nome, e-mail, telefone e foto de perfil informados por você.</li>
        <li>Dados de uso da plataforma: aulas assistidas, agendamentos e anotações.</li>
        <li>Integrações que você conectar, como Stripe e Facebook/Meta.</li>
      </ul>
      <h2>Dados da Meta (Facebook)</h2>
      <p>Quando você conecta sua conta pelo Login do Facebook para Empresas, recebemos um token de acesso e lemos suas contas de anúncios, campanhas, métricas, portfólios empresariais e Páginas, conforme as permissões que você aprovar (ads_read, ads_management, business_management, pages_show_list e pages_read_engagement).</p>
      <p>Esses dados servem apenas para mostrar e gerenciar as suas próprias campanhas dentro do seu painel. Não vendemos, não compartilhamos com outros alunos e não usamos para publicidade própria. O token é armazenado criptografado e só pode ser lido pelo nosso servidor.</p>
      <h2>Compartilhamento</h2>
      <p>Usamos provedores de infraestrutura para hospedar a plataforma. Não vendemos dados pessoais a terceiros.</p>
      <h2>Retenção e exclusão</h2>
      <p>Mantemos os dados enquanto sua conta estiver ativa. Você pode desconectar integrações a qualquer momento ou pedir a exclusão completa. Veja <a href="/exclusao-de-dados">Exclusão de dados</a>.</p>
      <h2>Seus direitos</h2>
      <p>Conforme a LGPD, você pode pedir acesso, correção ou exclusão dos seus dados pelo e-mail <a href={`mailto:${LEGAL_CONTACT}`}>{LEGAL_CONTACT}</a>.</p>
    </LegalPage>
  ),
});
