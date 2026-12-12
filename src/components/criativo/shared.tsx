import JSZip from "jszip";
import { Check, Copy, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import type { UniqueizerMode } from "@/lib/criativo/core";

export function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export async function downloadItemsAsZip(
  items: Array<{ outputName: string; blob: Blob }>,
  zipFilename: string,
) {
  const zip = new JSZip();
  for (const item of items) {
    zip.file(item.outputName, item.blob);
  }
  const archive = await zip.generateAsync({ type: "blob" });
  triggerBlobDownload(archive, zipFilename);
}

const MODE_LABELS: Record<UniqueizerMode, string> = {
  basic: "Basic",
  normal: "Normal",
  aggressive: "Aggressive",
};

export function ModeSelector({
  value,
  onChange,
  descriptions,
}: {
  value: UniqueizerMode;
  onChange: (mode: UniqueizerMode) => void;
  descriptions: Record<UniqueizerMode, string>;
}) {
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-border bg-background/60 p-1">
        {(["basic", "normal", "aggressive"] as UniqueizerMode[]).map((mode) => {
          const active = value === mode;
          return (
            <button
              key={mode}
              type="button"
              onClick={() => onChange(mode)}
              className={`rounded-lg px-3 py-2 text-xs font-semibold transition-all ${
                active
                  ? "bg-primary/15 text-primary border border-primary/40 shadow-sm"
                  : "text-muted-foreground hover:text-foreground border border-transparent"
              }`}
            >
              {MODE_LABELS[mode]}
            </button>
          );
        })}
      </div>
      <p className="text-[11px] text-muted-foreground leading-relaxed">{descriptions[value]}</p>
    </div>
  );
}

export function HashDiffRow({
  origHash,
  outHash,
}: {
  origHash: string;
  outHash: string;
}) {
  const [copied, setCopied] = useState(false);
  const changed = origHash !== outHash;

  return (
    <div className="rounded-lg border border-border/70 bg-background/60 px-2.5 py-2 text-[11px] space-y-1">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1 font-medium text-primary">
          <ShieldCheck className="h-3.5 w-3.5" />
          {changed ? "SHA-256 único gerado" : "Processado"}
        </span>
        <button
          type="button"
          onClick={() => {
            void navigator.clipboard.writeText(outHash);
            setCopied(true);
            toast.success("Hash SHA-256 copiado!");
            window.setTimeout(() => setCopied(false), 1400);
          }}
          className="inline-flex items-center gap-1 text-[10px] text-muted-foreground hover:text-foreground"
        >
          {copied ? <Check className="h-3 w-3 text-primary" /> : <Copy className="h-3 w-3" />}
          Copiar hash
        </button>
      </div>
      <div className="grid grid-cols-1 gap-0.5 font-mono text-[10px] text-muted-foreground">
        <span className="truncate">De: {origHash.slice(0, 24)}...</span>
        <span className="truncate text-primary/90">Para: {outHash.slice(0, 24)}...</span>
      </div>
    </div>
  );
}
