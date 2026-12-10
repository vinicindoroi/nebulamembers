import { useState } from "react";

/**
 * Country flag as an image: Windows does not render emoji flags (they show up as "US", "NG").
 * Falls back to a small code badge when the image cannot load.
 */
export function Flag({ code, className = "" }: { code: string; className?: string }) {
  const [failed, setFailed] = useState(false);
  const cc = code.toLowerCase();
  if (failed || !/^[a-z]{2}$/.test(cc)) {
    return (
      <span className={`inline-flex h-[14px] w-5 items-center justify-center rounded-[3px] bg-muted text-[8px] font-semibold uppercase tracking-tight text-muted-foreground ${className}`}>
        {code.slice(0, 2)}
      </span>
    );
  }
  return (
    <img
      src={`https://flagcdn.com/${cc}.svg`}
      alt=""
      width={20}
      height={14}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
      className={`inline-block h-[14px] w-5 shrink-0 rounded-[3px] object-cover shadow-[0_0_0_1px_rgb(255_255_255/0.08)] ${className}`}
    />
  );
}
