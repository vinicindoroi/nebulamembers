import { createFileRoute } from "@tanstack/react-router";
import { MailMktView } from "@/components/mailmkt/MailMktView";

export const Route = createFileRoute("/_app/mailmkt")({
  head: () => ({
    meta: [
      { title: "MailMKT — Nebula Members" },
      { name: "description", content: "Construtor visual de fluxos de e-mail com Resend, webhooks e implementação com IA." },
    ],
  }),
  component: MailMktView,
});
