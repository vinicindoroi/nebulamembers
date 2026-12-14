import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { AlertTriangle, CheckCircle2, ChevronDown, ExternalLink, Lightbulb, Megaphone, ShieldCheck, WifiOff } from "lucide-react";
import { getMetaStatus } from "@/lib/meta-status.functions";
import type { MetaStatusIssue } from "@/lib/meta-status";
import { explainMetaIssue, metaStatusHeadline, sortForMembers, type MetaIssueExplained } from "@/lib/meta-status-explain";
import { agoLabel } from "@/lib/uptime-ui";

const RELEVANCE = {
  ads: { label: "Pode afetar seus anúncios", cls: "border-warning/40 bg-warning/10 text-warning", Icon: Megaphone },
  maybe: { label: "Só se você usa este serviço", cls: "border-border bg-muted/30 text-muted-foreground", Icon: AlertTriangle },
  low: { label: "Não afeta suas campanhas", cls: "border-primary/25 bg-primary/10 text-primary", Icon: ShieldCheck },
} as const;

/** Meta services with a problem, explained in plain Portuguese. Meta's own notice stays one tap away. */
export function MetaStatusPanel() {
  const fetchStatus = useServerFn(getMetaStatus);
  const q = useQuery({ queryKey: ["meta-status"], queryFn: () => fetchStatus(), staleTime: 5 * 60_000, refetchInterval: 5 * 60_000, retry: 1 });
  const data = q.data;
  const items = sortForMembers((data?.issues ?? []).map((issue) => ({ issue, info: explainMetaIssue(issue) })));
  const head = metaStatusHeadline(items.map((i) => i.info.relevance));
  const anyAds = items.some((i) => i.info.relevance === "ads");

  return (
    <section className="nb-panel px-5 py-4 sm:px-6" aria-label="Status da Meta" aria-busy={q.isPending || undefined}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <StatusIcon state={q.isPending ? "loading" : !data ? "unknown" : data.ok ? "ok" : anyAds ? "ads" : "other"} />
          <div className="min-w-0">
            <p className="nb-eyebrow">Status da Meta</p>
            {q.isPending ? (
              <div className="mt-1 h-4 w-44 animate-pulse rounded bg-foreground/10" />
            ) : !data ? (
              <p className="text-sm font-medium">Não deu para consultar agora</p>
            ) : data.ok ? (
              <p className="text-sm font-medium">Tudo funcionando na Meta</p>
            ) : (
              <p className="text-sm font-medium">
                {head.title}
                {head.note && <span className="font-normal text-muted-foreground"> · {head.note}</span>}
              </p>
            )}
          </div>
        </div>
        <a href="https://metastatus.com/" target="_blank" rel="noreferrer" className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-xs text-muted-foreground transition-colors hover:bg-foreground/5 hover:text-foreground">
          Página oficial <ExternalLink className="h-3 w-3" />
        </a>
      </div>

      {!q.isPending && !data && (
        <p className="mt-2 text-xs text-muted-foreground">Isso não quer dizer que está tudo certo. Se algo estranho acontecer nas campanhas, confira na página oficial.</p>
      )}

      {items.length > 0 && (
        <ul className="mt-4 grid gap-3 lg:grid-cols-2 nb-stagger">
          {items.map(({ issue, info }) => (
            <IssueCard key={`${issue.orgId}-${issue.service}`} issue={issue} info={info} />
          ))}
        </ul>
      )}
    </section>
  );
}

function StatusIcon({ state }: { state: "loading" | "unknown" | "ok" | "ads" | "other" }) {
  const map = {
    loading: { Icon: ShieldCheck, cls: "bg-muted/40 text-muted-foreground animate-pulse" },
    unknown: { Icon: WifiOff, cls: "bg-muted/40 text-muted-foreground" },
    ok: { Icon: CheckCircle2, cls: "bg-primary/12 text-primary" },
    ads: { Icon: AlertTriangle, cls: "bg-warning/12 text-warning" },
    other: { Icon: ShieldCheck, cls: "bg-muted/40 text-foreground/80" },
  }[state];
  return (
    <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${map.cls}`} aria-hidden>
      <map.Icon className="h-4 w-4" />
    </span>
  );
}

function IssueCard({ issue, info }: { issue: MetaStatusIssue; info: MetaIssueExplained }) {
  const [showOriginal, setShowOriginal] = useState(false);
  const rel = RELEVANCE[info.relevance];
  const critical = issue.severity === "critical";
  const muted = info.relevance === "low";

  return (
    <li className={`nb-tile flex flex-col gap-3 p-4 ${muted ? "opacity-80" : ""}`}>
      <div className="flex items-start gap-3">
        <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${critical ? "bg-destructive" : "bg-warning"} ${muted ? "" : "animate-pulse motion-reduce:animate-none"}`} aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold leading-snug">{info.title}</p>
          <p className="text-xs text-muted-foreground">
            {info.product}
            {issue.since && <span suppressHydrationWarning> · {agoLabel(issue.since)}</span>}
          </p>
        </div>
        <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-medium ${critical ? "border-destructive/40 text-destructive" : "border-warning/40 text-warning"}`}>{issue.status}</span>
      </div>

      <div className="space-y-2 text-[13px] leading-relaxed">
        {info.happening && (
          <p><span className="text-muted-foreground">O que está acontecendo: </span>{info.happening}</p>
        )}
        <p><span className="text-muted-foreground">Pra você: </span>{info.impact}</p>
        {info.tip && (
          <p className="flex gap-2 rounded-lg bg-primary/[0.06] px-2.5 py-2 text-xs text-foreground/90">
            <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden /> {info.tip}
          </p>
        )}
      </div>

      <div className="mt-auto flex flex-wrap items-center justify-between gap-2">
        <span className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium ${rel.cls}`}>
          <rel.Icon className="h-3 w-3" aria-hidden /> {rel.label}
        </span>
        <div className="flex items-center gap-1">
          {issue.problem && (
            <button
              type="button"
              onClick={() => setShowOriginal((v) => !v)}
              aria-expanded={showOriginal}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] text-muted-foreground transition-colors hover:bg-foreground/5 hover:text-foreground"
            >
              Aviso da Meta <ChevronDown className={`h-3 w-3 transition-transform ${showOriginal ? "rotate-180" : ""}`} aria-hidden />
            </button>
          )}
          <a href={issue.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] text-muted-foreground transition-colors hover:bg-foreground/5 hover:text-foreground">
            Detalhes <ExternalLink className="h-3 w-3" aria-hidden />
          </a>
        </div>
      </div>

      {showOriginal && issue.problem && (
        <blockquote lang="en" className="border-l-2 border-border pl-3 text-xs italic leading-relaxed text-muted-foreground">
          {issue.problem}
          <span className="mt-1 block not-italic text-[10px] uppercase tracking-wider text-muted-foreground/70">Texto original, em inglês</span>
        </blockquote>
      )}
    </li>
  );
}
