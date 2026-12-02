import type { ReactNode } from "react";

export const LEGAL_COMPANY = "Bm Design e Serviços Adm LTDA";
export const LEGAL_CONTACT = "viniciobdf@gmail.com";
export const LEGAL_UPDATED = "2 de dezembro de 2026";

export function LegalPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="min-h-screen bg-background text-foreground">
      <article className="mx-auto max-w-3xl px-5 py-14 sm:py-20">
        <p className="text-xs uppercase tracking-[0.2em] text-primary">Nebula Members</p>
        <h1 className="mt-3 text-3xl font-semibold sm:text-4xl">{title}</h1>
        <p className="mt-2 text-sm text-muted-foreground">Última atualização: {LEGAL_UPDATED}</p>
        <div className="mt-10 space-y-6 text-[15px] leading-relaxed text-muted-foreground [&_h2]:mt-10 [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:text-foreground [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-5 [&_a]:text-primary [&_a]:underline">
          {children}
        </div>
        <nav className="mt-16 flex flex-wrap gap-4 border-t border-border pt-6 text-sm text-muted-foreground">
          <a href="/privacidade" className="hover:text-foreground">Privacidade</a>
          <a href="/termos" className="hover:text-foreground">Termos</a>
          <a href="/exclusao-de-dados" className="hover:text-foreground">Exclusão de dados</a>
        </nav>
      </article>
    </main>
  );
}

export function legalHead(title: string, description: string) {
  return {
    meta: [
      { title: `${title} · Nebula Members` },
      { name: "description", content: description },
      { property: "og:title", content: `${title} · Nebula Members` },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  };
}
