import { useState } from "react";
import JSZip from "jszip";
import {
  Wand2,
  Download,
  ShieldCheck,
  Loader2,
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  Globe,
  KeyRound,
  Activity,
  CheckCircle2,
  HelpCircle,
  Rocket,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type OfferKey = "grok-reviews" | "spot-offer";
type Step = 1 | 2 | 3;

const OFFER_TEMPLATES: Record<
  OfferKey,
  {
    id: OfferKey;
    name: string;
    subtitle: string;
    zipPaths: string[];
    outputName: string;
    up1Path: string;
    up2Path: string;
  }
> = {
  "grok-reviews": {
    id: "grok-reviews",
    name: "Grok Reviews",
    subtitle: "Funil completo com VSLs, Upsells e rastreamento",
    zipPaths: ["/templates/grok-reviews-core.zip", "/templates/grok-reviews-media.zip"],
    outputName: "grok-reviews-pronto.zip",
    up1Path: "/up1/index.html",
    up2Path: "/up2/index.html",
  },
  "spot-offer": {
    id: "spot-offer",
    name: "Spot Rewards",
    subtitle: "Quiz interativo, VSL, Checkout, Upsells e WebApp",
    zipPaths: ["/templates/spot-offer.zip"],
    outputName: "spot-rewards-pronto.zip",
    up1Path: "/sp/up1/index.html",
    up2Path: "/sp/up2/index.html",
  },
};

function cleanUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, "");
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

function extractHost(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return url.replace(/^https?:\/\//i, "").split("/")[0] || "";
  }
}

export function OfferBuilder() {
  const [step, setStep] = useState<Step>(1);
  const [selectedOffer, setSelectedOffer] = useState<OfferKey>("grok-reviews");
  const [includeWorker, setIncludeWorker] = useState(true);
  const [showApiTokens, setShowApiTokens] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [lastGenerated, setLastGenerated] = useState<string | null>(null);

  // Passo 1 - Domínios
  const [funnelUrl, setFunnelUrl] = useState("");
  const [checkoutUrl, setCheckoutUrl] = useState("");

  // Passo 2 - Pixels
  const [metaPixelId, setMetaPixelId] = useState("");
  const [tiktokPixelId, setTiktokPixelId] = useState("");
  const [metaCapiToken, setMetaCapiToken] = useState("");
  const [tiktokAccessToken, setTiktokAccessToken] = useState("");

  // Passo 3 - Stripe & Extras
  const [stripePk, setStripePk] = useState("");
  const [stripeSk, setStripeSk] = useState("");
  const [supportEmail, setSupportEmail] = useState("");
  const [resendApiKey, setResendApiKey] = useState("");
  const [clarityId, setClarityId] = useState("");
  const [utmifyToken, setUtmifyToken] = useState("");
  const [tracklyWorkspaceId, setTracklyWorkspaceId] = useState("");
  const [tracklyFunnelId, setTracklyFunnelId] = useState("");
  const [trackingEndpoint, setTrackingEndpoint] = useState("");
  const [safeBrand, setSafeBrand] = useState("Digital Course Hub");
  const [membersUrl, setMembersUrl] = useState("");

  function goToStep(next: Step) {
    if (next > 1) {
      if (!cleanUrl(funnelUrl) || !cleanUrl(checkoutUrl)) {
        toast.error("Preencha o Domínio do Funil e o Domínio do Checkout antes de avançar.");
        return;
      }
    }
    setStep(next);
  }

  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();

    const normalizedFunnel = cleanUrl(funnelUrl);
    const normalizedCheckout = cleanUrl(checkoutUrl);

    if (!normalizedFunnel || !normalizedCheckout) {
      toast.error("Volte ao Passo 1 e preencha os seus domínios.");
      setStep(1);
      return;
    }

    const template = OFFER_TEMPLATES[selectedOffer];
    const funnelHost = extractHost(normalizedFunnel);
    const checkoutHost = extractHost(normalizedCheckout);
    const cleanBrandSlug =
      safeBrand
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "") || "digital-course-hub";

    const replacements: Record<string, string> = {
      "{{FUNNEL_URL}}": normalizedFunnel,
      "{{FUNNEL_HOST}}": funnelHost,
      "{{CHECKOUT_URL}}": normalizedCheckout,
      "{{CHECKOUT_HOST}}": checkoutHost,
      "{{META_PIXEL_ID}}": metaPixelId.trim() || "SEU_META_PIXEL_ID",
      "{{META_CAPI_TOKEN}}": metaCapiToken.trim() || "",
      "{{TIKTOK_PIXEL_ID}}": tiktokPixelId.trim() || "SEU_TIKTOK_PIXEL_ID",
      "{{TIKTOK_ACCESS_TOKEN}}": tiktokAccessToken.trim() || "",
      "{{STRIPE_PK}}": stripePk.trim() || "pk_live_SUA_CHAVE_PUBLICA_STRIPE",
      "{{STRIPE_SK}}": stripeSk.trim() || "sk_live_SUA_CHAVE_SECRETA_STRIPE",
      "{{RESEND_API_KEY}}": resendApiKey.trim() || "",
      "{{SUPPORT_EMAIL}}": supportEmail.trim() || `suporte@${funnelHost}`,
      "{{SUPPORT_URL}}": normalizedCheckout,
      "{{SUPPORT_SECRET}}": "alterar_secret_suporte",
      "{{CLARITY_ID}}": clarityId.trim() || "",
      "{{UTMIFY_TOKEN}}": utmifyToken.trim() || "",
      "{{TRACKLY_WORKSPACE_ID}}": tracklyWorkspaceId.trim() || "SEU_WORKSPACE_ID",
      "{{TRACKLY_FUNNEL_ID}}": tracklyFunnelId.trim() || "SEU_FUNIL_ID",
      "{{TRACKING_ENDPOINT}}": trackingEndpoint.trim() || `${normalizedCheckout}/api/event`,
      "{{SAFE_BRAND}}": safeBrand.trim() || "Digital Course Hub",
      "{{SAFE_BRAND_SLUG}}": cleanBrandSlug,
      "{{MEMBERS_URL}}": cleanUrl(membersUrl) || `${normalizedFunnel}/access`,
      "{{UP1_URL}}": `${normalizedFunnel}${template.up1Path}`,
      "{{UP2_URL}}": `${normalizedFunnel}${template.up2Path}`,
    };

    const applyReplacements = (text: string) => {
      let out = text;
      for (const [token, value] of Object.entries(replacements)) {
        out = out.split(token).join(value);
      }
      return out;
    };

    setGenerating(true);
    try {
      const zip = new JSZip();
      for (const path of template.zipPaths) {
        const res = await fetch(path);
        if (!res.ok) throw new Error(`Falha ao baixar o template base (${path}).`);
        const arrayBuf = await res.arrayBuffer();
        await zip.loadAsync(arrayBuf);
      }

      const textExtRegex = /\.(html|js|mjs|ts|tsx|json|md|css|txt|toml)$/i;
      const entries = Object.keys(zip.files);

      for (const fileName of entries) {
        const fileObj = zip.files[fileName];
        if (fileObj.dir || !textExtRegex.test(fileName)) continue;
        const original = await fileObj.async("string");
        const updated = applyReplacements(original);
        if (updated !== original) {
          zip.file(fileName, updated);
        }
      }

      if (includeWorker) {
        const workerRes = await fetch("/templates/worker-checkout.js");
        if (workerRes.ok) {
          const workerRaw = await workerRes.text();
          const workerConfigured = applyReplacements(workerRaw);
          zip.file("CHECKOUT_WORKER/worker-checkout.js", workerConfigured);
        }
      }

      const outputBlob = await zip.generateAsync({
        type: "blob",
        compression: "DEFLATE",
        compressionOptions: { level: 6 },
      });

      const downloadUrl = URL.createObjectURL(outputBlob);
      const a = document.createElement("a");
      a.href = downloadUrl;
      a.download = template.outputName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(downloadUrl), 4000);

      setLastGenerated(template.outputName);
      toast.success("Pacote pronto baixado! Siga o guia rápido abaixo para publicar.");
    } catch (err: any) {
      console.error(err);
      toast.error(err?.message || "Erro ao gerar o pacote da oferta.");
    } finally {
      setGenerating(false);
    }
  }

  const stepsInfo = [
    { num: 1 as Step, label: "1. Oferta e Links", icon: Globe },
    { num: 2 as Step, label: "2. Seus Pixels", icon: Activity },
    { num: 3 as Step, label: "3. Stripe e Download", icon: KeyRound },
  ];

  return (
    <section className="overflow-hidden rounded-xl border border-glass-border bg-glass backdrop-blur-xl">
      {/* Cabeçalho */}
      <div className="border-b border-border/60 bg-primary/5 px-6 py-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/15 text-primary">
              <Wand2 className="h-5 w-5" />
            </div>
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-primary">
                Montador Guiado
              </span>
              <h2 className="text-lg font-bold tracking-tight">
                Configure e Baixe Sua Oferta em 3 Passos
              </h2>
            </div>
          </div>
          <div className="flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-400">
            <ShieldCheck className="h-3.5 w-3.5" />
            100% seguro no navegador — suas chaves nunca são salvas
          </div>
        </div>

        {/* Barra de etapas clicável */}
        <div className="mt-5 grid grid-cols-3 gap-2">
          {stepsInfo.map((s) => {
            const Icon = s.icon;
            const active = step === s.num;
            const done = step > s.num;
            return (
              <button
                key={s.num}
                type="button"
                onClick={() => goToStep(s.num)}
                className={`flex items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-xs font-semibold transition-all sm:text-sm ${
                  active
                    ? "border-primary bg-primary/15 text-primary shadow-sm"
                    : done
                      ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-400"
                      : "border-border/60 bg-background/30 text-muted-foreground hover:border-primary/40"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{s.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <form onSubmit={handleGenerate} className="space-y-6 p-6">
        {/* PASSO 1: OFERTA E DOMÍNIOS */}
        {step === 1 && (
          <div className="space-y-6">
            <div className="space-y-2.5">
              <Label className="text-sm font-semibold">Qual oferta você quer subir agora?</Label>
              <div className="grid gap-3 sm:grid-cols-2">
                {(Object.keys(OFFER_TEMPLATES) as OfferKey[]).map((key) => {
                  const item = OFFER_TEMPLATES[key];
                  const active = selectedOffer === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setSelectedOffer(key)}
                      className={`flex flex-col items-start rounded-lg border p-4 text-left transition-all ${
                        active
                          ? "border-primary bg-primary/10 shadow-sm"
                          : "border-border/70 bg-background/40 hover:border-primary/40"
                      }`}
                    >
                      <div className="flex w-full items-center justify-between">
                        <span className="font-semibold">{item.name}</span>
                        {active && <CheckCircle2 className="h-4 w-4 text-primary" />}
                      </div>
                      <span className="mt-1 text-xs text-muted-foreground">{item.subtitle}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-muted-foreground">
              <strong className="text-amber-300">Como funciona:</strong> Digite abaixo os
              domínios que você já comprou e vai conectar na sua{" "}
              <strong className="text-foreground">Cloudflare / hospedagem</strong>. Este gerador
              configura os links <em>por dentro do código</em> para tudo conversar entre si — depois
              de baixar o <code>.zip</code>, você só precisa subir os arquivos e apontar esses
              mesmos domínios lá na sua Cloudflare.
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="ob-funnel-url" className="font-semibold">
                  Seu Site Principal (Funil) *
                </Label>
                <Input
                  id="ob-funnel-url"
                  required
                  placeholder="https://meusite.com"
                  value={funnelUrl}
                  onChange={(e) => setFunnelUrl(e.target.value)}
                />
                <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
                  <HelpCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary/70" />
                  Onde o cliente cai ao clicar no anúncio (Quiz e VSL).
                </p>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="ob-checkout-url" className="font-semibold">
                  Seu Domínio de Checkout *
                </Label>
                <Input
                  id="ob-checkout-url"
                  required
                  placeholder="https://pay.meusite.com"
                  value={checkoutUrl}
                  onChange={(e) => setCheckoutUrl(e.target.value)}
                />
                <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
                  <HelpCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary/70" />
                  Subdomínio onde o Worker da Stripe vai processar o cartão.
                </p>
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <Button type="button" onClick={() => goToStep(2)} className="gap-2">
                Próximo: Configurar Pixels
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}

        {/* PASSO 2: PIXELS */}
        {step === 2 && (
          <div className="space-y-5">
            <div className="rounded-lg border border-primary/20 bg-primary/5 p-3.5 text-xs text-muted-foreground">
              <strong className="text-foreground">Dica rápida:</strong> Se você só roda tráfego no
              Facebook/Meta, pode deixar o TikTok em branco (e vice-versa). Você encontra o ID no
              Gerenciador de Eventos da sua conta de anúncios.
            </div>

            <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-muted-foreground">
              <strong className="text-amber-300">Como funciona:</strong> Digite abaixo os
              domínios que você já comprou e vai conectar na sua{" "}
              <strong className="text-foreground">Cloudflare / hospedagem</strong>. Este gerador
              configura os links <em>por dentro do código</em> para tudo conversar entre si — depois
              de baixar o <code>.zip</code>, você só precisa subir os arquivos e apontar esses
              mesmos domínios lá na sua Cloudflare.
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="ob-meta-pixel" className="font-semibold">
                  Meta Pixel ID (Facebook / Instagram)
                </Label>
                <Input
                  id="ob-meta-pixel"
                  placeholder="Ex: 123456789012345"
                  value={metaPixelId}
                  onChange={(e) => setMetaPixelId(e.target.value)}
                />
                <p className="text-xs text-muted-foreground">
                  Fica em: Gerenciador de Eventos → Configurações → Identificação do conjunto.
                </p>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="ob-tt-pixel" className="font-semibold">
                  TikTok Pixel ID
                </Label>
                <Input
                  id="ob-tt-pixel"
                  placeholder="Ex: DBFOK0RC..."
                  value={tiktokPixelId}
                  onChange={(e) => setTiktokPixelId(e.target.value)}
                />
                <p className="text-xs text-muted-foreground">
                  Fica em: TikTok Ads → Ativos → Eventos → Web Events.
                </p>
              </div>
            </div>

            <div>
              <button
                type="button"
                onClick={() => setShowApiTokens((v) => !v)}
                className="flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
              >
                <ChevronDown
                  className={`h-4 w-4 transition-transform ${showApiTokens ? "rotate-180" : ""}`}
                />
                {showApiTokens
                  ? "Ocultar Tokens de API de Conversão (CAPI)"
                  : "Tenho Tokens de API de Conversão (CAPI / Events API) — Opcional"}
              </button>

              {showApiTokens && (
                <div className="mt-3 grid gap-4 rounded-lg border border-border/60 bg-background/30 p-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="ob-meta-token">Meta CAPI Access Token</Label>
                    <Input
                      id="ob-meta-token"
                      placeholder="EAA..."
                      value={metaCapiToken}
                      onChange={(e) => setMetaCapiToken(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="ob-tt-token">TikTok Events API Token</Label>
                    <Input
                      id="ob-tt-token"
                      placeholder="Token do TikTok"
                      value={tiktokAccessToken}
                      onChange={(e) => setTiktokAccessToken(e.target.value)}
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="flex justify-between pt-2">
              <Button type="button" variant="outline" onClick={() => setStep(1)} className="gap-2">
                <ChevronLeft className="h-4 w-4" />
                Voltar
              </Button>
              <Button type="button" onClick={() => goToStep(3)} className="gap-2">
                Próximo: Stripe e Download
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}

        {/* PASSO 3: STRIPE & DOWNLOAD */}
        {step === 3 && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-primary/20 bg-primary/5 p-3.5 text-xs text-muted-foreground">
              <span>
                <strong className="text-foreground">Onde pegar na Stripe:</strong> Acesse{" "}
                <em>Desenvolvedores → Chaves de API</em> e copie a chave publicável (
                <code>pk_live_</code>) e a secreta (<code>sk_live_</code>).
              </span>
              <label className="flex cursor-pointer items-center gap-2 font-medium text-foreground">
                <input
                  type="checkbox"
                  checked={includeWorker}
                  onChange={(e) => setIncludeWorker(e.target.checked)}
                  className="h-4 w-4 rounded border-border accent-primary"
                />
                Incluir arquivo do Checkout (Worker)
              </label>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="ob-stripe-pk" className="font-semibold">
                  Chave Publicável Stripe (pk_live_...)
                </Label>
                <Input
                  id="ob-stripe-pk"
                  placeholder="pk_live_..."
                  value={stripePk}
                  onChange={(e) => setStripePk(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="ob-stripe-sk" className="font-semibold">
                  Chave Secreta Stripe (sk_live_...)
                </Label>
                <Input
                  id="ob-stripe-sk"
                  type="password"
                  placeholder="sk_live_..."
                  value={stripeSk}
                  onChange={(e) => setStripeSk(e.target.value)}
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="ob-support-email" className="font-semibold">
                  Seu E-mail de Suporte (exibido no rodapé e recibos)
                </Label>
                <Input
                  id="ob-support-email"
                  type="email"
                  placeholder="suporte@meusite.com"
                  value={supportEmail}
                  onChange={(e) => setSupportEmail(e.target.value)}
                />
              </div>
            </div>

            <div>
              <button
                type="button"
                onClick={() => setShowAdvanced((v) => !v)}
                className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
              >
                <ChevronDown
                  className={`h-4 w-4 transition-transform ${showAdvanced ? "rotate-180" : ""}`}
                />
                Configurações Opcionais (Resend, UTMify, Trackly, Clarity, Safe Page)
              </button>

              {showAdvanced && (
                <div className="mt-3 grid gap-4 rounded-lg border border-border/60 bg-background/30 p-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="ob-resend-key">Resend API Key (E-mails de Reembolso)</Label>
                    <Input
                      id="ob-resend-key"
                      type="password"
                      placeholder="re_..."
                      value={resendApiKey}
                      onChange={(e) => setResendApiKey(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="ob-utmify">UTMify API Token</Label>
                    <Input
                      id="ob-utmify"
                      placeholder="Token da UTMify"
                      value={utmifyToken}
                      onChange={(e) => setUtmifyToken(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="ob-clarity">Microsoft Clarity ID</Label>
                    <Input
                      id="ob-clarity"
                      placeholder="Ex: yft2re9p41"
                      value={clarityId}
                      onChange={(e) => setClarityId(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="ob-safe-brand">Nome da Marca Safe Page (Cloaker)</Label>
                    <Input
                      id="ob-safe-brand"
                      placeholder="Digital Course Hub"
                      value={safeBrand}
                      onChange={(e) => setSafeBrand(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="ob-trackly-w">Trackly Workspace ID</Label>
                    <Input
                      id="ob-trackly-w"
                      placeholder="UUID do Workspace"
                      value={tracklyWorkspaceId}
                      onChange={(e) => setTracklyWorkspaceId(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="ob-trackly-f">Trackly Funnel ID</Label>
                    <Input
                      id="ob-trackly-f"
                      placeholder="UUID do Funil"
                      value={tracklyFunnelId}
                      onChange={(e) => setTracklyFunnelId(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="ob-members-url">URL Área de Membros (Entrega)</Label>
                    <Input
                      id="ob-members-url"
                      placeholder="https://membros.meusite.com"
                      value={membersUrl}
                      onChange={(e) => setMembersUrl(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="ob-trk-ep">Endpoint Tracking Custom</Label>
                    <Input
                      id="ob-trk-ep"
                      placeholder="https://track.meusite.com/event"
                      value={trackingEndpoint}
                      onChange={(e) => setTrackingEndpoint(e.target.value)}
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border/60 pt-4">
              <Button type="button" variant="outline" onClick={() => setStep(2)} className="gap-2">
                <ChevronLeft className="h-4 w-4" />
                Voltar
              </Button>
              <Button type="submit" disabled={generating} className="gap-2">
                {generating ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Montando seus arquivos...
                  </>
                ) : (
                  <>
                    <Download className="h-4 w-4" />
                    Gerar &amp; Baixar Tudo Pronto (.zip)
                  </>
                )}
              </Button>
            </div>
          </div>
        )}

        {/* Guia Pós-Download */}
        {lastGenerated && (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm">
            <div className="flex items-center gap-2 font-semibold text-emerald-400">
              <Rocket className="h-4 w-4" />
              Pronto! O arquivo <code>{lastGenerated}</code> foi baixado. Como colocar no ar:
            </div>
            <ol className="mt-2.5 list-inside list-decimal space-y-1.5 text-xs text-muted-foreground">
              <li>
                <strong className="text-foreground">Subir e apontar o Funil:</strong> Extraia o{" "}
                <code>.zip</code>, suba os arquivos na <strong>Cloudflare Pages</strong> (ou
                Netlify/Vercel) e conecte o seu domínio principal em{" "}
                <em>Custom Domains</em>.
              </li>
              <li>
                <strong className="text-foreground">Subir e apontar o Checkout:</strong> Crie um
                Worker na <strong>Cloudflare Workers</strong>, cole o código de{" "}
                <code>CHECKOUT_WORKER/worker-checkout.js</code> e conecte o subdomínio de checkout
                em <em>Settings → Domains &amp; Routes</em>.
              </li>
              <li>
                <strong className="text-foreground">Testar:</strong> Com o DNS propagado, abra seu
                domínio de checkout com <code>?preview=black</code> no final para validar o
                formulário da Stripe antes de rodar tráfego.
              </li>
            </ol>
          </div>
        )}
      </form>
    </section>
  );
}
