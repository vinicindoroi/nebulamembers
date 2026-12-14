import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { AlertTriangle, CheckCircle2, ExternalLink, Loader2 } from "lucide-react";
import { getMetaStatus } from "@/lib/meta-status.functions";
import { agoLabel } from "@/lib/uptime-ui";

/** Compact block: "Tudo ok" or the list of Meta services with a problem and what the problem is. */
export function MetaStatusPanel() {
  const fetchStatus = useServerFn(getMetaStatus);
  const q = useQuery({ queryKey: ["meta-status"], queryFn: () => fetchStatus(), staleTime: 5 * 60_000, refetchInterval: 5 * 60_000, retry: 1 });
  const data = q.data;
  const issues = data?.issues ?? [];
  const link = (
    <a href="https://metastatus.com/" target="_blank" rel="noreferrer" className="inline-flex shrink-0 items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
      metastatus.com <ExternalLink className="h-3 w-3" />
    </a>
  );

  return (
    <section className="nb-panel px-5 py-4 sm:px-6" aria-label="Meta Status">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
          <p className="nb-eyebrow">Meta Status</p>
          {q.isPending ? (
            <span className="inline-flex items-center gap-1.5 text-sm text-muted-foreground"><Loader2 className="h-3.5 w-3.5 animate-spin" /> Consultando…</span>
          ) : !data ? (
            <span className="text-sm text-muted-foreground">Não foi possível consultar agora.</span>
          ) : data.ok ? (
            <span className="inline-flex items-center gap-1.5 text-sm font-medium"><CheckCircle2 className="h-4 w-4 text-primary" /> Tudo ok</span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-sm font-medium"><AlertTriangle className="h-4 w-4 text-warning" /> {issues.length} {issues.length === 1 ? "serviço com problema" : "serviços com problema"}</span>
          )}
        </div>
        {link}
      </div>

      {issues.length > 0 && (
        <ul className="mt-3 grid gap-2 lg:grid-cols-2">
          {issues.map((i) => (
            <li key={`${i.product}-${i.service}`} className="nb-tile p-3">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className={`h-2 w-2 shrink-0 rounded-full ${i.severity === "critical" ? "bg-destructive" : "bg-warning"}`} aria-hidden />
                <a href={i.url} target="_blank" rel="noreferrer" className="min-w-0 text-sm font-medium hover:underline">{i.product} · {i.service}</a>
                <span className={`rounded-full border px-2 py-0.5 text-xs ${i.severity === "critical" ? "border-destructive/40 text-destructive" : "border-warning/40 text-warning"}`}>{i.status}</span>
                {i.since && <span suppressHydrationWarning className="text-xs text-muted-foreground">{agoLabel(i.since)}</span>}
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{i.problem ?? "A Meta ainda não publicou detalhes sobre este problema."}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
