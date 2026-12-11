/**
 * Desfoque progressivo: camadas de backdrop-filter com máscaras escalonadas, do nítido (topo)
 * ao bem desfocado (base). Posicione dentro de um elemento `relative` com overflow escondido.
 */
const LAYERS = [0.5, 1, 2, 4, 8, 16, 32];

export function ProgressiveBlur({ className = "", tint = true }: { className?: string; tint?: boolean }) {
  return (
    <div className={`pblur ${className}`} aria-hidden>
      {LAYERS.map((px, i) => (
        <div key={px} className="pblur-layer" style={{ ["--b" as string]: `${px}px`, ["--i" as string]: i }} />
      ))}
      {tint && <div className="pblur-tint" />}
    </div>
  );
}
