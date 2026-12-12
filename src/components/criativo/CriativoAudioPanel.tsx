import { useEffect, useRef, useState } from "react";
import { Download, Loader2, Music2, Sparkles, Upload, Volume2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import {
  DEFAULT_AUDIO_OPTIONS,
  formatBytes,
  type AudioUniqueizeOptions,
} from "@/lib/criativo/core";
import { uniqueizeAudioFile, type ProcessedMediaResult } from "@/lib/criativo/ffmpeg-processor";
import { HashDiffRow, ModeSelector, triggerBlobDownload } from "./shared";

export function CriativoAudioPanel({
  onProcessedCount,
}: {
  onProcessedCount?: (delta: number) => void;
}) {
  const [files, setFiles] = useState<File[]>([]);
  const [backgroundFile, setBackgroundFile] = useState<File | null>(null);
  const [options, setOptions] = useState<AudioUniqueizeOptions>(DEFAULT_AUDIO_OPTIONS);
  const [processing, setProcessing] = useState(false);
  const [status, setStatus] = useState("");
  const [progress, setProgress] = useState(0);
  const [results, setResults] = useState<ProcessedMediaResult[]>([]);

  const inputRef = useRef<HTMLInputElement>(null);
  const bgRef = useRef<HTMLInputElement>(null);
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
      toast.error("Envie pelo menos 1 arquivo de áudio (MP3, WAV, M4A, MP4 ou MOV).");
      return;
    }
    setProcessing(true);
    setProgress(0);
    clearResults();
    const out: ProcessedMediaResult[] = [];

    try {
      for (let i = 0; i < files.length; i++) {
        const res = await uniqueizeAudioFile(
          files[i],
          { ...options, hasBackground: !!backgroundFile },
          backgroundFile,
          {
            onStatus: (msg) => setStatus(`[${i + 1}/${files.length}] ${msg}`),
            onProgress: (pct) => setProgress(pct),
          },
        );
        out.push(res);
      }
      setResults(out);
      onProcessedCount?.(out.length);
      toast.success(`${out.length} áudio(s) uniqueizado(s) com metadados removidos!`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao processar áudio.");
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      <section className="nb-panel p-5 space-y-4 lg:col-span-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Music2 className="h-4 w-4 text-primary" />
            <h2 className="text-sm font-semibold">Configuração de Áudio</h2>
          </div>
          <span className="text-[10px] font-mono text-muted-foreground">MP3 · WAV · M4A · MP4</span>
        </div>

        <ModeSelector
          value={options.mode}
          onChange={(mode) => setOptions((prev) => ({ ...prev, mode }))}
          descriptions={{
            basic: "Re-encode limpo (128k) + remoção completa de tags ID3/metadata.",
            normal: "Re-encode com bitrate alterado (160k) + mixagem sutil opcional + strip ID3.",
            aggressive: "Bitrate 192k + pitch shift mínimo (+0.5%) + mixagem opcional + strip completo.",
          }}
        />

        <div className="space-y-2.5 rounded-xl border border-border/70 bg-background/40 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <Label className="text-xs font-medium flex items-center gap-1.5">
                <Volume2 className="h-3.5 w-3.5 text-primary" /> Background white-noise (--background)
              </Label>
              <p className="text-[10.5px] text-muted-foreground">
                Mixado em loop sob o áudio principal com volume a 10%
              </p>
            </div>
            <input
              ref={bgRef}
              type="file"
              accept="audio/*,.mp3,.wav,.m4a"
              className="hidden"
              onChange={(e) => {
                const picked = e.target.files?.[0];
                if (picked) setBackgroundFile(picked);
                e.target.value = "";
              }}
            />
            {backgroundFile ? (
              <Button type="button" variant="ghost" size="sm" className="h-7 text-xs text-destructive" onClick={() => setBackgroundFile(null)}>
                Remover
              </Button>
            ) : (
              <Button type="button" variant="outline" size="sm" className="h-7 text-xs" onClick={() => bgRef.current?.click()}>
                Escolher áudio
              </Button>
            )}
          </div>
          {backgroundFile && <p className="text-[11px] font-mono text-primary truncate">{backgroundFile.name}</p>}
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
              accept="audio/*,.mp3,.wav,.m4a,.mp4,.mov"
              className="hidden"
              onChange={(e) => {
                if (e.target.files) setFiles((prev) => [...prev, ...Array.from(e.target.files!)]);
                e.target.value = "";
              }}
            />
            <div className="h-11 w-11 rounded-xl border border-primary/30 bg-primary/10 flex items-center justify-center text-primary mb-3">
              <Upload className="h-5 w-5" />
            </div>
            <p className="text-sm font-medium">Selecione áudios para camuflar assinatura sonora</p>
            <p className="text-xs text-muted-foreground mt-1">
              Output mantém o formato original · Tags ID3 removidas
            </p>
          </div>

          {files.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-muted-foreground">{files.length} arquivo(s) na fila</span>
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
                  {processing ? "Processando..." : "Uniqueizar Áudio(s)"}
                </Button>
              </div>
            </div>
          )}

          {processing && (
            <div className="rounded-xl border border-border bg-background/70 p-3.5 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="truncate">{status}</span>
                <span className="font-mono text-primary">{progress}%</span>
              </div>
              <Progress value={progress} className="h-1.5" />
            </div>
          )}
        </div>

        {results.length > 0 && (
          <div className="nb-panel p-5 space-y-4">
            <h3 className="text-sm font-semibold">Áudios Processados ({results.length})</h3>
            <div className="space-y-3.5">
              {results.map((item) => (
                <article key={item.id} className="rounded-xl border border-border bg-background/60 p-4 space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-foreground">{item.outputName}</span>
                    <span className="font-mono text-[11px] text-muted-foreground">
                      {formatBytes(item.outSize)} · {(item.durationMs / 1000).toFixed(1)}s
                    </span>
                  </div>
                  <audio controls src={item.previewUrl} className="w-full" />
                  <HashDiffRow origHash={item.origHash} outHash={item.outHash} />
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => triggerBlobDownload(item.blob, item.outputName)}
                    className="w-full h-8 text-xs gap-1.5 bg-primary text-primary-foreground"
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
