import { useEffect, useMemo, useState } from "react";
import { Download, Sparkles, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useAuth } from "@/hooks/use-auth";
import { getStripeSalesHistory } from "@/lib/stripe-connect.functions";
import { retrospectiveRange, canExportRetrospective, mergeRetrospective, retrospectiveWindows } from "@/lib/nebula-retrospective";
import { mockHistory } from "@/lib/mock-sales";
import type { SalesSummary } from "@/lib/stripe-sales";
import { toMajor } from "@/lib/stripe-sales";

function money(value: number, currency: string | null) {
  return currency ? new Intl.NumberFormat("pt-BR", { style: "currency", currency: currency.toUpperCase(), maximumFractionDigits: 2 }).format(toMajor(value, currency)) : "Sem vendas";
}

/** Render the preview and the download from the same locally generated artwork. */
async function renderCard(summary: SalesSummary, demo: boolean, privacy: boolean): Promise<Blob> {
  await document.fonts.ready;
  const canvas = document.createElement("canvas");
  canvas.width = 1080; canvas.height = 1920;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Não foi possível preparar a imagem.");
  const css = getComputedStyle(document.documentElement);
  const token = (key: string) => css.getPropertyValue(key).trim();
  const bg = token("--recap-background"), fg = token("--recap-foreground"), accent = token("--primary"), muted = token("--recap-muted");
  ctx.fillStyle = bg; ctx.fillRect(0, 0, 1080, 1920);
  const glow = ctx.createRadialGradient(940, 540, 0, 940, 540, 860);
  glow.addColorStop(0, accent); glow.addColorStop(1, bg);
  ctx.globalAlpha = .25; ctx.fillStyle = glow; ctx.fillRect(0, 0, 1080, 1920); ctx.globalAlpha = 1;
  // Orbital contours: decoration, never a sales chart.
  ctx.save(); ctx.translate(820, 440); ctx.rotate(-.6); ctx.strokeStyle = accent;
  for (let i = 0; i < 12; i++) {
    ctx.globalAlpha = .08 + i * .008; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(0, 0, 170 + i * 42, 290 + i * 40, 0, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();
  for (let i = 0; i < 70; i++) {
    ctx.globalAlpha = .15 + (i % 4) * .1; ctx.fillStyle = fg;
    ctx.beginPath(); ctx.arc((i * 137 + 40) % 1080, (i * 211 + 80) % 1920, i % 3 === 0 ? 2 : 1, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  const text = (value: string, x: number, y: number, size: number, color = fg, weight = 600, sensitive = false, maxWidth = 900) => {
    ctx.save(); ctx.fillStyle = color; ctx.font = `${weight} ${size}px "Plus Jakarta Sans", sans-serif`;
    while (ctx.measureText(value).width > maxWidth && size > 24) { size -= 2; ctx.font = `${weight} ${size}px "Plus Jakarta Sans", sans-serif`; }
    if (sensitive && privacy) ctx.filter = "blur(14px)";
    ctx.fillText(value, x, y); ctx.restore();
  };
  text("NEBULA", 90, 145, 38, fg, 800);
  text("MEMBERS / RETROSPECTIVA", 90, 187, 20, muted, 500);
  text("2026", 792, 155, 64, accent, 700, false, 200);
  text("SEU MOMENTO", 90, 320, 24, accent, 600);
  text("Pequenos passos.", 90, 425, 78, fg, 700);
  text("Grandes conquistas.", 90, 520, 78, fg, 700);
  text("2026 / SEU ANO NA NEBULA", 90, 602, 24, muted, 500);
  ctx.fillStyle = accent; ctx.fillRect(90, 659, 110, 4);
  text("FATURAMENTO", 90, 771, 26, muted);
  text(money(summary.revenue, summary.currency), 90, 890, 104, fg, 700, true);
  const line = (y: number) => { ctx.globalAlpha = .18; ctx.fillStyle = fg; ctx.fillRect(90, y, 900, 1); ctx.globalAlpha = 1; };
  line(971);
  text(new Intl.NumberFormat("pt-BR").format(summary.orders), 90, 1100, 94, accent, 700, true, 420);
  text("VENDAS REALIZADAS", 90, 1156, 24, muted);
  text(String(summary.countries.length), 610, 1100, 94, accent, 700, true, 380);
  text("PAÍSES ALCANÇADOS", 610, 1156, 24, muted);
  line(1225);
  text("TICKET MÉDIO", 90, 1302, 24, muted);
  text(money(summary.avgTicket, summary.currency), 90, 1380, 58, fg, 600, true);
  if (summary.topCountry) {
    const country = new Intl.DisplayNames(["pt-BR"], { type: "region" }).of(summary.topCountry.key) ?? summary.topCountry.key;
    text("DESTINO CAMPEÃO", 90, 1488, 24, muted);
    text(country, 90, 1563, 58, fg, 600, true);
  }
  line(1660);
  text("O próximo capítulo", 90, 1741, 40, fg, 600);
  text("começa com você.", 90, 1795, 40, accent, 600);
  text(demo ? "DADOS DE DEMONSTRAÇÃO · NÃO SÃO RESULTADOS REAIS" : `STRIPE · ${new Date().toLocaleDateString("pt-BR")}${summary.otherCurrencies.length ? " · MOEDA PRINCIPAL" : ""}`, 90, 1859, 18, muted, 500);
  return new Promise((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("Não foi possível gerar a imagem.")), "image/png"));
}

export function NebulaRetrospective({ mock = false, privacy = false }: { mock?: boolean; privacy?: boolean }) {
  const [open, setOpen] = useState(false);
  const [image, setImage] = useState<{ blob: Blob; url: string } | null>(null);
  const [error, setError] = useState("");
  const [readProgress, setReadProgress] = useState(0);
  const { user } = useAuth();
  const fetchHistory = useServerFn(getStripeSalesHistory);
  const range = useMemo(() => retrospectiveRange(new Date()), [open]);
  const q = useQuery({
    queryKey: ["stripe-retrospective", user?.id, 2026, range.offset],
    queryFn: async () => {
      const read = async (from: number, to: number, depth = 0): Promise<SalesSummary[]> => {
        const result = await fetchHistory({ data: { from, to, offset: range.offset } });
        if (!result.connected || "invalidKey" in result) throw new Error("Conecte uma Stripe válida em Configurações → Integrações.");
        if (!result.truncated) return [result.summary];
        if (depth >= 6 || to - from < 86400) throw new Error("A Stripe retornou resultados incompletos. Tente novamente mais tarde.");
        const middle = Math.floor((from + to) / 2);
        // Sequential reads keep provider load bounded; inclusive windows never overlap.
        return [...await read(from, middle, depth + 1), ...await read(middle + 1, to, depth + 1)];
      };
      const windows = retrospectiveWindows(range.from, range.to);
      const summaries: SalesSummary[] = [];
      setReadProgress(0);
      for (let i = 0; i < windows.length; i += 2) {
        const results = await Promise.all(windows.slice(i, i + 2).map((w) => read(w.from, w.to)));
        summaries.push(...results.flat());
        setReadProgress(Math.min(i + 2, windows.length));
      }
      return { connected: true as const, summary: mergeRetrospective(summaries), truncated: false };
    },
    enabled: open && !mock && Boolean(user), staleTime: 10 * 60_000, retry: false,
  });
  const demo = useMemo(() => mock ? mockHistory(range.from, range.to).summary : null, [mock, range]);
  const data = q.data;
  const summary = demo ?? (data?.connected && "summary" in data ? data.summary : null);
  const truncated = !mock && data?.connected && "truncated" in data && data.truncated;
  useEffect(() => {
    // Once per tab session; this is only dismissal state, never stored business data.
    try { if (!sessionStorage.getItem("nebula-recap-seen")) setOpen(true); } catch { setOpen(true); }
  }, []);
  const changeOpen = (value: boolean) => { setOpen(value); if (!value) { try { sessionStorage.setItem("nebula-recap-seen", "1"); } catch {} } };
  useEffect(() => {
    setImage(null); setError("");
    if (!open || !summary || !canExportRetrospective(Boolean(summary), Boolean(truncated))) return;
    let cancelled = false;
    let url: string | null = null;
    renderCard(summary, mock, privacy).then((blob) => {
      if (cancelled) return;
      url = URL.createObjectURL(blob); setImage({ blob, url });
    }).catch(() => { if (!cancelled) setError("Não foi possível preparar sua imagem. Reabra a retrospectiva para tentar novamente."); });
    return () => { cancelled = true; if (url) URL.revokeObjectURL(url); };
  }, [open, summary, truncated, mock, privacy]);
  const save = async () => {
    if (!image) return;
    const file = new File([image.blob], "retrospectiva-nebula.png", { type: "image/png" });
    try {
      if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: "Retrospectiva Nebula" }); return;
      }
      const url = URL.createObjectURL(image.blob);
      const a = document.createElement("a"); a.href = url; a.download = file.name;
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 30_000);
    } catch (e) { if (!(e instanceof DOMException && e.name === "AbortError")) toast.error("Não foi possível salvar a imagem. Tente novamente."); }
  };
  return <>
    <Button variant="outline" className="rounded-full" onClick={() => changeOpen(true)}><Sparkles className="h-4 w-4" /> Minha retrospectiva</Button>
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogContent className="recap-dialog">
        <div className="pr-6"><DialogTitle>Retrospectiva Nebula</DialogTitle><DialogDescription className="mt-2">Seu ano de 2026, de janeiro até hoje, em uma imagem para compartilhar.</DialogDescription></div>
        {image ? <img src={image.url} alt="Retrospectiva Nebula com faturamento, vendas, países alcançados e ticket médio do ano de 2026" className="recap-preview" width={1080} height={1920} /> : <div className="recap-placeholder" role="status">
          <Sparkles className="h-8 w-8 text-primary" />
          <p>{error || (truncated ? "A Stripe retornou resultados incompletos. Atualize os dados antes de exportar." : q.isError ? (q.error instanceof Error ? q.error.message : "Não foi possível consultar suas vendas.") : !mock && data && !summary ? "Conecte uma Stripe válida em Configurações → Integrações para criar sua retrospectiva." : !mock && q.isFetching ? `Consultando 2026 · ${readProgress} de ${Math.ceil((range.to - range.from + 1) / (30 * 86400))} períodos concluídos` : "Preparando sua retrospectiva…")}</p>
          {(q.isError || truncated) && <Button variant="outline" onClick={() => q.refetch()}><RefreshCw className="h-4 w-4" /> Tentar novamente</Button>}
        </div>}
        <Button onClick={save} disabled={!image} className="w-full rounded-full"><Download className="h-4 w-4" /> Salvar imagem</Button>
        <p className="text-center text-xs text-muted-foreground">PNG · 1080 × 1920 · pronto para Stories{mock ? " · Demonstração" : ""}</p>
      </DialogContent>
    </Dialog>
  </>;
}
