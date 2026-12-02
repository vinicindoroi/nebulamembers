import { createFileRoute } from "@tanstack/react-router";
import { LegalPage, legalHead, LEGAL_COMPANY, LEGAL_CONTACT } from "@/components/legal/LegalPage";

export const Route = createFileRoute("/termos")({
  head: () => legalHead("Termos de Uso", "Condições de uso da plataforma Nebula Members."),
  component: () => (
    <LegalPage title="Termos de Uso">
      <p>Ao usar a Nebula Members, operada por {LEGAL_COMPANY}, você concorda com estes termos.</p>
      <h2>Acesso</h2>
      <p>O acesso é pessoal e intransferível, liberado conforme o plano contratado e aprovado pela administração.</p>
      <h2>Integrações</h2>
      <p>Ao conectar contas de terceiros, como Stripe ou Meta, você declara ter autorização sobre elas. As ações feitas em campanhas pelo painel são de sua responsabilidade e seguem as políticas de publicidade da Meta.</p>
      <h2>Conteúdo</h2>
      <p>Aulas e materiais são de uso exclusivo dos membros e não podem ser redistribuídos.</p>
      <h2>Cancelamento</h2>
      <p>Podemos suspender contas que violem estes termos ou estejam com pagamentos em atraso.</p>
      <h2>Contato</h2>
      <p><a href={`mailto:${LEGAL_CONTACT}`}>{LEGAL_CONTACT}</a></p>
    </LegalPage>
  ),
});
