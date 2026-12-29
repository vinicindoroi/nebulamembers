import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { AlertCircle, CheckCircle2, ChevronDown, Facebook, Loader2, RefreshCw, Unlink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { useMetaConnection } from "@/hooks/use-meta-connection";
import { MetaOwnAppGuide } from "./MetaOwnAppGuide";
import { disconnectMeta, setMetaAccountsEnabled } from "@/lib/meta.functions";
import { daysUntilExpiry } from "@/lib/meta/core";
import { toast } from "sonner";

const STATUS: Record<number, { label: string; className: string }> = {
  1: { label: "Ativa", className: "border-primary/40 text-primary" },
  2: { label: "Desativada", className: "text-muted-foreground" },
  3: { label: "Não paga", className: "border-destructive/40 text-destructive" },
  7: { label: "Em análise", className: "text-muted-foreground" },
  8: { label: "Pgto pendente", className: "border-destructive/40 text-destructive" },
  9: { label: "Período graça", className: "text-muted-foreground" },
  100: { label: "Encerrando", className: "border-destructive/40 text-destructive" },
  101: { label: "Encerrada", className: "border-destructive/40 text-destructive" },
};

export function MetaConnectCard() {
  const { connection, connect, busy, userId } = useMetaConnection();
  const qc = useQueryClient();
  const { confirm, dialog } = useConfirm();
  const disconnectFn = useServerFn(disconnectMeta);
  const toggleFn = useServerFn(setMetaAccountsEnabled);
  const key = ["meta", userId, "connection"];
  const data = connection.data;
  const profiles = data?.profiles ?? [];
  // Connected by a group peer: this member sees it but cannot change it.
  const shared = !!data?.shared;
  // The guide starts open until the first app is connected; afterwards the member opens it on demand.
  const [guideChoice, setGuideChoice] = useState<boolean | null>(null);
  const guideOpen = guideChoice ?? (!!data && profiles.length === 0);
  const sharedNote = `Compartilhada pelo seu grupo${data?.ownerName ? ` · conectada por ${data.ownerName}` : ""}`;

  const disconnect = useMutation({
    mutationFn: (connectionId: string) => disconnectFn({ data: { connectionId } }),
    onSuccess: async () => { qc.removeQueries({ queryKey: ["meta", userId, "campaigns"] }); await qc.invalidateQueries({ queryKey: key }); toast.success("Perfil desconectado"); },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Não foi possível desconectar."),
  });
  const toggle = useMutation({
    mutationFn: (v: { accountIds: string[]; enabled: boolean }) => toggleFn({ data: v }),
    onMutate: async ({ accountIds, enabled }) => {
      await qc.cancelQueries({ queryKey: key });
      const prev = qc.getQueryData<typeof data>(key);
      if (prev) qc.setQueryData(key, { ...prev, profiles: prev.profiles.map((p) => ({ ...p, accounts: p.accounts.map((a) => accountIds.includes(a.id) ? { ...a, enabled } : a) })) });
      return { prev };
    },
    onError: (e, _v, ctx) => { if (ctx?.prev) qc.setQueryData(key, ctx.prev); toast.error(e instanceof Error ? e.message : "Falha ao atualizar"); },
    onSuccess: (_d, { enabled }) => toast.success(enabled ? "Conta(s) ativada(s)" : "Conta(s) desativada(s)"),
    onSettled: () => qc.invalidateQueries({ queryKey: ["meta", userId] }),
  });
  const remove = async (id: string, name: string) => {
    if (await confirm({ title: `Desconectar ${name}?`, description: "A autorização desse perfil será apagada e as contas dele deixarão de aparecer.", confirmLabel: "Desconectar", variant: "destructive" })) disconnect.mutate(id);
  };

  return <div className="space-y-4">
    <div className="rounded-xl border border-border bg-card/60 p-4">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium">Conectar seu app Meta</p>
          <p className="text-xs text-muted-foreground">{connection.isPending ? "Consultando conexões…" : connection.isError ? "Não foi possível consultar suas conexões." : !data?.configured ? "Aguardando ativação pela administração." : shared ? `${sharedNote} · só quem conectou pode desconectar` : profiles.length ? `${profiles.length} conex${profiles.length === 1 ? "ão ativa" : "ões ativas"} · suas campanhas aparecem no Dashboard` : "Crie seu próprio app na Meta e veja suas campanhas no Dashboard. Leva uns 10 a 15 minutos."}</p>
        </div>
        {connection.isError ? <Button variant="outline" size="sm" onClick={() => connection.refetch()}>Tentar novamente</Button> :
          <Button size="sm" variant={profiles.length ? "outline" : "ghost"} disabled={!data?.configured} aria-expanded={guideOpen} onClick={() => setGuideChoice(!guideOpen)}>
            {shared ? "Conectar meu app" : profiles.length ? "Conectar outro app" : "Passo a passo"}<ChevronDown className={`transition-transform ${guideOpen ? "rotate-180" : ""}`} />
          </Button>}
      </div>
      {guideOpen && data?.configured && <div className="mt-4 border-t border-border/60 pt-4">
        <MetaOwnAppGuide userId={userId} onConnected={() => setGuideChoice(false)} />
        {data.nebulaLogin && <p className="mt-4 text-xs text-muted-foreground">Alternativa: <button type="button" onClick={connect} disabled={busy} className="inline-flex items-center gap-1 font-medium text-foreground hover:underline disabled:opacity-60">{busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <Facebook className="h-3 w-3" />}entrar com o Facebook pelo app da Nebula</button> (em análise na Meta, pode não estar liberado para o seu perfil).</p>}
      </div>}
    </div>

    {profiles.map((p) => {
      const enabledCount = p.accounts.filter((a) => a.enabled).length;
      return <div key={p.id} className="rounded-xl border border-border bg-card/60 p-4">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-sm font-medium"><CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-primary" /><span data-sensitive className="truncate">{p.name}</span>{shared && <Badge variant="outline" className="shrink-0 text-xs text-muted-foreground">Do grupo</Badge>}{!p.canManage && <Badge variant="outline" className="shrink-0 text-xs text-muted-foreground">Somente leitura</Badge>}</div>
            <p className="mt-0.5 text-xs text-muted-foreground">{p.ownApp ? `App próprio${p.appId ? ` ${p.appId}` : ""} · ` : "App da Nebula · "}{p.expiresAt ? `acesso válido até ${new Date(p.expiresAt).toLocaleDateString("pt-BR")}` : "acesso sem data de validade"}</p>
            {(() => {
              // Tokens set to "60 dias" are not renewed automatically: warn a week ahead so automations don't stop silently.
              const days = p.reconnect ? null : daysUntilExpiry(p.expiresAt);
              return days !== null && days <= 7 ? <p className="mt-1.5 flex items-start gap-1.5 text-xs text-warning"><AlertCircle className="mt-0.5 h-3 w-3 shrink-0" />{days <= 0 ? "O acesso vence hoje." : `O acesso vence em ${days} dia${days === 1 ? "" : "s"}.`} {p.ownApp ? "Gere um token novo com validade Nunca (passo 6) e conecte de novo." : "Conecte de novo para renovar."} Sem isso, campanhas e regras automáticas param.</p> : null;
            })()}
            {p.error && <p className="mt-1.5 flex items-start gap-1.5 text-xs text-warning"><AlertCircle className="mt-0.5 h-3 w-3 shrink-0" />{p.error}</p>}
            {p.reconnect && <p className="mt-1.5 flex items-start gap-1.5 text-xs text-destructive"><AlertCircle className="mt-0.5 h-3 w-3 shrink-0" />{p.ownApp ? "O token expirou ou foi apagado na Meta. Gere um novo (passo 6) e conecte de novo." : "Autorização expirada. Conecte de novo pelo seu app próprio."}</p>}
          </div>
          <div className="flex shrink-0 gap-2">
            <Button size="sm" variant="outline" disabled={connection.isFetching} onClick={() => connection.refetch()}><RefreshCw className={connection.isFetching ? "animate-spin" : ""} /> Sincronizar</Button>
            {!shared && <Button size="sm" variant="ghost" disabled={disconnect.isPending} onClick={() => remove(p.id, p.name)}><Unlink /> Desconectar</Button>}
          </div>
        </div>
        <div className="mt-3 border-t border-border/60 pt-3">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs uppercase tracking-wide text-muted-foreground">Contas de anúncio {p.accounts.length > 0 && `· ${enabledCount}/${p.accounts.length} ativas`}</span>
            {p.accounts.length > 0 && !shared && <div className="flex gap-2">
              <Button size="sm" variant="ghost" className="h-7 text-xs" disabled={toggle.isPending || enabledCount === p.accounts.length} onClick={() => toggle.mutate({ accountIds: p.accounts.map((a) => a.id), enabled: true })}>Ativar todas</Button>
              <Button size="sm" variant="ghost" className="h-7 text-xs" disabled={toggle.isPending || enabledCount === 0} onClick={() => toggle.mutate({ accountIds: p.accounts.map((a) => a.id), enabled: false })}>Desativar todas</Button>
            </div>}
          </div>
          {p.accounts.length === 0 ? <div className="rounded-md border border-dashed border-border bg-background/40 p-4 text-center text-xs text-muted-foreground">Nenhuma conta de anúncio encontrada. {p.ownApp ? "Atribua as contas de anúncio ao usuário do sistema (passo 5) e clique em " : "Clique em "}<span className="font-medium text-foreground">Sincronizar</span>.</div> :
            <ul className="space-y-1.5">{p.accounts.map((a) => { const st = STATUS[a.account_status ?? 0] ?? { label: "—", className: "text-muted-foreground" }; return <li key={a.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 text-xs">
              <div data-sensitive className="min-w-0 truncate"><span className={`font-medium ${a.enabled ? "" : "text-muted-foreground"}`}>{a.name}</span><span className="ml-2 text-muted-foreground">{a.id.replace("act_", "")}</span></div>
              <div className="flex shrink-0 items-center gap-2">
                <Badge variant="outline" className={`text-xs ${st.className}`}>{st.label}</Badge>
                <Badge variant="outline" className="text-xs">{a.currency}</Badge>
                <Switch aria-label={`Ativar ${a.name}`} checked={a.enabled} disabled={toggle.isPending || shared} onCheckedChange={(c) => toggle.mutate({ accountIds: [a.id], enabled: c })} />
              </div>
            </li>; })}</ul>}
          {p.partial && <p className="mt-2 text-xs text-muted-foreground">Algumas contas não puderam ser carregadas agora.</p>}
        </div>
      </div>;
    })}
    {dialog}
  </div>;
}
