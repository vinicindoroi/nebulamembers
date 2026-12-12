import { useState } from "react";

/**
 * Country flag as an image: Windows does not render emoji flags (they show up as "US", "NG").
 * Falls back to a small code badge when the image cannot load.
 *
 * size="sm" (default) = 20×15  –  inline labels, target-label
 * size="md"            = 28×21  –  globe hover tooltip
 * size="lg"            = 32×24  –  large display
 */
const SIZES = {
  sm: "h-[15px] w-5",
  md: "h-[21px] w-7",
  lg: "h-6 w-8",
} as const;

const FALLBACK_SIZES = {
  sm: "h-[15px] w-5 text-[8px]",
  md: "h-[21px] w-7 text-[9px]",
  lg: "h-6 w-8 text-[10px]",
} as const;

export function Flag({
  code,
  size = "sm",
  className = "",
}: {
  code: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const cc = code.toLowerCase();

  if (failed || !/^[a-z]{2}$/.test(cc)) {
    return (
      <span
        className={`inline-flex items-center justify-center rounded bg-muted font-semibold uppercase tracking-tight text-muted-foreground ${FALLBACK_SIZES[size]} ${className}`}
      >
        {code.slice(0, 2)}
      </span>
    );
  }

  return (
    <span className={`inline-block shrink-0 overflow-hidden rounded bg-black/10 ring-1 ring-white/[.08] ${SIZES[size]} ${className}`}>
      <img
        src={`https://flagcdn.com/w80/${cc}.svg`}
        alt=""
        loading="lazy"
        decoding="async"
        onError={() => setFailed(true)}
        className="h-full w-full object-cover"
      />
    </span>
  );
}
