import { useEffect, useRef, useState } from "react";
import {
  Archive,
  Download,
  Eye,
  Image as ImageIcon,
  Layers,
  Loader2,
  RefreshCw,
  Shield,
  Sliders,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import {
  DEFAULT_IMAGE_OPTIONS,
  formatBytes,
  type AntiOcrGridLevel,
  type GeometricShiftLevel,
  type ImageUniqueizeOptions,
  type PixelColor,
} from "@/lib/criativo/core";
import { uniqueizeImageFile, type ProcessedImageResult } from "@/lib/criativo/image-processor";
import { downloadItemsAsZip, HashDiffRow, ModeSelector, triggerBlobDownload } from "./shared";

const PIXEL_COLORS: Array<{ id: PixelColor; label: string; dot: string }> = [
  { id: "white", label: "White", dot: "bg-white border border-border" },
  { id: "red", label: "Red", dot: "bg-red-500" },
  { id: "green", label: "Green", dot: "bg-emerald-500" },
  { id: "blue", label: "Blue", dot: "bg-sky-400" },
  { id: "multi", label: "Multi", dot: "bg-gradient-to-tr from-red-500 via-emerald-400 to-sky-400" },
];

export function CriativoImagePanel({
  onProcessedCount,
}: {
  onProcessedCount?: (delta: number) => void;
}) {
  const [files, setFiles] = useState<File[]>([]);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [options, setOptions] = useState<ImageUniqueizeOptions>(DEFAULT_IMAGE_OPTIONS);
  const [pixelCountRaw, setPixelCountRaw] = useState("24");
  const [pixelSizeRaw, setPixelSizeRaw] = useState("0.6");
  const [showDiff, setShowDiff] = useState(false);
  const [useFixedSeed, setUseFixedSeed] = useState(false);
  const [seedInput, setSeedInput] = useState("2026");
  const [processing, setProcessing] = useState(false);
  const [results, setResults] = useState<ProcessedImageResult[]>([]);
  const [dragActive, setDragActive] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);
  const resultsRef = useRef<ProcessedImageResult[]>([]);
  resultsRef.current = results;

  useEffect(() => {
    return () => {
      for (const r of resultsRef.current) {
        URL.revokeObjectURL(r.originalUrl);
        URL.revokeObjectURL(r.previewUrl);
        if (r.diffUrl) URL.revokeObjectURL(r.diffUrl);
      }
    };
  }, []);

  const clearResults = () => {
    for (const r of results) {
      URL.revokeObjectURL(r.originalUrl);
      URL.revokeObjectURL(r.previewUrl);
      if (r.diffUrl) URL.revokeObjectURL(r.diffUrl);
    }
    setResults([]);
  };

  const addFiles = (incoming: FileList | File[]) => {
    const valid = Array.from(incoming).filter((f) =>
      /^image\/(png|jpeg|jpg|webp)$/i.test(f.type) || /\.(png|jpe?g|webp)$/i.test(f.name),
    );
    if (!valid.length) {
      toast.error("Envie apenas imagens PNG, JPG ou WEBP.");
      return;
    }
    setFiles((prev) => [...prev, ...valid]);
  };

  const handleProcess = async () => {
    if (!files.length) {
      toast.error("Adicione pelo menos 1 imagem para uniqueizar.");
      return;
    }
    setProcessing(true);
    clearResults();
    const out: ProcessedImageResult[] = [];
    const parsedSeed = useFixedSeed ? Number(seedInput) || 1 : undefined;

    try {
      for (let i = 0; i < files.length; i++) {
        const res = await uniqueizeImageFile(
          files[i],
          {
            ...options,
            seed: parsedSeed !== undefined ? parsedSeed + i : undefined,
          },
          coverFile,
        );
        out.push(res);
      }
      setResults(out);
      onProcessedCount?.(out.length);
      toast.success(`${out.length} imagem(ns) uniqueizada(s) com hash SHA-256 exclusivo!`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao processar imagens.");
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Controls */}
      <section className="nb-panel p-5 space-y-5 lg:col-span-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sliders className="h-4 w-4 text-primary" />
            <h2 className="text-sm font-semibold">Configuração de Imagem</h2>
          </div>
          <span className="text-[10px] font-mono text-muted-foreground">PNG · JPG · WEBP</span>
        </div>

        <ModeSelector
          value={options.mode}
          onChange={(mode) => setOptions((prev) => ({ ...prev, mode }))}
          descriptions={{
            basic: "Resize -4px em largura/altura + remoção completa de EXIF/C2PA.",
            normal: "Resize -4px + ruído gaussiano positivo (+1/+2 por subpixel) + strip EXIF.",
            aggressive: "Resize -4px + ruído reforçado + hue shift sutil + strip EXIF e C2PA.",
          }}
        />

        {options.mode !== "basic" && (
          <div className="space-y-2 rounded-xl border border-border/70 bg-background/40 p-3.5">
            <div className="flex items-center justify-between text-xs">
              <Label className="text-xs font-medium">Intensidade do ruído (--noise)</Label>
              <span className="font-mono text-primary font-semibold">{options.noise} / 20</span>
            </div>
            <Slider
              min={0}
              max={20}
              step={1}
              value={[options.noise]}
              onValueChange={([v]) => setOptions((prev) => ({ ...prev, noise: v ?? 6 }))}
            />
            <p className="text-[10.5px] text-muted-foreground">
              Intensidade 6 altera ~76% dos subpixels (+1/+2). Cada execução gera ruído novo.
            </p>
          </div>
        )}

        {/* Micro-pixels */}
        <div className="space-y-3 rounded-xl border border-border/70 bg-background/40 p-3.5">
          <div className="flex items-center justify-between">
            <div>
              <Label className="text-xs font-medium">Micro-pixels de camuflagem</Label>
              <p className="text-[10.5px] text-muted-foreground">Pontos aleatórios quase imperceptíveis</p>
            </div>
            <Switch
              checked={options.pixels}
              onCheckedChange={(pixels) => setOptions((prev) => ({ ...prev, pixels }))}
            />
          </div>

          {options.pixels && (
            <div className="space-y-3 pt-1 border-t border-border/50">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-[11px] text-muted-foreground">Quantidade</Label>
                  <Input
                    type="text"
                    inputMode="numeric"
                    value={pixelCountRaw}
                    onChange={(e) => {
                      const raw = e.target.value;
                      setPixelCountRaw(raw);
                      const parsed = parseInt(raw, 10);
                      if (Number.isFinite(parsed) && parsed >= 1) {
                        setOptions((prev) => ({ ...prev, pixelCount: Math.min(500, parsed) }));
                      }
                    }}
                    onBlur={() => {
                      const parsed = parseInt(pixelCountRaw, 10);
                      const safe = Number.isFinite(parsed) ? Math.max(1, Math.min(500, parsed)) : 24;
                      setPixelCountRaw(String(safe));
                      setOptions((prev) => ({ ...prev, pixelCount: safe }));
                    }}
                    className="h-8 text-xs font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px] text-muted-foreground">Tamanho (px)</Label>
                  <Input
                    type="text"
                    inputMode="decimal"
                    value={pixelSizeRaw}
                    onChange={(e) => {
                      const raw = e.target.value;
                      setPixelSizeRaw(raw);
                      const parsed = Number(raw.replace(",", "."));
                      if (Number.isFinite(parsed) && parsed >= 0.2) {
                        setOptions((prev) => ({ ...prev, pixelSize: Math.min(6, parsed) }));
                      }
                    }}
                    onBlur={() => {
                      const parsed = Number(pixelSizeRaw.replace(",", "."));
                      const safe = Number.isFinite(parsed) ? Math.max(0.2, Math.min(6, parsed)) : 0.6;
                      setPixelSizeRaw(String(safe));
                      setOptions((prev) => ({ ...prev, pixelSize: safe }));
                    }}
                    className="h-8 text-xs font-mono"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-[11px] text-muted-foreground">Cor dos pixels</Label>
                <div className="grid grid-cols-5 gap-1.5">
                  {PIXEL_COLORS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setOptions((prev) => ({ ...prev, pixelColor: c.id }))}
                      className={`flex flex-col items-center gap-1 rounded-lg border py-1.5 text-[10px] font-medium transition-colors ${
                        options.pixelColor === c.id
                          ? "border-primary bg-primary/15 text-primary"
                          : "border-border/70 bg-background/60 text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      <span className={`h-2.5 w-2.5 rounded-full ${c.dot}`} />
                      {c.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Cover image blend */}
        <div className="space-y-2.5 rounded-xl border border-border/70 bg-background/40 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <Label className="text-xs font-medium flex items-center gap-1.5">
                <Layers className="h-3.5 w-3.5 text-primary" /> Camada Cover (opcional)
              </Label>
              <p className="text-[10.5px] text-muted-foreground">Blend suave entre 5% e 10% por cima</p>
            </div>
            <input
              ref={coverInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => {
                const picked = e.target.files?.[0];
                if (picked) setCoverFile(picked);
                e.target.value = "";
              }}
            />
            {coverFile ? (
              <Button type="button" variant="ghost" size="sm" className="h-7 text-xs text-destructive" onClick={() => setCoverFile(null)}>
                Remover
              </Button>
            ) : (
              <Button type="button" variant="outline" size="sm" className="h-7 text-xs" onClick={() => coverInputRef.current?.click()}>
                Escolher cover
              </Button>
            )}
          </div>

          {coverFile && (
            <div className="space-y-1.5 pt-1 border-t border-border/50">
              <div className="flex items-center justify-between text-[11px]">
                <span className="truncate text-foreground font-medium">{coverFile.name}</span>
                <span className="font-mono text-primary">{options.coverOpacityPct}% opacidade</span>
              </div>
              <Slider
                min={5}
                max={10}
                step={1}
                value={[options.coverOpacityPct]}
                onValueChange={([v]) => setOptions((prev) => ({ ...prev, coverOpacityPct: v ?? 7 }))}
              />
            </div>
          )}
        </div>

        {/* Blindagem Anti-PDQ & OCR */}
        <div className="space-y-3 rounded-xl border border-primary/25 bg-primary/5 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <Label className="text-xs font-semibold flex items-center gap-1.5 text-foreground">
                <Shield className="h-3.5 w-3.5 text-primary" /> Blindagem Anti-PDQ & OCR
              </Label>
              <p className="text-[10.5px] text-muted-foreground">
                Quebra perceptual hash (pHash/PDQ), OCR simples e remove ICC binário
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 text-[11px] border-primary/40 text-primary hover:bg-primary/15 shrink-0"
              onClick={() =>
                setOptions((prev) => ({
                  ...prev,
                  geometricShift: "subtle",
                  antiDctGradient: true,
                  antiOcrGrid: "subtle",
                  colorJitter: true,
                  deepBinaryStrip: true,
                }))
              }
            >
              Ativar Pro
            </Button>
          </div>

          <div className="grid grid-cols-2 gap-2.5 pt-1 border-t border-border/50">
            <div className="space-y-1">
              <Label className="text-[11px] text-muted-foreground">Shift geométrico (pHash)</Label>
              <select
                value={options.geometricShift ?? "off"}
                onChange={(e) =>
                  setOptions((prev) => ({ ...prev, geometricShift: e.target.value as GeometricShiftLevel }))
                }
                className="w-full h-8 rounded-md border border-input bg-background px-2 text-xs"
              >
                <option value="off">Desligado</option>
                <option value="subtle">Sutil (0.5° + zoom)</option>
                <option value="medium">Médio (1.1° + crop)</option>
              </select>
            </div>
            <div className="space-y-1">
              <Label className="text-[11px] text-muted-foreground">Malha Anti-OCR</Label>
              <select
                value={options.antiOcrGrid ?? "off"}
                onChange={(e) =>
                  setOptions((prev) => ({ ...prev, antiOcrGrid: e.target.value as AntiOcrGridLevel }))
                }
                className="w-full h-8 rounded-md border border-input bg-background px-2 text-xs"
              >
                <option value="off">Desligado</option>
                <option value="subtle">Sutil (3% opacidade)</option>
                <option value="strong">Forte (5.5% opacidade)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 text-xs">
            <label className="flex items-center justify-between gap-2 cursor-pointer">
              <span className="text-[11px] text-foreground/90">Gradiente assimétrico Anti-DCT</span>
              <Switch
                checked={!!options.antiDctGradient}
                onCheckedChange={(antiDctGradient) => setOptions((prev) => ({ ...prev, antiDctGradient }))}
              />
            </label>
            <label className="flex items-center justify-between gap-2 cursor-pointer">
              <span className="text-[11px] text-foreground/90">Variação sutil de brilho / contraste / saturação</span>
              <Switch
                checked={!!options.colorJitter}
                onCheckedChange={(colorJitter) => setOptions((prev) => ({ ...prev, colorJitter }))}
              />
            </label>
            <label className="flex items-center justify-between gap-2 cursor-pointer">
              <span className="text-[11px] text-foreground/90">Strip binário profundo (EXIF + ICC + C2PA)</span>
              <Switch
                checked={options.deepBinaryStrip !== false}
                onCheckedChange={(deepBinaryStrip) => setOptions((prev) => ({ ...prev, deepBinaryStrip }))}
              />
            </label>
            <label className="flex items-center justify-between gap-2 cursor-pointer">
              <span className="text-[11px] text-muted-foreground">Espelhar horizontal (só artes sem texto)</span>
              <Switch
                checked={!!options.flipHorizontal}
                onCheckedChange={(flipHorizontal) => setOptions((prev) => ({ ...prev, flipHorizontal }))}
              />
            </label>
          </div>
        </div>

        {/* Seed */}
        <div className="flex items-center justify-between gap-3 rounded-xl border border-border/70 bg-background/40 px-3.5 py-2.5">
          <div className="min-w-0">
            <Label className="text-xs font-medium">Seed fixa (--seed)</Label>
            <p className="text-[10.5px] text-muted-foreground">Desligada = hash diferente a cada execução</p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {useFixedSeed && (
              <Input
                type="number"
                value={seedInput}
                onChange={(e) => setSeedInput(e.target.value)}
                className="h-7 w-20 text-xs font-mono"
              />
            )}
            <Switch checked={useFixedSeed} onCheckedChange={setUseFixedSeed} />
          </div>
        </div>
      </section>

      {/* Dropzone & Results */}
      <section className="space-y-5 lg:col-span-7">
        <div className="nb-panel p-5 space-y-4">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              addFiles(e.dataTransfer.files);
            }}
            onClick={() => fileInputRef.current?.click()}
            className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed p-7 text-center cursor-pointer transition-colors ${
              dragActive
                ? "border-primary bg-primary/10"
                : "border-border hover:border-primary/50 hover:bg-primary/5"
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => {
                if (e.target.files) addFiles(e.target.files);
                e.target.value = "";
              }}
            />
            <div className="h-11 w-11 rounded-xl border border-primary/30 bg-primary/10 flex items-center justify-center text-primary mb-3">
              <Upload className="h-5 w-5" />
            </div>
            <p className="text-sm font-medium text-foreground">
              Arraste suas imagens aqui ou clique para selecionar em lote
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              Batch suportado · Resize -4px automático · Output no mesmo formato
            </p>
          </div>

          {files.length > 0 && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-muted-foreground">
                  {files.length} arquivo(s) na fila
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-8 text-xs text-muted-foreground"
                    onClick={() => {
                      setFiles([]);
                      clearResults();
                    }}
                  >
                    <Trash2 className="h-3.5 w-3.5 mr-1" /> Limpar fila
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={processing}
                    onClick={handleProcess}
                    className="h-8 px-4 text-xs gap-1.5 bg-primary text-primary-foreground"
                  >
                    {processing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                    {processing ? "Processando..." : `Uniqueizar ${files.length} imagem(ns)`}
                  </Button>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                {files.map((f, idx) => (
                  <span
                    key={`${f.name}-${idx}`}
                    className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background/70 px-2 py-1 text-[11px]"
                  >
                    <ImageIcon className="h-3 w-3 text-primary" />
                    <span className="max-w-[160px] truncate">{f.name}</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setFiles((prev) => prev.filter((_, i) => i !== idx));
                      }}
                      className="text-muted-foreground hover:text-destructive ml-0.5"
                      aria-label={`Remover ${f.name}`}
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Results */}
        {results.length > 0 && (
          <div className="nb-panel p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold">Criativos Únicos Gerados ({results.length})</h3>
                <p className="text-[11px] text-muted-foreground">
                  Todos com EXIF removido e assinatura SHA-256 diferente
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant={showDiff ? "secondary" : "outline"}
                  size="sm"
                  className={`h-8 text-xs gap-1.5 ${showDiff ? "border-primary/50 text-primary" : ""}`}
                  onClick={() => setShowDiff((v) => !v)}
                >
                  <Eye className="h-3.5 w-3.5" /> {showDiff ? "Vendo Diff ×25" : "Ver Mapa Diff ×25"}
                </Button>
                <Button type="button" variant="outline" size="sm" className="h-8 text-xs gap-1.5" onClick={handleProcess}>
                  <RefreshCw className="h-3.5 w-3.5" /> Nova variação
                </Button>
                {results.length > 1 && (
                  <Button
                    type="button"
                    size="sm"
                    className="h-8 text-xs gap-1.5 bg-primary text-primary-foreground"
                    onClick={() => void downloadItemsAsZip(results, `nebula-criativos-${Date.now()}.zip`)}
                  >
                    <Archive className="h-3.5 w-3.5" /> Baixar ZIP
                  </Button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {results.map((item) => (
                <article key={item.id} className="rounded-xl border border-border bg-background/60 p-3.5 space-y-3">
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <span className="block text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Original · {item.origWidth}×{item.origHeight}
                      </span>
                      <img
                        src={item.originalUrl}
                        alt={item.originalName}
                        className="w-full h-32 object-cover rounded-lg border border-border/60 bg-black/40"
                      />
                    </div>
                    <div className="space-y-1">
                      <span className="block text-[10px] font-semibold uppercase tracking-wider text-primary">
                        {showDiff && item.diffUrl ? "Mapa Diff ×25 (Ruído + Pixels)" : `Único · ${item.outWidth}×${item.outHeight}`}
                      </span>
                      <img
                        src={showDiff && item.diffUrl ? item.diffUrl : item.previewUrl}
                        alt={item.outputName}
                        className="w-full h-32 object-cover rounded-lg border border-primary/40 bg-black/40"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                    <span className="truncate font-medium text-foreground">{item.outputName}</span>
                    <span className="shrink-0 font-mono">
                      {item.modifiedRatio > 0 ? `${(item.modifiedRatio * 100).toFixed(1)}% px · ` : ""}
                      dHash {item.perceptualDistance}/64 · {formatBytes(item.outSize)}
                    </span>
                  </div>

                  <HashDiffRow origHash={item.origHash} outHash={item.outHash} />

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="w-full h-8 text-xs gap-1.5 border-primary/40 text-primary hover:bg-primary/10"
                    onClick={() => triggerBlobDownload(item.blob, item.outputName)}
                  >
                    <Download className="h-3.5 w-3.5" /> Baixar {item.outputName}
                  </Button>
                </article>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
