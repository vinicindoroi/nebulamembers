// Browser-only: imports the WebGL globe. Load with React.lazy behind <ClientOnly>.
import moonMap from "@/assets/moon-map.jpg";
import { createMoonRenderer } from "./moon-sphere";
import { useEffect, useRef, useState } from "react";
import createGlobe from "cobe";
import { projectGlobePoint } from "@/lib/globe-projection";
import { windowLabel, type SalesWindow } from "@/lib/stripe-sales";
import { countryName, flag, money } from "./format";

export type GlobePoint = { location: [number, number]; weight: number; kind?: "sale" | "visit"; country?: string; revenue?: number; orders?: number };

/** Resolve any CSS color (oklch, var-based…) to 0..1 RGB through a 1px canvas. */
function cssToRgb(color: string): [number, number, number] {
  const c = document.createElement("canvas");
  c.width = c.height = 1;
  const ctx = c.getContext("2d");
  if (!ctx) return [0.5, 0.5, 0.5];
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 1, 1);
  const d = ctx.getImageData(0, 0, 1, 1).data;
  return [(d[0] ?? 0) / 255, (d[1] ?? 0) / 255, (d[2] ?? 0) / 255];
}

function token(name: string) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const TILT_MAX = 1.35;

const mix = (a: [number, number, number], b: [number, number, number], t: number): [number, number, number] =>
  [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

export default function SalesGlobe({ points, focus, currency, period }: { points: GlobePoint[]; focus: [number, number] | null; currency: string | null; period: SalesWindow }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const moonRef = useRef<HTMLDivElement>(null);
  const moonCanvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const popupRef = useRef<HTMLDivElement>(null);
  const [hovered, setHovered] = useState<GlobePoint | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    setHovered(null);
    let active: GlobePoint | null = null;
    let pointer: { x: number; y: number } | null = null;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let size = wrap.offsetWidth || 360;

    const bg = cssToRgb(token("--background") || "#111");
    const isDark = 0.2126 * bg[0] + 0.7152 * bg[1] + 0.0722 * bg[2] < 0.5;
    const primary = cssToRgb(token("--primary") || "#7dd");
    const muted = cssToRgb(token("--muted-foreground") || "#888");

    const sale = cssToRgb(token("--globe-sale") || "#3b82f6");
    const maxOf = (k: "sale" | "visit") => Math.max(1, ...points.filter((p) => (p.kind ?? "sale") === k).map((p) => p.weight));
    const max = { sale: maxOf("sale"), visit: maxOf("visit") };
    const baseColor: [number, number, number] = isDark ? mix([0.2, 0.2, 0.2], primary, 0.18) : mix([0.94, 0.94, 0.94], primary, 0.12);
    const fadeTo: [number, number, number] = isDark ? mix([0.03, 0.04, 0.04], primary, 0.1) : baseColor;
    // "Live sales" effect: every country rests as a dim dot and flashes at its own organic rhythm,
    // like a sale popping up there. Countries that sell more flash more often.
    const rand = (n: number) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
    // Sales flash in blue, live visits in cyan (primary).
    const sized = points.map((p, i) => {
      const kind = p.kind ?? "sale";
      const w = p.weight / max[kind];
      const base = kind === "sale" ? sale : primary;
      return {
        location: p.location, seed: i + 1, base,
        core: (kind === "sale" ? 0.022 : 0.016) + (kind === "sale" ? 0.04 : 0.03) * w,
        period: (kind === "sale" ? 5200 : 3200) - (kind === "sale" ? 3400 : 2000) * w,
        dim: mix(base, fadeTo, 0.55),
        bright: mix(base, [1, 1, 1], isDark ? 0.45 : 0.1),
      };
    });
    const FLASH = 900; // ms a flash lasts
    const pulseMarkers = (t: number) => {
      const glows: Array<{ location: [number, number]; size: number; color: [number, number, number] }> = [];
      const cores: typeof glows = [];
      for (const m of sized) {
        const cycle = Math.floor(t / m.period + rand(m.seed));
        const start = (cycle - rand(m.seed)) * m.period + rand(m.seed * 31 + cycle) * (m.period - FLASH);
        const e = t - start;
        const k = e >= 0 && e < FLASH ? e / FLASH : -1;         // 0..1 while flashing
        if (k < 0) {
          cores.push({ location: m.location, size: m.core * 0.75, color: m.dim });
          continue;
        }
        const pop = Math.sin(Math.PI * Math.min(1, k * 1.6));  // fast rise, quick fall
        glows.push({ location: m.location, size: m.core * (1.4 + 2.2 * k), color: mix(m.base, fadeTo, Math.min(1, k * 1.15)) });
        cores.push({ location: m.location, size: m.core * (0.75 + 0.75 * pop), color: mix(m.dim, m.bright, pop) });
      }
      return [...glows, ...cores];
    };
    const markers = pulseMarkers(performance.now());

    // Start facing the best-selling country (cobe: phi rotates around Y, theta tilts).
    const phi = focus ? -((focus[1] * Math.PI) / 180) - Math.PI / 2 : 0;
    const theta = focus ? clamp((focus[0] * Math.PI) / 180 * 0.6, -0.6, 0.6) : 0.25;

    const globe = createGlobe(canvas, {
      devicePixelRatio: dpr,
      width: size * dpr,
      height: size * dpr,
      phi,
      theta,
      dark: isDark ? 1 : 0,
      diffuse: isDark ? 1.6 : 1.2,
      mapSamples: 20000,
      mapBrightness: isDark ? 7 : 8,
      mapBaseBrightness: isDark ? 0.02 : 0,
      baseColor,
      markerColor: primary,
      glowColor: isDark ? mix([0.05, 0.05, 0.05], primary, 0.32) : mix(muted, primary, 0.4),
      markers,
      markerElevation: 0.02,
      opacity: 0.96,
    });

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // Drag to explore every country; otherwise a slow auto-spin plus a gentle turn toward the cursor.
    let spin = phi;            // accumulated horizontal rotation (drag + auto-spin + inertia)
    let tilt = theta;          // accumulated vertical tilt (drag + inertia)
    let offPhi = 0, offTheta = 0;   // eased hover parallax
    let tgtPhi = 0, tgtTheta = 0;   // hover targets
    let speed = 0.0018, tgtSpeed = 0.0018;
    let velPhi = 0, velTheta = 0;   // rad per frame, kept after release for inertia
    let dragging = false;
    let lastX = 0, lastY = 0, lastT = 0;

    const pickCountry = () => {
      let next: GlobePoint | null = null;
      let distance = Math.max(22, size * 0.055);
      if (pointer && !dragging) {
        for (const point of points) {
          if (!point.country) continue;
          const projected = projectGlobePoint(point.location, spin + offPhi, clamp(tilt + offTheta, -1.4, 1.4), size);
          if (!projected.visible) continue;
          const delta = Math.hypot(projected.x - pointer.x, projected.y - pointer.y);
          if (delta < distance) { next = point; distance = delta; }
        }
      }
      if (next?.country !== active?.country) {
        active = next;
        setHovered(next);
      }
      const popup = popupRef.current;
      if (active && pointer && popup) {
        popup.style.left = `${clamp(pointer.x - 112, 8, Math.max(8, size - 232))}px`;
        popup.style.top = `${pointer.y > 145 ? pointer.y - popup.offsetHeight - 18 : pointer.y + 24}px`;
      }
    };

    const onDown = (e: PointerEvent) => {
      dragging = true;
      pointer = null;
      pickCountry();
      lastX = e.clientX;
      lastY = e.clientY;
      lastT = performance.now();
      velPhi = 0;
      velTheta = 0;
      tgtPhi = 0;
      tgtTheta = 0;
      try { wrap.setPointerCapture(e.pointerId); } catch { /* capture is best-effort */ }
      wrap.style.cursor = "grabbing";
      e.preventDefault();
    };

    const onMove = (e: PointerEvent) => {
      if (dragging) {
        const now = performance.now();
        const dt = Math.max(8, now - lastT);
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        lastX = e.clientX;
        lastY = e.clientY;
        lastT = now;
        const k = 0.0062;
        spin += dx * k;
        tilt = clamp(tilt + dy * k * 0.75, -TILT_MAX, TILT_MAX);
        velPhi = (dx * k) / dt * 16;
        velTheta = (dy * k * 0.75) / dt * 16;
        return;
      }
      const r = wrap.getBoundingClientRect();
      pointer = { x: e.clientX - r.left, y: e.clientY - r.top };
      pickCountry();
      if (active) {
        tgtPhi = offPhi;
        tgtTheta = offTheta;
        tgtSpeed = 0;
        return;
      }
      const x = ((e.clientX - r.left) / r.width) * 2 - 1;   // -1..1
      const y = ((e.clientY - r.top) / r.height) * 2 - 1;
      tgtPhi = x * 0.6;
      tgtTheta = y * 0.35;
      tgtSpeed = 0.0006;               // nearly pause the spin while the user explores
    };

    const onUp = (e: PointerEvent) => {
      if (!dragging) return;
      dragging = false;
      try { wrap.releasePointerCapture(e.pointerId); } catch { /* already released */ }
      wrap.style.cursor = "grab";
    };

    const onLeave = () => {
      pointer = null;
      active = null;
      setHovered(null);
      if (dragging) return;
      tgtPhi = 0;
      tgtTheta = 0;
      tgtSpeed = 0.0018;
    };

    wrap.addEventListener("pointerdown", onDown);
    wrap.addEventListener("pointermove", onMove);
    wrap.addEventListener("pointerleave", onLeave);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);

    // Decorative moon on a tilted elliptical orbit; passes behind the planet on the far side.
    let moonA = 0.6;
    const moonGl = moonCanvasRef.current ? createMoonRenderer(moonCanvasRef.current, moonMap) : null;
    let moonFrame = 0;
    const placeMoon = () => {
      const moon = moonRef.current;
      if (!moon) return;
      const r = size * 0.56;
      const depth = Math.sin(moonA);            // >0 in front, <0 behind
      const x = Math.cos(moonA) * r;
      const y = depth * r * 0.26 - Math.cos(moonA) * r * 0.12;
      const scale = 0.78 + (depth + 1) * 0.16;
      moon.style.transform = `translate(-50%, -50%) translate(${x}px, ${y}px) scale(${scale})`;
      moon.style.zIndex = depth > 0 ? "20" : "0";
      // Behind the planet: dim into its shadow; deepest when nearly eclipsed behind the disc.
      const behind = Math.max(0, -depth);
      const eclipse = behind * Math.max(0, 1 - Math.abs(Math.cos(moonA)) * 1.6);
      moon.style.filter = `brightness(${(1 - behind * 0.55 - eclipse * 0.35).toFixed(3)}) saturate(${(1 - behind * 0.5).toFixed(3)})`;
      moon.style.opacity = String(1 - behind * 0.35 - eclipse * 0.4);
      // Sun fixed in the scene (front-left), so the lit face shifts as the moon orbits.
      if (reduce || moonFrame++ % 2 === 0) moonGl?.draw(moonA * 0.6, -0.6 + Math.cos(moonA) * 0.5);
    };

    let raf = 0;
    const tick = () => {
      if (!reduce) moonA += 0.0035;
      placeMoon();
      if (!reduce) {
        speed += (tgtSpeed - speed) * 0.03;
        if (!dragging && !active) {
          spin += speed;
          if (Math.abs(velPhi) > 1e-6 || Math.abs(velTheta) > 1e-6) {
            spin += velPhi;
            tilt = clamp(tilt + velTheta, -TILT_MAX, TILT_MAX);
            velPhi *= 0.9;
            velTheta *= 0.9;
          }
        }
        offPhi += (tgtPhi - offPhi) * 0.045;
        offTheta += (tgtTheta - offTheta) * 0.045;
      }
      const host = wrap.parentElement;
      if (host) {
        host.style.setProperty("--gx", String(offPhi + Math.sin(spin) * 0.05));
        host.style.setProperty("--gy", String(offTheta));
      }
      globe.update(
        reduce || sized.length === 0
          ? { phi: spin + offPhi, theta: clamp(tilt + offTheta, -1.4, 1.4) }
          : { phi: spin + offPhi, theta: clamp(tilt + offTheta, -1.4, 1.4), markers: pulseMarkers(performance.now()) },
      );
      pickCountry();
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    const ro = new ResizeObserver(() => {
      size = wrap.offsetWidth || size;
      globe.update({ width: size * dpr, height: size * dpr });
    });
    ro.observe(wrap);
    requestAnimationFrame(() => { canvas.style.opacity = "1"; });

    return () => {
      cancelAnimationFrame(raf);
      wrap.removeEventListener("pointerdown", onDown);
      wrap.removeEventListener("pointermove", onMove);
      wrap.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      ro.disconnect();
      globe.destroy();
    };
  }, [points, focus]);

  return (
    <div className="relative w-full max-w-[480px] mx-auto aspect-square">
      <div className="globe-halo" aria-hidden />
      {STAR_LAYERS.map((layer, i) => (
        <div key={i} className="globe-stars" style={{ ["--depth" as string]: layer.depth }} aria-hidden>
          {layer.stars.map((st, j) => (
            <span
              key={j}
              style={{ left: `${st.x}%`, top: `${st.y}%`, width: st.s, height: st.s, opacity: st.o, animationDelay: `${st.d}s`, animationDuration: `${st.t}s` }}
            />
          ))}
        </div>
      ))}
      <div className="globe-orbit globe-orbit-dashed" style={{ inset: "-4%" }} aria-hidden />
      <div className="globe-orbit globe-orbit-dot" style={{ inset: "3%" }} aria-hidden />
      <div
        ref={moonRef}
        className="globe-moon"
        aria-hidden
      >
        <canvas ref={moonCanvasRef} className="h-full w-full" />
      </div>
      <div
        ref={wrapRef}
        className="relative z-10 w-full h-full cursor-grab select-none"
        style={{ touchAction: "pan-y" }}
      >
        <canvas ref={canvasRef} className="w-full h-full opacity-0 transition-opacity duration-700" style={{ contain: "layout paint size" }} />
        {hovered?.country && (
          <div ref={popupRef} role="tooltip" className="pointer-events-none absolute left-2 top-2 z-30 w-56 max-w-[calc(100%-16px)] rounded-lg border border-primary/25 bg-popover/95 p-3.5 text-popover-foreground shadow-xl backdrop-blur-xl">
            <div className="flex items-center gap-2.5">
              <span className="text-3xl leading-none" aria-hidden>{flag(hovered.country)}</span>
              <div className="min-w-0">
                <p className="text-sm font-semibold break-words">{countryName(hovered.country)}</p>
                <p className="text-[10px] text-muted-foreground">{windowLabel(period)}</p>
              </div>
            </div>
            <div className="mt-3 border-t border-border pt-2.5">
              <p className="text-[10px] text-muted-foreground">Faturamento</p>
              <p className="mt-0.5 text-lg font-semibold tabular-nums text-primary">{money(hovered.revenue ?? 0, currency)}</p>
              <p className="mt-0.5 text-[10px] text-muted-foreground">{hovered.orders ?? 0} {(hovered.orders ?? 0) === 1 ? "venda" : "vendas"}</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// Deterministic starfield in 3 depth layers around the globe (parallax via --gx/--gy).
const STAR_LAYERS = [
  { depth: 10, count: 34, size: [1, 1.5] },
  { depth: 22, count: 20, size: [1.5, 2] },
  { depth: 40, count: 10, size: [2, 2.8] },
].map((l, li) => {
  const r = (n: number) => { const x = Math.sin(n * 9301 + li * 49297) * 233280; return x - Math.floor(x); };
  const stars = [] as { x: number; y: number; s: number; o: number; d: number; t: number }[];
  let k = 0;
  while (stars.length < l.count && k < 500) {
    k++;
    const x = r(k) * 120 - 10, y = r(k + 0.5) * 120 - 10;
    const dx = x - 50, dy = y - 50;
    if (Math.sqrt(dx * dx + dy * dy) < 40) continue; // keep clear of the planet
    const minSize = l.size[0] ?? 1;
    stars.push({ x, y, s: minSize + r(k + 0.25) * ((l.size[1] ?? minSize) - minSize), o: 0.25 + r(k + 0.75) * 0.6, d: r(k + 0.1) * 6, t: 3 + r(k + 0.3) * 4 });
  }
  return { depth: l.depth, stars };
});
