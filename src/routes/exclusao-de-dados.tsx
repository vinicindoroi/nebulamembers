import { createFileRoute } from "@tanstack/react-router";
import { LegalPage, legalHead, LEGAL_CONTACT } from "@/components/legal/LegalPage";

export const Route = createFileRoute("/exclusao-de-dados")({
  head: () => legalHead("Exclusão de dados", "Como excluir seus dados da Nebula Members, incluindo dados da Meta."),
  component: () => (
    <LegalPage title="Exclusão de dados">
      <h2>Remover dados do Facebook/Meta</h2>
      <ul>
        <li>No painel, abra Configurações → Integrações → Facebook Ads e clique em Desconectar. O token e todos os relatórios salvos são apagados na hora.</li>
        <li>Você também pode remover o app em Facebook → Configurações → Integrações comerciais.</li>
      </ul>
      <h2>Excluir a conta inteira</h2>
      <p>Envie um e-mail para <a href={`mailto:${LEGAL_CONTACT}`}>{LEGAL_CONTACT}</a> com o assunto "Exclusão de dados", usando o e-mail da sua conta. Excluímos seus dados em até 30 dias e confirmamos por e-mail.</p>
    </LegalPage>
  ),
});
