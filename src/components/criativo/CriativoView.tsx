import { useState } from "react";
import {
  FileCode2,
  Film,
  Image as ImageIcon,
  Music2,
  ShieldCheck,
  Terminal,
  Type,
  Wand2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { BetaBadge, PageHeader } from "@/components/members/PageHeader";
import { buildUniqueizePythonScript } from "@/lib/criativo/core";
import { CriativoAudioPanel } from "./CriativoAudioPanel";
import { CriativoImagePanel } from "./CriativoImagePanel";
import { CriativoMetadataPanel, CriativoTextPanel } from "./CriativoTextMetaPanel";
import { CriativoVideoPanel } from "./CriativoVideoPanel";
import { triggerBlobDownload } from "./shared";

type CriativoTab = "image" | "video" | "audio" | "text" | "metadata";

const TABS: Array<{ id: CriativoTab; label: string; icon: typeof ImageIcon; hint: string }> = [
  { id: "image", label: "Imagem", icon: ImageIcon, hint: "Noise + Resize -4px + Pixels" },
  { id: "video", label: "Vídeo", icon: Film, hint: "FFmpeg + Cover + Sequência" },
  { id: "audio", label: "Áudio", icon: Music2, hint: "Re-encode + Bg + Pitch" },
  { id: "text", label: "Texto", icon: Type, hint: "Homóglifos Unicode" },
  { id: "metadata", label: "Metadata", icon: FileCode2, hint: "Strip EXIF / C2PA / ID3" },
];

export function CriativoView() {
  const [activeTab, setActiveTab] = useState<CriativoTab>("image");
  const [sessionCount, setSessionCount] = useState(0);

  const handleDownloadCli = () => {
    const script = buildUniqueizePythonScript();
    triggerBlobDownload(new Blob([script], { type: "text/x-python;charset=utf-8" }), "uniqueize.py");
    toast.success("Script CLI uniqueize.py baixado! Rode com: python3 uniqueize.py <modo> <arquivos>");
  };

  return (
    <div className="space-y-6 pb-10">
      <PageHeader
        icon={Wand2}
        eyebrow="CRIATIVOS & CAMUFLAGEM"
        title="Criativo"
        badge={<BetaBadge />}
        subtitle="Uniqueize imagens, vídeos, áudios, copys e metadados direto no navegador para evitar detecção de duplicata em Meta, TikTok e Google Ads."
        actions={
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleDownloadCli}
            className="h-9 gap-1.5 text-xs border-primary/40 bg-primary/10 text-primary hover:bg-primary/20"
          >
            <Terminal className="h-3.5 w-3.5" /> Baixar CLI (uniqueize.py)
          </Button>
        }
      />

      {/* Nebula Telemetry Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="nb-tile">
          <div className="text-[11px] uppercase tracking-wider text-muted-foreground">Módulos ativos</div>
          <div className="mt-1 text-xl font-semibold tabular-nums text-primary">5 / 5</div>
          <div className="mt-0.5 text-[11px] text-muted-foreground">Imagem · Vídeo · Áudio · Texto · Meta</div>
        </div>
        <div className="nb-tile">
          <div className="text-[11px] uppercase tracking-wider text-muted-foreground">Privacidade</div>
          <div className="mt-1 text-xl font-semibold text-foreground inline-flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4 text-primary" /> 100% Local
          </div>
          <div className="mt-0.5 text-[11px] text-muted-foreground">Seus arquivos não saem do navegador</div>
        </div>
        <div className="nb-tile">
          <div className="text-[11px] uppercase tracking-wider text-muted-foreground">Calibragem Noise</div>
          <div className="mt-1 text-xl font-semibold tabular-nums text-foreground">~76%</div>
          <div className="mt-0.5 text-[11px] text-muted-foreground">Subpixels alterados (+1/+2) em N6</div>
        </div>
        <div className="nb-tile nb-tile-accent">
          <div className="text-[11px] uppercase tracking-wider text-muted-foreground">Gerados na sessão</div>
          <div className="mt-1 text-xl font-semibold tabular-nums text-primary">{sessionCount}</div>
          <div className="mt-0.5 text-[11px] text-muted-foreground">Cada execução gera hash SHA-256 novo</div>
        </div>
      </div>

      {/* Module Switcher */}
      <div className="nb-panel p-2">
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-left transition-all border ${
                  active
                    ? "bg-primary/15 border-primary/45 text-foreground shadow-sm"
                    : "bg-transparent border-transparent text-muted-foreground hover:text-foreground hover:bg-background/50"
                }`}
              >
                <span
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${
                    active
                      ? "border-primary/40 bg-primary/15 text-primary"
                      : "border-border/70 bg-background/50 text-muted-foreground"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                </span>
                <span className="min-w-0">
                  <span className="block text-xs font-semibold truncate">{tab.label}</span>
                  <span className="block text-[10px] text-muted-foreground truncate">{tab.hint}</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Panel */}
      {activeTab === "image" && (
        <CriativoImagePanel onProcessedCount={(n) => setSessionCount((c) => c + n)} />
      )}
      {activeTab === "video" && (
        <CriativoVideoPanel onProcessedCount={(n) => setSessionCount((c) => c + n)} />
      )}
      {activeTab === "audio" && (
        <CriativoAudioPanel onProcessedCount={(n) => setSessionCount((c) => c + n)} />
      )}
      {activeTab === "text" && (
        <CriativoTextPanel onProcessedCount={(n) => setSessionCount((c) => c + n)} />
      )}
      {activeTab === "metadata" && (
        <CriativoMetadataPanel onProcessedCount={(n) => setSessionCount((c) => c + n)} />
      )}
    </div>
  );
}
