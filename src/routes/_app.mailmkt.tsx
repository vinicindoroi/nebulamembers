import { createFileRoute } from "@tanstack/react-router";
import { MailMktView } from "@/components/mailmkt/MailMktView";

export const Route = createFileRoute("/_app/mailmkt")({
  head: () => ({
    meta: [
      { title: "MailMKT — Nebula Members" },
      { name: "description", content: "Fluxos de e-mail do Nebula Members: sequências, mensagens e integração Resend." },
      { property: "og:title", content: "MailMKT — Nebula Members" },
      { property: "og:description", content: "Gerencie suas sequências e mensagens de e-mail na Nebula." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: MailMktView,
});
