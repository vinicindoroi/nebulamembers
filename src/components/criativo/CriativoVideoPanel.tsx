import { useEffect, useRef, useState } from "react";
import {
  Archive,
  Clapperboard,
  Download,
  Film,
  Layers,
  Loader2,
  Sparkles,
  Terminal,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Switch } from "@/components/ui/switch";
import {
  DEFAULT_VIDEO_OPTIONS,
  formatBytes,
  type PixelColor,
  type VideoUniqueizeOptions,
} from "@/lib/criativo/core";
import { uniqueizeVideoFile, type ProcessedMediaResult } from "@/lib/criativo/ffmpeg-processor";
import { downloadItemsAsZip, HashDiffRow, ModeSelector, triggerBlobDownload } from "./shared";

const PIXEL_COLORS: PixelColor[] = ["white", "red", "green", "blue", "multi"];

export function CriativoVideoPanel({
  onProcessedCount,
}: {
  onProcessedCount?: (delta: number) => void;
}) {
  const [files, setFiles] = useState<File[]>([]);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [secondVideoFile, setSecondVideoFile] = useState<File | null>(null);
  const [options, setOptions] = useState<VideoUniqueizeOptions>(DEFAULT_VIDEO_OPTIONS);

  const [processing, setProcessing] = useState(false);
  const [statusText, setStatusText] = useState("");
  const [progress, setProgress] = useState(0);
  const [logs, setLogs] = useState<string[]>([]);
  const [results, setResults] = useState<ProcessedMediaResult[]>([]);

  const inputRef = useRef<HTMLInputElement>(null);
  const coverRef = useRef<HTMLInputElement>(null);
  const secondRef = useRef<HTMLInputElement>(null);
  const resultsRef = useRef<ProcessedMediaResult[]>([]);
  resultsRef.current = results;

  useEffect(() => {
    return () => {
      for (const r of resultsRef.current) {
        URL.revokeObjectURL(r.originalUrl);
        URL.revokeObjectURL(r.previewUrl);
      }
    };
  }, []);

  const clearResults = () => {
    for (const r of results) {
      URL.revokeObjectURL(r.originalUrl);
      URL.revokeObjectURL(r.previewUrl);
    }
    setResults([]);
  };

  const handleRun = async () => {
    if (!files.length) {
      toast.error("Envie pelo menos 1 vídeo (MP4, MOV, AVI ou WMV).");
      return;
    }
    if (options.sequence && !secondVideoFile) {
      toast.error("Selecione o segundo vídeo para montar a sequência.");
      return;
    }

    setProcessing(true);
    setProgress(0);
    setLogs([]);
    clearResults();
    const done: ProcessedMediaResult[] = [];

    try {
      for (let i = 0; i < files.length; i++) {
        setStatusText(`Processando ${i + 1}/${files.length}: ${files[i].name}`);
        const res = await uniqueizeVideoFile(
          files[i],
          {
            ...options,
            hasCover: !!coverFile,
            hasSecondVideo: !!secondVideoFile,
          },
          { coverFile, secondVideoFile },
          {
            onStatus: (msg) => setStatusText(`[${i + 1}/${files.length}] ${msg}`),
            onProgress: (pct) => setProgress(pct),
            onLog: (line) => setLogs((prev) => [...prev.slice(-39), line]),
          },
        );
        done.push(res);
      }
      setResults(done);
      onProcessedCount?.(done.length);
      toast.success(`${done.length} vídeo(s) uniqueizado(s) em MP4 (H.264 + AAC)!`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao processar vídeo com FFmpeg.");
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      <section className="nb-panel p-5 space-y-4 lg:col-span-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Film className="h-4 w-4 text-primary" />
            <h2 className="text-sm font-semibold">Configuração de Vídeo</h2>
          </div>
          <span className="text-[10px] font-mono text-muted-foreground">Saída sempre .MP4</span>
        </div>

        <ModeSelector
          value={options.mode}
          onChange={(mode) => setOptions((prev) => ({ ...prev, mode }))}
          descriptions={{
            basic: "Resize -4px + re-encode H.264 (CRF 23) + remoção de metadata.",
            normal: "Resize -6/-2px + CRF 21 (+bitrate) + resample áudio 48kHz + strip metadata.",
            aggressive: "Resize -6/-6px + hue shift +10° + força H.264/AAC 48kHz + strip completo.",
          }}
        />

        {/* Cover frame */}
        <div className="space-y-2 rounded-xl border border-border/70 bg-background/40 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <Label className="text-xs font-medium flex items-center gap-1.5">
                <Layers className="h-3.5 w-3.5 text-primary" /> Cover inicial (--cover)
              </Label>
              <p className="text-[10.5px] text-muted-foreground">Frame de camuflagem de ~0.5s com letterbox no início</p>
            </div>
            <input
              ref={coverRef}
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
              <Button type="button" variant="outline" size="sm" className="h-7 text-xs" onClick={() => coverRef.current?.click()}>
                Escolher imagem
              </Button>
            )}
          </div>
          {coverFile && <p className="text-[11px] font-mono text-primary truncate">{coverFile.name}</p>}
        </div>

        {/* Sequence */}
        <div className="space-y-3 rounded-xl border border-border/70 bg-background/40 p-3.5">
          <div className="flex items-center justify-between">
            <div>
              <Label className="text-xs font-medium">Modo Sequência (--sequence)</Label>
              <p className="text-[10.5px] text-muted-foreground">Vídeo 1 + Tela preta + Segundo vídeo</p>
            </div>
            <Switch
              checked={options.sequence}
              onCheckedChange={(sequence) => setOptions((prev) => ({ ...prev, sequence }))}
            />
          </div>

          {options.sequence && (
            <div className="space-y-3 pt-2 border-t border-border/50">
              <div className="space-y-1">
                <Label className="text-[11px] text-muted-foreground">Duração da tela preta (1–3600 seg)</Label>
                <Input
                  type="number"
                  min={1}
                  max={3600}
                  value={options.blackDuration}
                  onChange={(e) =>
                    setOptions((prev) => ({
                      ...prev,
                      blackDuration: Math.max(1, Math.min(3600, Number(e.target.value) || 10)),
                    }))
                  }
                  className="h-8 text-xs font-mono"
                />
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-muted-foreground truncate">
                  {secondVideoFile ? secondVideoFile.name : "Nenhum segundo vídeo"}
                </span>
                <input
                  ref={secondRef}
                  type="file"
                  accept="video/mp4,video/quicktime,video/x-msvideo,video/x-ms-wmv,.mp4,.mov,.avi,.wmv"
                  className="hidden"
                  onChange={(e) => {
                    const picked = e.target.files?.[0];
                    if (picked) setSecondVideoFile(picked);
                    e.target.value = "";
                  }}
                />
                <Button type="button" variant="outline" size="sm" className="h-7 text-xs shrink-0" onClick={() => secondRef.current?.click()}>
                  {secondVideoFile ? "Trocar vídeo 2" : "Selecionar vídeo 2"}
                </Button>
              </div>
            </div>
          )}
        </div>

        {/* Pixels per frame */}
        <div className="space-y-2.5 rounded-xl border border-border/70 bg-background/40 p-3.5">
          <div className="flex items-center justify-between">
            <div>
              <Label className="text-xs font-medium">Pixels por frame (drawbox)</Label>
              <p className="text-[10.5px] text-muted-foreground">Aplica micro-pontos em todos os frames do vídeo</p>
            </div>
            <Switch
              checked={options.pixels}
              onCheckedChange={(pixels) => setOptions((prev) => ({ ...prev, pixels }))}
            />
          </div>

          {options.pixels && (
            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-border/50">
              <div>
                <Label className="text-[10px] text-muted-foreground">Qtd</Label>
                <Input
                  type="number"
                  min={1}
                  max={200}
                  value={options.pixelCount}
                  onChange={(e) =>
                    setOptions((prev) => ({ ...prev, pixelCount: Math.max(1, Math.min(200, Number(e.target.value) || 24)) }))
                  }
                  className="h-8 text-xs font-mono"
                />
              </div>
              <div>
                <Label className="text-[10px] text-muted-foreground">Tam (px)</Label>
                <Input
                  type="number"
                  min={0.5}
                  max={4}
                  step={0.5}
                  value={options.pixelSize}
                  onChange={(e) =>
                    setOptions((prev) => ({ ...prev, pixelSize: Math.max(0.5, Math.min(4, Number(e.target.value) || 1)) }))
                  }
                  className="h-8 text-xs font-mono"
                />
              </div>
              <div>
                <Label className="text-[10px] text-muted-foreground">Cor</Label>
                <select
                  value={options.pixelColor}
                  onChange={(e) => setOptions((prev) => ({ ...prev, pixelColor: e.target.value as PixelColor }))}
                  className="w-full h-8 rounded-md border border-input bg-background px-2 text-xs"
                >
                  {PIXEL_COLORS.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}
        </div>

        {/* Anti-PDQ Video */}
        <div className="space-y-2.5 rounded-xl border border-primary/25 bg-primary/5 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <Label className="text-xs font-semibold">Blindagem Anti-PDQ Vídeo</Label>
              <p className="text-[10.5px] text-muted-foreground">Zoom 2.5% + crop assimétrico + ajuste sutil de cor/brilho</p>
            </div>
            <Switch
              checked={!!options.antiPdq}
              onCheckedChange={(antiPdq) => setOptions((prev) => ({ ...prev, antiPdq }))}
            />
          </div>
          <div className="flex items-center justify-between gap-2 pt-1 border-t border-border/50">
            <Label className="text-[11px] text-muted-foreground">Espelhar horizontal (hflip — só vídeos sem texto)</Label>
            <Switch
              checked={!!options.flipHorizontal}
              onCheckedChange={(flipHorizontal) => setOptions((prev) => ({ ...prev, flipHorizontal }))}
            />
          </div>
        </div>
      </section>

      <section className="space-y-5 lg:col-span-7">
        <div className="nb-panel p-5 space-y-4">
          <div
            onClick={() => inputRef.current?.click()}
            className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-border hover:border-primary/50 hover:bg-primary/5 p-7 text-center cursor-pointer transition-colors"
          >
            <input
              ref={inputRef}
              type="file"
              multiple
              accept="video/mp4,video/quicktime,video/x-msvideo,video/x-ms-wmv,.mp4,.mov,.avi,.wmv"
              className="hidden"
              onChange={(e) => {
                if (e.target.files) setFiles((prev) => [...prev, ...Array.from(e.target.files!)]);
                e.target.value = "";
              }}
            />
            <div className="h-11 w-11 rounded-xl border border-primary/30 bg-primary/10 flex items-center justify-center text-primary mb-3">
              <Upload className="h-5 w-5" />
            </div>
            <p className="text-sm font-medium">Selecione vídeos para uniqueizar via FFmpeg WASM</p>
            <p className="text-xs text-muted-foreground mt-1">
              Suporta MP4, MOV, AVI e WMV · 100% processado no seu navegador
            </p>
          </div>

          {files.length > 0 && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-muted-foreground">{files.length} vídeo(s) selecionado(s)</span>
                <div className="flex items-center gap-2">
                  <Button type="button" variant="ghost" size="sm" className="h-8 text-xs" onClick={() => setFiles([])}>
                    Limpar
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={processing}
                    onClick={handleRun}
                    className="h-8 px-4 text-xs gap-1.5 bg-primary text-primary-foreground"
                  >
                    {processing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                    {processing ? "Processando vídeo..." : "Uniqueizar Vídeo(s)"}
                  </Button>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {files.map((f, i) => (
                  <span key={`${f.name}-${i}`} className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background/70 px-2 py-1 text-[11px]">
                    <Clapperboard className="h-3 w-3 text-primary" />
                    <span className="max-w-[180px] truncate">{f.name}</span>
                    <span className="font-mono text-[10px] text-muted-foreground">{formatBytes(f.size)}</span>
                  </span>
                ))}
              </div>
            </div>
          )}

          {(processing || logs.length > 0) && (
            <div className="rounded-xl border border-border bg-background/70 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-foreground font-medium truncate">{statusText || "FFmpeg WASM"}</span>
                <span className="font-mono text-primary">{progress}%</span>
              </div>
              <Progress value={progress} className="h-1.5" />
              {logs.length > 0 && (
                <details className="text-[11px]">
                  <summary className="cursor-pointer inline-flex items-center gap-1.5 text-muted-foreground hover:text-foreground">
                    <Terminal className="h-3 w-3" /> Ver log técnico FFmpeg ({logs.length})
                  </summary>
                  <pre className="mt-2 max-h-36 overflow-y-auto rounded-lg bg-black/50 p-2.5 font-mono text-[10px] text-muted-foreground whitespace-pre-wrap">
                    {logs.join("\n")}
                  </pre>
                </details>
              )}
            </div>
          )}
        </div>

        {results.length > 0 && (
          <div className="nb-panel p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold">Vídeos Prontos ({results.length})</h3>
              {results.length > 1 && (
                <Button
                  type="button"
                  size="sm"
                  className="h-8 text-xs gap-1.5 bg-primary text-primary-foreground"
                  onClick={() => void downloadItemsAsZip(results, `nebula-videos-${Date.now()}.zip`)}
                >
                  <Archive className="h-3.5 w-3.5" /> Baixar ZIP
                </Button>
              )}
            </div>
            <div className="space-y-4">
              {results.map((item) => (
                <article key={item.id} className="rounded-xl border border-border bg-background/60 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-foreground">{item.outputName}</span>
                    <span className="font-mono text-[11px] text-muted-foreground">
                      {item.width}×{item.height} · {formatBytes(item.outSize)} · {(item.durationMs / 1000).toFixed(1)}s
                    </span>
                  </div>

                  <video
                    controls
                    src={item.previewUrl}
                    className="w-full max-h-[340px] rounded-lg border border-primary/30 bg-black"
                  />

                  <HashDiffRow origHash={item.origHash} outHash={item.outHash} />

                  <Button
                    type="button"
                    size="sm"
                    onClick={() => triggerBlobDownload(item.blob, item.outputName)}
                    className="w-full h-9 text-xs gap-1.5 bg-primary text-primary-foreground"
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
