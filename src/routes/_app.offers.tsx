import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  Download,
  FileText,
  Package,
  Search,
  Loader2,
  ExternalLink,
  Link as LinkIcon,
  ChevronDown,
  MessageSquareText,
  X,
} from "lucide-react";
import { offerLinkLabel, readOfferLinks, readOfferPrompts, type OfferLink, type OfferPrompt } from "@/lib/offer-link";
import { PromptCard } from "@/components/members/OfferPromptCard";
import { OfferCloneGuide } from "@/components/members/OfferCloneGuide";
import { OfferBuilder } from "@/components/members/OfferBuilder";
import { toast } from "sonner";
import {
  useMemberOffers,
  downloadOfferFile,
  formatFileSize,
  type MemberOffer,
  type OfferFile,
} from "@/hooks/use-member-offers";
import { Button } from "@/components/ui/button";

import { EmptyState, PageHeader } from "@/components/members/PageHeader";
import { PeriodPill } from "@/components/dashboard/DashUI";
export const Route = createFileRoute("/_app/offers")({
  head: () => ({
    meta: [
      { title: "Ofertas — Nebula Members" },
      {
        name: "description",
        content: "Materiais do mentor, dicas de recriação e prompts para criar sua página e publicar no GitHub.",
      },
      { property: "og:title", content: "Ofertas — Nebula Members" },
      {
        property: "og:description",
        content: "Materiais do mentor, dicas de recriação e prompts para criar sua página e publicar no GitHub.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: OffersPage,
});

type Offer = MemberOffer;

type Tab = "materials" | "builder" | "clone";
const TAB_KEY = "nebula_offers_tab";

function OffersPage() {
  const { data: offers = [], isPending, error, refetch } = useMemberOffers();
  const [search, setSearch] = useState("");
  const [downloading, setDownloading] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("materials");
  useEffect(() => {
    const saved = localStorage.getItem(TAB_KEY) as Tab | null;
    if (saved === "materials" || saved === "builder" || saved === "clone") setTab(saved);
  }, []);
  const changeTab = (t: Tab) => { setTab(t); try { localStorage.setItem(TAB_KEY, t); } catch { /* ignore */ } };

  const q = search.trim().toLocaleLowerCase("pt-BR");
  const filtered = offers.filter((o) => `${o.title} ${o.description ?? ""}`.toLocaleLowerCase("pt-BR").includes(q));
  async function download(file: OfferFile) {
    setDownloading(file.id);
    try {
      await downloadOfferFile(file);
    } catch {
      toast.error("Não foi possível baixar o arquivo. Verifique seu acesso e tente novamente.");
    } finally {
      setDownloading(null);
    }
  }
  const tabs: { value: Tab; label: string }[] = [
    { value: "materials", label: offers.length ? `Materiais · ${offers.length}` : "Materiais" },
    { value: "builder", label: "Montar oferta" },
    { value: "clone", label: "Recriar página" },
  ];

  return (
    <div className="offers mx-auto max-w-6xl space-y-6">
      <PageHeader icon={Package} eyebrow="Materiais" title="Ofertas" subtitle="Materiais do mentor, montador de oferta e prompt para recriar páginas." />

      <div className="offers-toolbar">
        <PeriodPill options={tabs} value={tab} onChange={changeTab} label="Seção" />
        {tab === "materials" && offers.length > 0 && (
          <label className="offers-search">
            <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
            <input aria-label="Buscar ofertas" placeholder="Buscar materiais" value={search} onChange={(e) => setSearch(e.target.value)} />
            {search && <button type="button" onClick={() => setSearch("")} aria-label="Limpar busca" className="offers-clear"><X className="h-3.5 w-3.5" /></button>}
          </label>
        )}
      </div>

      <div key={tab} className="org-view">
        {tab === "builder" ? (
          <OfferBuilder />
        ) : tab === "clone" ? (
          <OfferCloneGuide offers={offers} />
        ) : isPending ? (
          <div className="grid gap-4 md:grid-cols-2" aria-hidden>
            {[0, 1, 2, 3].map((i) => <div key={i} className="h-36 animate-pulse rounded-2xl bg-foreground/[0.05]" />)}
          </div>
        ) : error ? (
          <EmptyState
            icon={Package}
            title="Não foi possível carregar as ofertas"
            text="Verifique sua conexão e tente de novo."
            action={<Button variant="outline" onClick={() => refetch()}>Tentar novamente</Button>}
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={search ? Search : Package}
            title={search ? `Nada encontrado para “${search.trim()}”` : "Nenhuma oferta disponível ainda"}
            text={search ? "Tente outro termo de busca." : "As ofertas liberadas para o seu plano aparecem aqui."}
            action={search ? <Button variant="outline" onClick={() => setSearch("")}>Limpar busca</Button> : undefined}
          />
        ) : (
          <div className="grid items-start gap-4 md:grid-cols-2">
            {filtered.map((offer) => (
              <OfferCard key={offer.id} offer={offer} downloading={downloading} onDownload={download} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function OfferCard({
  offer,
  downloading,
  onDownload,
}: {
  offer: Offer;
  downloading: string | null;
  onDownload: (file: OfferFile) => void;
}) {
  const [open, setOpen] = useState(false);
  const links: OfferLink[] = readOfferLinks(offer.links, offer.link_url);
  const prompts: OfferPrompt[] = readOfferPrompts(offer.prompts);
  const files = offer.member_offer_files;

  return (
    <article className="offer-card" data-open={open || undefined}>
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="offer-card-head">
        <span className="nb-head-icon shrink-0"><Package className="h-5 w-5" /></span>
        <span className="min-w-0 flex-1 text-left">
          <span data-sensitive className="block truncate text-base font-semibold">{offer.title}</span>
          {offer.description && !open && (
            <span data-sensitive className="mt-0.5 line-clamp-2 block text-sm text-muted-foreground">{offer.description}</span>
          )}
          <span className="mt-2 flex flex-wrap gap-1.5">
            {links.length > 0 && <span className="offer-chip"><LinkIcon className="h-3 w-3" /> {links.length} {links.length === 1 ? "link" : "links"}</span>}
            {files.length > 0 && <span className="offer-chip"><FileText className="h-3 w-3" /> {files.length} {files.length === 1 ? "arquivo" : "arquivos"}</span>}
            {prompts.length > 0 && <span className="offer-chip"><MessageSquareText className="h-3 w-3" /> {prompts.length} {prompts.length === 1 ? "prompt" : "prompts"}</span>}
          </span>
        </span>
        <ChevronDown className={`mt-1 h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200 ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div className="space-y-4 border-t border-border/60 p-5">
          {offer.description && (
            <p className="whitespace-pre-wrap break-words text-sm text-muted-foreground">
              {offer.description}
            </p>
          )}
          {links.length ? (
            <ul className="space-y-2">
              {links.map((link, i) => (
                <li
                  key={i}
                  className="offer-row"
                >
                  <LinkIcon className="h-5 w-5 shrink-0 text-primary/70" />
                  <div className="min-w-0 flex-1">
                    {link.label && (
                      <span className="mb-1 inline-block rounded-md bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
                        {link.label}
                      </span>
                    )}
                    <p data-sensitive className="truncate text-sm text-muted-foreground" title={link.url}>
                      {offerLinkLabel(link.url)}
                    </p>
                  </div>
                  <Button size="sm" variant="outline" asChild>
                    <a
                      href={link.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Abrir ${link.label || offerLinkLabel(link.url)}`}
                    >
                      <ExternalLink className="h-4 w-4" />
                      Abrir
                    </a>
                  </Button>
                </li>
              ))}
            </ul>
          ) : !files.length && prompts.length ? null : (
            <>
              <ul className="space-y-2">
                {files.map((file) => (
                  <li
                    key={file.id}
                    className="offer-row"
                  >
                    <FileText className="h-5 w-5 shrink-0 text-primary/70" />
                    <div className="min-w-0 flex-1">
                      <p data-sensitive className="truncate text-sm" title={file.name}>
                        {file.name}
                      </p>
                      <p className="text-xs text-muted-foreground">{formatFileSize(file.size)}</p>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={downloading !== null}
                      onClick={() => onDownload(file)}
                      aria-label={`Baixar ${file.name}`}
                    >
                      {downloading === file.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Download className="h-4 w-4" />
                      )}
                      Baixar
                    </Button>
                  </li>
                ))}
              </ul>
              {!files.length && (
                <p className="text-sm text-muted-foreground">
                  O mentor está preparando os arquivos desta oferta.
                </p>
              )}
            </>
          )}
          {prompts.length > 0 && (
            <div className="space-y-2">
              {prompts.map((p, i) => (
                <PromptCard key={i} title={p.title} text={p.text} index={i} />
              ))}
            </div>
          )}
        </div>
      )}
    </article>
  );
}
