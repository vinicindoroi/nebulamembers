import { useState, type FormEvent, type ReactNode } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Check, Copy, ExternalLink, Eye, EyeOff, Loader2, PlugZap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { connectOwnMetaApp } from "@/lib/meta.functions";
import { toast } from "sonner";

function Out({ href, children }: { href: string; children: ReactNode }) {
  return <a href={href} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 font-medium text-primary hover:underline">{children}<ExternalLink className="h-3 w-3" /></a>;
}
function Chip({ value }: { value: string }) {
  const [done, setDone] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(value); setDone(true); setTimeout(() => setDone(false), 1500); }
    catch { toast.error("Não foi possível copiar."); }
  };
  return <button type="button" onClick={copy} aria-label={`Copiar ${value}`} className="inline-flex items-center gap-1 rounded-md border border-border bg-background/60 px-1.5 py-0.5 font-mono text-[11px] text-foreground hover:border-primary/50">
    {value}{done ? <Check className="h-3 w-3 text-primary" /> : <Copy className="h-3 w-3 text-muted-foreground" />}
  </button>;
}
const B = ({ children }: { children: ReactNode }) => <span className="font-medium text-foreground">{children}</span>;

const STEPS: Array<{ title: string; body: ReactNode }> = [
  {
    title: "Crie o seu app na Meta",
    body: <>Abra <Out href="https://developers.facebook.com/apps/creation/">developers.facebook.com/apps</Out> e clique em <B>Criar app</B>. Dê um nome (ex.: “Meu painel”), informe seu e-mail e escolha o caso de uso <B>Criar e gerenciar anúncios com a API de Marketing</B>. Em <B>Empresa</B>, selecione o portfólio empresarial (BM) dono das suas contas de anúncio e conclua. O app pode ficar em modo de desenvolvimento: não precisa publicar nem pedir análise.</>,
  },
  {
    title: "Ative as permissões de anúncios no app",
    body: <>No painel do app, abra <B>Casos de uso</B>, clique em <B>Personalizar</B> no caso de uso de anúncios e ative <Chip value="ads_read" />, <Chip value="ads_management" /> e <Chip value="business_management" />. Sem isso, a Meta mostra “Nenhuma permissão disponível” na hora de gerar o token.</>,
  },
  {
    title: "Copie o ID e a chave secreta do app",
    body: <>Ainda no app, vá em <B>Configurações do app → Básico</B>. Copie o <B>ID do Aplicativo</B> e, em <B>Chave Secreta do Aplicativo</B>, clique em <B>Mostrar</B> e copie também.</>,
  },
  {
    title: "Crie um usuário do sistema",
    body: <>Abra as <Out href="https://business.facebook.com/settings/system-users">Configurações do negócio → Usuários → Usuários do sistema</Out>, clique em <B>Adicionar</B>, dê um nome (ex.: “Painel Nebula”) e crie. Você precisa ser administrador do portfólio empresarial. Sem análise do app, a Meta permite só 1 usuário do sistema comum por portfólio: se já existir um, use ele. É ele que representa o painel, sem depender do seu login pessoal. Confira também em <B>Contas → Apps</B> se o seu app aparece; se não, use <B>Adicionar → Conectar um ID de app</B>.</>,
  },
  {
    title: "Libere o app e as contas de anúncio para ele",
    body: <>Com o usuário do sistema selecionado, clique em <B>Atribuir ativos</B>. Em <B>Apps</B>, marque o app que você criou com controle total. Em <B>Contas de anúncios</B>, marque as contas que quer ver aqui com <B>Gerenciar campanhas</B> (ou só visualizar, se não for editar por aqui).</>,
  },
  {
    title: "Gere o token",
    body: <>Ainda no usuário do sistema, clique em <B>Gerar token</B>, escolha o seu app, validade <B>Nunca</B> e marque <Chip value="ads_read" /> <Chip value="ads_management" /> <Chip value="business_management" />. Clique em <B>Gerar token</B> e copie: a Meta só mostra esse texto uma vez. Se aparecer “Nenhuma permissão disponível”, revise os passos 2 e 5.</>,
  },
  {
    title: "Cole os três dados abaixo e conecte",
    body: <>Suas contas de anúncio aparecem logo depois, e as campanhas entram no Dashboard.</>,
  },
];

export function MetaOwnAppGuide({ userId, onConnected }: { userId: string | undefined; onConnected?: () => void }) {
  const qc = useQueryClient();
  const connectFn = useServerFn(connectOwnMetaApp);
  const [appId, setAppId] = useState("");
  const [appSecret, setAppSecret] = useState("");
  const [token, setToken] = useState("");
  const [show, setShow] = useState(false);
  const connect = useMutation({
    mutationFn: () => connectFn({ data: { appId, appSecret, token } }),
    onSuccess: async (result) => {
      setAppSecret(""); setToken("");
      await qc.invalidateQueries({ queryKey: ["meta", userId] });
      toast.success(result.canManage ? `App conectado: ${result.name}` : `App conectado em modo leitura: ${result.name}`, {
        description: result.replacedLegacy ? "Sua conexão antiga com o Facebook foi substituída por este app." : undefined,
      });
      onConnected?.();
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Não foi possível conectar o app."),
  });
  const submit = (event: FormEvent) => { event.preventDefault(); if (!connect.isPending) connect.mutate(); };
  const ready = appId.trim() && appSecret.trim() && token.trim();

  return <div className="space-y-5">
    <ol className="space-y-4">
      {STEPS.map((step, index) => <li key={step.title} className="grid grid-cols-[auto_minmax(0,1fr)] gap-3">
        <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-primary/40 text-xs font-semibold tabular-nums text-primary">{index + 1}</span>
        <div className="min-w-0">
          <p className="text-sm font-medium">{step.title}</p>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{step.body}</p>
        </div>
      </li>)}
    </ol>

    <form onSubmit={submit} className="space-y-3 border-t border-border/60 pt-4" autoComplete="off">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="meta-app-id" className="text-xs">ID do app</Label>
          <Input id="meta-app-id" inputMode="numeric" placeholder="Ex.: 1234567890123456" value={appId} onChange={(e) => setAppId(e.target.value)} autoComplete="off" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="meta-app-secret" className="text-xs">Chave secreta do app</Label>
          <Input id="meta-app-secret" type={show ? "text" : "password"} placeholder="32 letras e números" value={appSecret} onChange={(e) => setAppSecret(e.target.value)} autoComplete="off" data-1p-ignore data-lpignore="true" data-bwignore spellCheck={false} />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="meta-app-token" className="text-xs">Token gerado no passo 6</Label>
        <Input id="meta-app-token" type={show ? "text" : "password"} placeholder="Começa com EAA…" value={token} onChange={(e) => setToken(e.target.value)} autoComplete="off" data-1p-ignore data-lpignore="true" data-bwignore spellCheck={false} />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button type="button" onClick={() => setShow((v) => !v)} className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground">
          {show ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}{show ? "Ocultar dados" : "Mostrar dados"}
        </button>
        <Button type="submit" size="sm" disabled={!ready || connect.isPending}>
          {connect.isPending ? <Loader2 className="animate-spin" /> : <PlugZap />}{connect.isPending ? "Conferindo na Meta…" : "Conectar meu app"}
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">Sem análise da Meta, o app tem um limite de consultas por conta de anúncio. Se aparecer “A Meta limitou as consultas”, espere uns minutos: os dados voltam sozinhos. Evite sincronizar várias vezes seguidas e regras automáticas muito frequentes em muitas contas.</p>
      <p className="text-xs text-muted-foreground">A chave e o token ficam guardados criptografados e nunca voltam a aparecer na tela. Para cancelar o acesso a qualquer momento, desconecte aqui ou apague o token no Gerenciador de Negócios.</p>
    </form>
  </div>;
}
