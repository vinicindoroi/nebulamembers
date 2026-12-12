import { useEffect, useMemo, useRef, useState } from "react";
import {
  Archive,
  Check,
  Copy,
  Download,
  Eye,
  FileCode2,
  Loader2,
  RefreshCw,
  Shield,
  Sparkles,
  Type,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  formatBytes,
  randomSeed,
  uniqueizeText,
  type UniqueizerMode,
} from "@/lib/criativo/core";
import { stripImageMetadataFile } from "@/lib/criativo/image-processor";
import { stripMediaMetadataFile } from "@/lib/criativo/ffmpeg-processor";
import { downloadItemsAsZip, HashDiffRow, ModeSelector, triggerBlobDownload } from "./shared";

export function CriativoTextPanel({
  onProcessedCount,
}: {
  onProcessedCount?: (delta: number) => void;
}) {
  const [input, setInput] = useState("Ganhe dinheiro avaliando vídeos online");
  const [mode, setMode] = useState<UniqueizerMode>("normal");
  const [seed, setSeed] = useState<number>(() => randomSeed());
  const [highlightHomoglyphs, setHighlightHomoglyphs] = useState(true);
  const [copied, setCopied] = useState(false);

  const fileRef = useRef<HTMLInputElement>(null);

  const result = useMemo(
    () => uniqueizeText(input, { mode, seed }),
    [input, mode, seed],
  );

  const replacedSet = useMemo(() => new Set(result.replacedIndices), [result.replacedIndices]);

  const handleCopy = () => {
    if (!result.output) return;
    void navigator.clipboard.writeText(result.output);
    setCopied(true);
    onProcessedCount?.(1);
    toast.success("Texto com homóglifos copiado! Visualmente idêntico, hash/Unicode únicos.");
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      <section className="nb-panel p-5 space-y-4 lg:col-span-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Type className="h-4 w-4 text-primary" />
            <h2 className="text-sm font-semibold">Homóglifos Unicode</h2>
          </div>
          <span className="text-[10px] font-mono text-muted-foreground">Máx. 50.000 chars</span>
        </div>

        <ModeSelector
          value={mode}
          onChange={setMode}
          descriptions={{
            basic: "Substitui ~30% das letras elegíveis aleatoriamente (cirílico/grego/armênio).",
            normal: "Substitui ~60% das letras elegíveis — equilíbrio ideal para headlines e copys.",
            aggressive: "Substitui 100% das letras elegíveis mantendo leitura humana idêntica.",
          }}
        />

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-foreground">Texto original / Headline</span>
            <input
              ref={fileRef}
              type="file"
              accept=".txt,.md,.csv,text/plain"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (file) {
                  const text = await file.text();
                  setInput(text.slice(0, 50_000));
                  toast.success(`Arquivo ${file.name} carregado.`);
                }
                e.target.value = "";
              }}
            />
            <Button type="button" variant="ghost" size="sm" className="h-7 text-xs gap-1" onClick={() => fileRef.current?.click()}>
              <Upload className="h-3 w-3" /> Importar .txt
            </Button>
          </div>
          <Textarea
            rows={7}
            maxLength={50_000}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Cole aqui a headline, descrição ou copy do seu anúncio..."
            className="text-sm"
          />
          <div className="flex items-center justify-between text-[11px] text-muted-foreground font-mono">
            <span>{result.totalChars.toLocaleString("pt-BR")} / 50.000 chars</span>
            <span>{result.eligibleChars} letras elegíveis</span>
          </div>
        </div>
      </section>

      <section className="nb-panel p-5 space-y-4 lg:col-span-7">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold">Resultado Camuflado</h3>
            <p className="text-[11px] text-muted-foreground">
              {result.replacedChars} de {result.eligibleChars} caracteres trocados ({Math.round(result.ratio * 100)}%)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-2 text-xs text-muted-foreground cursor-pointer mr-1">
              <Eye className="h-3.5 w-3.5 text-primary" />
              Destacar trocas
              <Switch checked={highlightHomoglyphs} onCheckedChange={setHighlightHomoglyphs} />
            </label>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 text-xs gap-1.5"
              onClick={() => setSeed(randomSeed())}
            >
              <RefreshCw className="h-3.5 w-3.5" /> Regerar
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleCopy}
              className="h-8 px-4 text-xs gap-1.5 bg-primary text-primary-foreground"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? "Copiado!" : "Copiar resultado"}
            </Button>
          </div>
        </div>

        <div className="rounded-xl border border-primary/30 bg-background/80 p-4 min-h-[160px] max-h-[360px] overflow-y-auto text-sm leading-relaxed whitespace-pre-wrap break-words select-all">
          {highlightHomoglyphs ? (
            Array.from(result.output).map((ch, idx) =>
              replacedSet.has(idx) ? (
                <span key={idx} className="text-primary font-medium" title={`Homóglifo U+${ch.codePointAt(0)?.toString(16).toUpperCase()}`}>
                  {ch}
                </span>
              ) : (
                <span key={idx}>{ch}</span>
              ),
            )
          ) : (
            result.output
          )}
        </div>

        <p className="text-[11px] text-muted-foreground">
          O destaque em ciano é apenas visual aqui no painel — ao clicar em <strong>Copiar resultado</strong>, vai o texto puro pronto para colar no Meta/TikTok/Google Ads.
        </p>
      </section>
    </div>
  );
}

interface CleanMetadataResult {
  id: string;
  originalName: string;
  outputName: string;
  origSize: number;
  outSize: number;
  origHash: string;
  outHash: string;
  durationMs: number;
  blob: Blob;
  previewUrl: string;
}

export function CriativoMetadataPanel({
  onProcessedCount,
}: {
  onProcessedCount?: (delta: number) => void;
}) {
  const [files, setFiles] = useState<File[]>([]);
  const [processing, setProcessing] = useState(false);
  const [status, setStatus] = useState("");
  const [results, setResults] = useState<CleanMetadataResult[]>([]);

  const inputRef = useRef<HTMLInputElement>(null);
  const resultsRef = useRef<CleanMetadataResult[]>([]);
  resultsRef.current = results;

  useEffect(() => {
    return () => {
      for (const r of resultsRef.current) URL.revokeObjectURL(r.previewUrl);
    };
  }, []);

  const clearResults = () => {
    for (const r of results) URL.revokeObjectURL(r.previewUrl);
    setResults([]);
  };

  const handleStripAll = async () => {
    if (!files.length) {
      toast.error("Selecione pelo menos 1 imagem, vídeo ou áudio.");
      return;
    }
    setProcessing(true);
    clearResults();
    const out: CleanMetadataResult[] = [];

    try {
      for (let i = 0; i < files.length; i++) {
        const f = files[i];
        const isImage =
          /^image\/(png|jpeg|jpg|webp)$/i.test(f.type) || /\.(png|jpe?g|webp)$/i.test(f.name);
        setStatus(`Limpando (${i + 1}/${files.length}): ${f.name}`);

        if (isImage) {
          const r = await stripImageMetadataFile(f);
          URL.revokeObjectURL(r.originalUrl);
          out.push(r);
        } else {
          const r = await stripMediaMetadataFile(f, { onStatus: setStatus });
          URL.revokeObjectURL(r.originalUrl);
          out.push(r);
        }
      }
      setResults(out);
      onProcessedCount?.(out.length);
      toast.success(`${out.length} arquivo(s) limpo(s) sem alterar qualidade nem resolução!`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao remover metadados.");
    } finally {
      setProcessing(false);
      setStatus("");
    }
  };

  return (
    <div className="space-y-5">
      <div className="nb-panel p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <Shield className="h-4 w-4 text-primary" /> Limpeza Pura de Metadados (EXIF, C2PA, moov.udta, ID3)
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Preserva resolução, formato, codec e duração originais — apenas apaga todos os rastros de criação/câmera/GPS.
            </p>
          </div>
          <span className="text-[10px] font-mono text-muted-foreground">PNG · JPG · WEBP · MP4 · MOV · MP3 · WAV</span>
        </div>

        <div
          onClick={() => inputRef.current?.click()}
          className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-border hover:border-primary/50 hover:bg-primary/5 p-7 text-center cursor-pointer transition-colors"
        >
          <input
            ref={inputRef}
            type="file"
            multiple
            accept="image/*,video/*,audio/*"
            className="hidden"
            onChange={(e) => {
              if (e.target.files) setFiles((prev) => [...prev, ...Array.from(e.target.files!)]);
              e.target.value = "";
            }}
          />
          <div className="h-11 w-11 rounded-xl border border-primary/30 bg-primary/10 flex items-center justify-center text-primary mb-3">
            <FileCode2 className="h-5 w-5" />
          </div>
          <p className="text-sm font-medium">Arraste ou selecione múltiplos arquivos de mídia</p>
          <p className="text-xs text-muted-foreground mt-1">
            Imagens limpas via Canvas · Vídeos/Áudios limpos via FFmpeg copy (-map_metadata -1)
          </p>
        </div>

        {files.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-muted-foreground">
              {files.length} arquivo(s) · {status || "Pronto para limpar"}
            </span>
            <div className="flex items-center gap-2">
              <Button type="button" variant="ghost" size="sm" className="h-8 text-xs" onClick={() => setFiles([])}>
                Limpar
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={processing}
                onClick={handleStripAll}
                className="h-8 px-4 text-xs gap-1.5 bg-primary text-primary-foreground"
              >
                {processing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                {processing ? "Limpando..." : `Remover metadados (${files.length})`}
              </Button>
            </div>
          </div>
        )}
      </div>

      {results.length > 0 && (
        <div className="nb-panel p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">Arquivos Limpos ({results.length})</h3>
            {results.length > 1 && (
              <Button
                type="button"
                size="sm"
                className="h-8 text-xs gap-1.5 bg-primary text-primary-foreground"
                onClick={() => void downloadItemsAsZip(results, `nebula-metadata-clean-${Date.now()}.zip`)}
              >
                <Archive className="h-3.5 w-3.5" /> Baixar ZIP
              </Button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {results.map((item) => (
              <article key={item.id} className="rounded-xl border border-border bg-background/60 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold truncate">{item.outputName}</span>
                  <span className="font-mono text-[10.5px] text-muted-foreground shrink-0">
                    {formatBytes(item.origSize)} → {formatBytes(item.outSize)}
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
    </div>
  );
}
