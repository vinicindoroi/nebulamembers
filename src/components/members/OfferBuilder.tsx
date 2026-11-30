import { useState } from "react";
import JSZip from "jszip";
import {
  Wand2,
  Download,
  ShieldCheck,
  Loader2,
  ChevronDown,
  Globe,
  KeyRound,
  Activity,
  CheckCircle2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type OfferKey = "grok-reviews" | "spot-offer";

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
    subtitle: "Funil completo + VSLs + Upsells + Tracking",
    zipPaths: ["/templates/grok-reviews-core.zip", "/templates/grok-reviews-media.zip"],
    outputName: "grok-reviews-pronto.zip",
    up1Path: "/up1/index.html",
    up2Path: "/up2/index.html",
  },
  "spot-offer": {
    id: "spot-offer",
    name: "Spot Rewards",
    subtitle: "Quiz + VSL + Checkout + Upsells + WebApp",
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
  const [selectedOffer, setSelectedOffer] = useState<OfferKey>("grok-reviews");
  const [includeWorker, setIncludeWorker] = useState(true);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [lastGenerated, setLastGenerated] = useState<string | null>(null);

  const [funnelUrl, setFunnelUrl] = useState("");
  const [checkoutUrl, setCheckoutUrl] = useState("");
  const [metaPixelId, setMetaPixelId] = useState("");
  const [metaCapiToken, setMetaCapiToken] = useState("");
  const [tiktokPixelId, setTiktokPixelId] = useState("");
  const [tiktokAccessToken, setTiktokAccessToken] = useState("");
  const [stripePk, setStripePk] = useState("");
  const [stripeSk, setStripeSk] = useState("");
  const [resendApiKey, setResendApiKey] = useState("");
  const [supportEmail, setSupportEmail] = useState("");

  // Avançados (opcionais)
  const [clarityId, setClarityId] = useState("");
  const [utmifyToken, setUtmifyToken] = useState("");
  const [tracklyWorkspaceId, setTracklyWorkspaceId] = useState("");
  const [tracklyFunnelId, setTracklyFunnelId] = useState("");
  const [trackingEndpoint, setTrackingEndpoint] = useState("");
  const [safeBrand, setSafeBrand] = useState("Digital Course Hub");
  const [membersUrl, setMembersUrl] = useState("");

  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();

    const normalizedFunnel = cleanUrl(funnelUrl);
    const normalizedCheckout = cleanUrl(checkoutUrl);

    if (!normalizedFunnel || !normalizedCheckout) {
      toast.error("Preencha pelo menos o Domínio do Funil e o Domínio do Checkout.");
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
      toast.success("Estrutura gerada e configurada com seus dados!");
    } catch (err: any) {
      console.error(err);
      toast.error(err?.message || "Erro ao gerar o pacote da oferta.");
    } finally {
      setGenerating(false);
    }
  }

  return (
    <section className="overflow-hidden rounded-xl border border-glass-border bg-glass backdrop-blur-xl">
      <div className="border-b border-border/60 bg-primary/5 px-6 py-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/15 text-primary">
              <Wand2 className="h-5 w-5" />
            </div>
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-primary">
                Gerador Automático
              </span>
              <h2 className="text-lg font-bold tracking-tight">
                Montar &amp; Baixar Minha Estrutura Pronta
              </h2>
            </div>
          </div>
          <div className="flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-400">
            <ShieldCheck className="h-3.5 w-3.5" />
            100% local no navegador — chaves não são salvas
          </div>
        </div>
        <p className="mt-2 text-sm text-muted-foreground">
          Escolha a oferta, preencha seus domínios, pixels e chaves da Stripe. O sistema injeta tudo
          automaticamente nos arquivos e libera o <code>.zip</code> pronto para subir.
        </p>
      </div>

      <form onSubmit={handleGenerate} className="space-y-6 p-6">
        {/* Seleção da oferta */}
        <div className="space-y-2">
          <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            1. Escolha a Oferta
          </Label>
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

        {/* Domínios */}
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            <Globe className="h-3.5 w-3.5 text-primary" />
            2. Seus Domínios
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="ob-funnel-url">Domínio do Funil *</Label>
              <Input
                id="ob-funnel-url"
                required
                placeholder="https://seudominio.com"
                value={funnelUrl}
                onChange={(e) => setFunnelUrl(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ob-checkout-url">Domínio do Checkout (Worker) *</Label>
              <Input
                id="ob-checkout-url"
                required
                placeholder="https://pay.seudominio.com"
                value={checkoutUrl}
                onChange={(e) => setCheckoutUrl(e.target.value)}
              />
            </div>
          </div>
        </div>

        {/* Pixels */}
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            <Activity className="h-3.5 w-3.5 text-primary" />
            3. Pixels &amp; Conversões (Meta e TikTok)
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="ob-meta-pixel">Meta Pixel ID</Label>
              <Input
                id="ob-meta-pixel"
                placeholder="Ex: 123456789012345"
                value={metaPixelId}
                onChange={(e) => setMetaPixelId(e.target.value)}
              />
            </div>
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
              <Label htmlFor="ob-tt-pixel">TikTok Pixel ID</Label>
              <Input
                id="ob-tt-pixel"
                placeholder="Ex: DBFOK..."
                value={tiktokPixelId}
                onChange={(e) => setTiktokPixelId(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ob-tt-token">TikTok Events API Token</Label>
              <Input
                id="ob-tt-token"
                placeholder="Token do TikTok Ads"
                value={tiktokAccessToken}
                onChange={(e) => setTiktokAccessToken(e.target.value)}
              />
            </div>
          </div>
        </div>

        {/* Stripe & Suporte */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <KeyRound className="h-3.5 w-3.5 text-primary" />
              4. Stripe &amp; Suporte (Checkout Worker)
            </div>
            <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
              <input
                type="checkbox"
                checked={includeWorker}
                onChange={(e) => setIncludeWorker(e.target.checked)}
                className="h-4 w-4 rounded border-border accent-primary"
              />
              Incluir <code>worker-checkout.js</code> no ZIP
            </label>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="ob-stripe-pk">Stripe Publishable Key (pk_live_...)</Label>
              <Input
                id="ob-stripe-pk"
                placeholder="pk_live_..."
                value={stripePk}
                onChange={(e) => setStripePk(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ob-stripe-sk">Stripe Secret Key (sk_live_...)</Label>
              <Input
                id="ob-stripe-sk"
                type="password"
                placeholder="sk_live_..."
                value={stripeSk}
                onChange={(e) => setStripeSk(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ob-resend-key">Resend API Key (E-mails / Reembolso)</Label>
              <Input
                id="ob-resend-key"
                type="password"
                placeholder="re_..."
                value={resendApiKey}
                onChange={(e) => setResendApiKey(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ob-support-email">E-mail de Suporte</Label>
              <Input
                id="ob-support-email"
                type="email"
                placeholder="suporte@seudominio.com"
                value={supportEmail}
                onChange={(e) => setSupportEmail(e.target.value)}
              />
            </div>
          </div>
        </div>

        {/* Configurações Avançadas */}
        <div>
          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            <ChevronDown
              className={`h-4 w-4 transition-transform ${showAdvanced ? "rotate-180" : ""}`}
            />
            Configurações Avançadas (Trackly, Clarity, UTMify, Safe Page)
          </button>

          {showAdvanced && (
            <div className="mt-4 grid gap-4 rounded-lg border border-border/60 bg-background/30 p-4 sm:grid-cols-2">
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
                <Label htmlFor="ob-safe-brand">Nome da Marca Safe Page (Cloaker)</Label>
                <Input
                  id="ob-safe-brand"
                  placeholder="Digital Course Hub"
                  value={safeBrand}
                  onChange={(e) => setSafeBrand(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ob-members-url">URL Área de Membros (Entrega)</Label>
                <Input
                  id="ob-members-url"
                  placeholder="https://membros.seudominio.com"
                  value={membersUrl}
                  onChange={(e) => setMembersUrl(e.target.value)}
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="ob-trk-ep">Endpoint Tracking Custom (opcional)</Label>
                <Input
                  id="ob-trk-ep"
                  placeholder="https://track.seudominio.com/event"
                  value={trackingEndpoint}
                  onChange={(e) => setTrackingEndpoint(e.target.value)}
                />
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border/60 pt-4">
          <div className="text-xs text-muted-foreground">
            {lastGenerated ? (
              <span className="text-emerald-400">
                Último pacote gerado: <strong>{lastGenerated}</strong>
              </span>
            ) : (
              <span>Arquivos gerados com seus IDs prontos para upload.</span>
            )}
          </div>
          <Button type="submit" disabled={generating} className="gap-2">
            {generating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Empacotando Estrutura...
              </>
            ) : (
              <>
                <Download className="h-4 w-4" />
                Gerar &amp; Baixar Estrutura (.zip)
              </>
            )}
          </Button>
        </div>
      </form>
    </section>
  );
}
