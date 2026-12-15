// Browser-only: imports the WebGL globe. Load with React.lazy behind <ClientOnly>.
import { useEffect, useRef, useState } from "react";
import createGlobe from "cobe";
import { globeFrame, liftedLocation, projectGlobePoint, type GlobeView } from "@/lib/globe-projection";
import { windowLabel, type SalesWindow } from "@/lib/stripe-sales";
import { countryName, money } from "./format";
import { Flag } from "./Flag";
import { countryDots } from "@/lib/country-relief";
import { GLOBE_MAP_SAMPLES } from "@/lib/country-dots";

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
// Height of every marker above the sphere (sales lights and country relief). Markers are re-aimed with
// liftedLocation each frame, so on screen they sit on their surface point: hover and ping project at 0.
const RELIEF_ELEVATION = 0.01;

const mix = (a: [number, number, number], b: [number, number, number], t: number): [number, number, number] =>
  [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

export default function SalesGlobe({ points, focus, currency, period, target = null }: { points: GlobePoint[]; focus: [number, number] | null; currency: string | null; period: SalesWindow; target?: string | null }) {
  // Country the user is pointing at in the rankings: the globe flies there without being rebuilt.
  const targetPoint = target ? points.find((p) => p.country === target && (p.kind ?? "sale") === "sale") ?? points.find((p) => p.country === target) ?? null : null;
  const targetRef = useRef<GlobePoint | null>(targetPoint);
  targetRef.current = targetPoint;
  const canvasRef = useRef<HTMLCanvasElement>(null);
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
    const dpr = Math.min(window.devicePixelRatio || 1, 1.75);

    // Big planet seen from orbit: the horizon arcs across the upper part of the stage and the
    // sphere runs off the bottom edge (hydr-style framing). Recomputed on every resize.
    // Wide stage (desktop command panel): the planet rises on the right, leaving space for copy on the left.
    const frameFor = (w: number, h: number): GlobeView => {
      const wide = w / h >= 1.5;
      const r = wide ? Math.min(h * 0.74, w * 0.3) : Math.max(w * 0.54, h * 0.46);
      const cx = wide ? w * 0.71 : w / 2;
      const cy = (wide ? h * 0.1 : h * 0.22) + r;
      const scale = r / (0.4 * h);
      return { width: w, height: h, scale, offset: [(2 * (cx - w / 2)) / scale, (2 * (cy - h / 2)) / scale] };
    };
    const focusY = (v: GlobeView) => v.height * (v.width / v.height >= 1.5 ? 0.44 : 0.55);
    let view = frameFor(wrap.offsetWidth || 480, wrap.offsetHeight || 420);
    const publishFrame = () => {
      const f = globeFrame(view);
      const host = wrap.parentElement;
      host?.style.setProperty("--gcx", `${f.cx}px`);
      host?.style.setProperty("--gcy", `${f.cy}px`);
      host?.style.setProperty("--gr", `${f.r}px`);
    };
    publishFrame();

    const space = cssToRgb(token("--globe-space") || token("--background") || "#111");
    const isDark = 0.2126 * space[0] + 0.7152 * space[1] + 0.0722 * space[2] < 0.5;
    const visit = cssToRgb(token("--globe-visit") || token("--primary") || "#88f");
    const land = cssToRgb(token("--globe-land") || "#555");
    const limb = cssToRgb(token("--globe-limb") || "#fff");
    const sale = cssToRgb(token("--globe-light") || "#fff");
    const maxOf = (k: "sale" | "visit") => Math.max(1, ...points.filter((p) => (p.kind ?? "sale") === k).map((p) => p.weight));
    const max = { sale: maxOf("sale"), visit: maxOf("visit") };
    const fadeTo: [number, number, number] = isDark ? [0.04, 0.04, 0.045] : land;
    // "Live sales" effect: every country rests as a dim dot and flashes at its own organic rhythm,
    // like a sale popping up there. Countries that sell more flash more often.
    const rand = (n: number) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
    // Sales flash as bright city lights, live visits in the violet nebula tone.
    const lightSize = 1.4 / Math.max(1, view.scale ?? 1);
    const sized = points.map((p, i) => {
      const kind = p.kind ?? "sale";
      const w = p.weight / max[kind];
      const base = kind === "sale" ? sale : visit;
      return {
        location: p.location, seed: i + 1, base,
        core: ((kind === "sale" ? 0.014 : 0.011) + (kind === "sale" ? 0.026 : 0.018) * w) * lightSize,
        period: (kind === "sale" ? 5200 : 3200) - (kind === "sale" ? 3400 : 2000) * w,
        dim: mix(base, fadeTo, 0.08),
        bright: mix(base, [1, 1, 1], isDark ? 0.45 : 0.1),
      };
    });
    // Relief: the land dots of every country that sold in the selected window sit slightly raised
    // above the surface and glow brighter the more that country sold. COBE lifts markers radially,
    // which on screen pushes them away from the sphere centre; `liftedLocation` re-aims every raised
    // dot each frame so it lands exactly on its land dot. They still fade near the limb, where the
    // relief would read as a band floating off the planet.
    const reliefReduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const reliefStart = performance.now();
    const RELIEF_RISE = 900;
    const RELIEF_SIZE = 0.0095;
    const toVec = ([lat, lng]: [number, number]) => {
      const la = (lat * Math.PI) / 180, lo = (lng * Math.PI) / 180 - Math.PI;
      return [-Math.cos(la) * Math.cos(lo), Math.sin(la), Math.cos(la) * Math.sin(lo)] as const;
    };
    const relief = points
      .filter((p) => (p.kind ?? "sale") === "sale" && p.country)
      .map((p) => {
        const t = Math.sqrt(Math.min(1, p.weight / max.sale));
        const dots = countryDots(p.country as string);
        return {
          country: p.country as string,
          dots: dots.map((location) => ({ location, v: toVec(location) })),
          color: mix(mix(land, limb, 0.6 + 0.4 * t), [1, 1, 1], isDark ? 0.18 * t : 0),
          hot: mix(limb, [1, 1, 1], isDark ? 0.4 : 0.05),
        };
      })
      .filter((r) => r.dots.length > 0);
    const reliefEase = (t: number) => (reliefReduce ? 1 : 1 - Math.pow(1 - Math.min(1, (t - reliefStart) / RELIEF_RISE), 3));
    const smooth = (a: number, b: number, x: number) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
    const reliefMarkers = (t: number, ph: number, th: number, elev: number) => {
      const ease = reliefEase(t);
      const tgt = targetRef.current?.country ?? "";
      const sp = Math.sin(ph), cp = Math.cos(ph), st = Math.sin(th), ct = Math.cos(th);
      const out: Array<{ location: [number, number]; size: number; color: [number, number, number] }> = [];
      for (const r of relief) {
        const color = tgt === r.country ? r.hot : r.color;
        for (const d of r.dots) {
          // How squarely the dot faces the camera (1 = centre of the disc, 0 = limb).
          const facing = -sp * ct * d.v[0] + st * d.v[1] + cp * ct * d.v[2];
          if (facing < 0.22) continue;
          out.push({ location: liftedLocation(d.location, ph, th, elev), size: RELIEF_SIZE * ease * smooth(0.22, 0.55, facing), color });
        }
      }
      return out;
    };
    const FLASH = 900; // ms a flash lasts
    const lightVec = sized.map((m) => toVec(m.location));
    // `elev` must be the markerElevation sent to COBE in the same update.
    const pulseMarkers = (t: number, ph: number, th: number, elev = 0) => {
      const sp = Math.sin(ph), cp = Math.cos(ph), st = Math.sin(th), ct = Math.cos(th);
      const cores: Array<{ location: [number, number]; size: number; color: [number, number, number] }> = [];
      sized.forEach((m, i) => {
        // Lights fade out towards the limb like the relief, so nothing hangs off the planet's edge.
        const v = lightVec[i]!;
        const facing = -sp * ct * v[0] + st * v[1] + cp * ct * v[2];
        if (facing < 0.12) return;
        const edge = smooth(0.12, 0.4, facing);
        const cycle = Math.floor(t / m.period + rand(m.seed));
        const start = (cycle - rand(m.seed)) * m.period + rand(m.seed * 31 + cycle) * (m.period - FLASH);
        const e = t - start;
        const k = e >= 0 && e < FLASH ? e / FLASH : -1; // 0..1 while flashing
        // A flash is a brighter, slightly bigger core; no expanding disc (it read as a dark stain on land).
        const pop = k < 0 ? 0 : Math.sin(Math.PI * Math.min(1, k * 1.6));
        cores.push({ location: liftedLocation(m.location, ph, th, elev), size: m.core * (0.75 + 0.6 * pop) * edge, color: mix(m.dim, m.bright, pop) });
      });
      return [...reliefMarkers(t, ph, th, elev), ...cores];
    };


    // Start facing the best-selling country (cobe: phi rotates around Y, theta tilts).
    const phiFor = (lon: number) => -((lon * Math.PI) / 180) - Math.PI / 2;
    const phi = focus ? phiFor(focus[1]) : 0;
    // Put the best-selling country inside the visible cap, ~38% down the stage (θ = lat − α).
    const f0 = globeFrame(view);
    const alpha = Math.asin(clamp((f0.cy - focusY(view)) / f0.r, 0.1, 0.95));
    // Never tilt past ~50° south: beyond that the view is mostly ocean and polar caps.
    const theta = clamp(((focus ? focus[0] : 10) * Math.PI) / 180 - alpha, -0.88, 0.9);
    const thetaFor = (lat: number) => {
      const f = globeFrame(view);
      const a = Math.asin(clamp((f.cy - focusY(view)) / f.r, 0.1, 0.95));
      return clamp((lat * Math.PI) / 180 - a, -0.88, 0.9);
    };
    // Shortest signed angle, so flying home never unwinds several turns.
    const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
    let lastTarget: GlobePoint | null = null;

    const markers = pulseMarkers(performance.now(), phi, theta);
    const globe = createGlobe(canvas, {
      // COBE 2 sizes the canvas as width × devicePixelRatio itself: pass CSS pixels. Pre-multiplying
      // made the canvas dpr² and divided the offset by dpr, so on 125%/150% screens the sphere drifted
      // away from the CSS limb, ping and hover (which assume globeFrame's CSS-pixel framing).
      devicePixelRatio: dpr,
      width: view.width,
      height: view.height,
      phi,
      theta,
      scale: view.scale,
      offset: view.offset,
      dark: isDark ? 1 : 0,
      diffuse: isDark ? 1.1 : 1.2,
      mapSamples: GLOBE_MAP_SAMPLES, // 30k: COBE corrupts southern land above that, and country-dots.ts is generated for it
      mapBrightness: isDark ? 1.3 : 5,
      mapBaseBrightness: 0,
      baseColor: land,
      markerColor: sale,
      glowColor: space, // the CSS limb draws the atmosphere; COBE's own glow would double it
      markers,
      markerElevation: 0, // raised only in the animated update, where markers are re-aimed every frame
      opacity: 1,
    });

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // Drag to explore every country; otherwise a slow auto-spin plus a gentle turn toward the cursor.
    let spin = phi;            // accumulated horizontal rotation (drag + auto-spin + inertia)
    let tilt = theta;          // accumulated vertical tilt (drag + inertia)
    let offPhi = 0, offTheta = 0;   // eased hover parallax
    let tgtPhi = 0, tgtTheta = 0;   // hover targets
    // Cruise rotation (rad per 60fps frame). The globe always keeps turning: a drag's momentum
    // blends back into this speed instead of braking to a stop.
    const CRUISE = 0.0011, CRUISE_HOVER = 0.00035;
    let speed = CRUISE, tgtSpeed = CRUISE;
    let dir = 1; // spin direction, follows the last drag
    let velPhi = 0, velTheta = 0;   // rad per frame, kept after release for inertia
    let dragging = false;
    let lastX = 0, lastY = 0, lastT = 0;

    const pickCountry = () => {
      let next: GlobePoint | null = null;
      let distance = Math.max(22, view.width * 0.04);
      if (pointer && !dragging) {
        for (const point of points) {
          if (!point.country) continue;
          const projected = projectGlobePoint(point.location, spin + offPhi, clamp(tilt + offTheta, -1.4, 1.4), view, 0);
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
        popup.style.left = `${clamp(pointer.x - 112, 8, Math.max(8, view.width - 232))}px`;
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
      tgtPhi = x * 0.25;
      tgtTheta = y * 0.08;
      tgtSpeed = CRUISE_HOVER;         // slow down while the user explores
    };

    const onUp = (e: PointerEvent) => {
      if (!dragging) return;
      dragging = false;
      if (Math.abs(velPhi) > 0.0004) dir = Math.sign(velPhi);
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
      tgtSpeed = CRUISE;
    };

    wrap.addEventListener("pointerdown", onDown);
    wrap.addEventListener("pointermove", onMove);
    wrap.addEventListener("pointerleave", onLeave);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);

    let raf = 0;
    let lastFrame = performance.now();
    const ease = (k: number, f: number) => 1 - Math.pow(1 - k, f); // frame-rate independent easing
    const tick = () => {
      const now = performance.now();
      const f = Math.min(3, Math.max(0.25, (now - lastFrame) / (1000 / 60)));
      lastFrame = now;
      if (!reduce) {
        speed += (tgtSpeed - speed) * ease(0.03, f);
        const tp = targetRef.current;
        if (tp !== lastTarget) { lastTarget = tp; velPhi = 0; velTheta = 0; }
        if (tp && !dragging) {
          spin += wrapAngle(phiFor(tp.location[1]) - spin) * ease(0.07, f);
          tilt += (thetaFor(tp.location[0]) - tilt) * ease(0.07, f);
        } else if (!dragging) {
          // Momentum (after a drag) melts into the cruise speed; hovering a country eases it to 0.
          const cruise = active ? 0 : dir * speed;
          const k = Math.abs(velPhi) > Math.abs(cruise) ? 0.025 : 0.04;
          velPhi += (cruise - velPhi) * ease(k, f);
          spin += velPhi * f;
          velTheta *= Math.pow(0.9, f);
          tilt = clamp(tilt + velTheta * f, -TILT_MAX, TILT_MAX);
          // Once the vertical fling has died out, drift back to a tilt that frames the planet.
          if (Math.abs(velTheta) < 1e-4) tilt += (theta - tilt) * ease(0.008, f);
        }
        if (tp) { tgtPhi = 0; tgtTheta = 0; }
        offPhi += (tgtPhi - offPhi) * ease(0.045, f);
        offTheta += (tgtTheta - offTheta) * ease(0.045, f);
      }
      const host = wrap.parentElement;
      if (host) {
        host.style.setProperty("--gx", String(offPhi + Math.sin(spin) * 0.05));
        host.style.setProperty("--gy", String(offTheta));
        const pingAt = targetRef.current?.location ?? focus;
        if (pingAt) {
          const fp = projectGlobePoint(pingAt, spin + offPhi, clamp(tilt + offTheta, -1.4, 1.4), view, 0);
          host.style.setProperty("--fx", `${fp.x}px`);
          host.style.setProperty("--fy", `${fp.y}px`);
          host.style.setProperty("--fo", fp.visible ? "1" : "0");
        }
      }
      globe.update(
        reduce || sized.length === 0
          ? { phi: spin + offPhi, theta: clamp(tilt + offTheta, -1.4, 1.4) }
          : (() => {
              const now = performance.now();
              const ph = spin + offPhi, th = clamp(tilt + offTheta, -1.4, 1.4);
              const elev = RELIEF_ELEVATION * reliefEase(now);
              return { phi: ph, theta: th, markers: pulseMarkers(now, ph, th, elev), markerElevation: elev };
            })(),
      );
      pickCountry();
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    const ro = new ResizeObserver(() => {
      view = frameFor(wrap.offsetWidth || view.width, wrap.offsetHeight || view.height);
      publishFrame();
      globe.update({ width: view.width, height: view.height, scale: view.scale, offset: view.offset });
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
    <div className="globe-scene absolute inset-0">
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
      <div className="globe-bloom" aria-hidden />
      <div
        ref={wrapRef}
        className="absolute inset-0 z-10 cursor-grab select-none"
        style={{ touchAction: "pan-y" }}
      >
        <canvas ref={canvasRef} className="w-full h-full opacity-0 transition-opacity duration-1000" style={{ contain: "layout paint size" }} />
        <div className="globe-limb" aria-hidden />
        <div className="globe-orbit-path" aria-hidden><span className="globe-sat" /></div>
        {focus && points.length > 0 && <div className="globe-ping" aria-hidden><span /><span /></div>}
        {targetPoint?.country && !hovered && (
          <div className="globe-target-label" aria-live="polite">
            <Flag code={targetPoint.country} />
            <span className="font-medium">{countryName(targetPoint.country)}</span>
            <span className="tabular-nums text-primary">{money(targetPoint.revenue ?? 0, currency)}</span>
            <span className="text-muted-foreground">· {targetPoint.orders ?? 0} {(targetPoint.orders ?? 0) === 1 ? "venda" : "vendas"}</span>
          </div>
        )}
        {hovered?.country && (
          <div ref={popupRef} role="tooltip" className="globe-hover-card pointer-events-none absolute left-2 top-2 z-30 w-60 max-w-[calc(100%-16px)]">
            <div className="flex items-center gap-3">
              <Flag code={hovered.country} size="lg" />
              <div className="min-w-0">
                <p className="text-[0.95rem] font-bold break-words leading-tight">{countryName(hovered.country)}</p>
                <p className="text-xs text-white/50">{windowLabel(period)}</p>
              </div>
            </div>
            <div className="mt-3 pt-3" style={{ borderTop: "1px solid rgb(255 255 255 / .08)" }}>
              <p className="text-[0.65rem] uppercase tracking-widest text-white/40 font-medium">Faturamento</p>
              <p className="mt-1 text-xl font-bold tabular-nums text-primary drop-shadow-[0_0_12px_var(--primary)]">{money(hovered.revenue ?? 0, currency)}</p>
              <p className="mt-1 text-xs text-white/45">{hovered.orders ?? 0} {(hovered.orders ?? 0) === 1 ? "venda" : "vendas"}</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// Deterministic starfield in 3 depth layers around the globe (parallax via --gx/--gy).
const STAR_LAYERS = [
  { depth: 6, count: 70, size: [0.8, 1.3] },
  { depth: 14, count: 34, size: [1.2, 1.8] },
  { depth: 26, count: 12, size: [1.8, 2.4] },
].map((l, li) => {
  const r = (n: number) => { const x = Math.sin(n * 9301 + li * 49297) * 233280; return x - Math.floor(x); };
  const stars = [] as { x: number; y: number; s: number; o: number; d: number; t: number }[];
  let k = 0;
  while (stars.length < l.count && k < 500) {
    k++;
    const x = r(k) * 104 - 2, y = r(k + 0.5) * 104 - 2;
    const minSize = l.size[0] ?? 1;
    stars.push({ x, y, s: minSize + r(k + 0.25) * ((l.size[1] ?? minSize) - minSize), o: 0.25 + r(k + 0.75) * 0.6, d: r(k + 0.1) * 6, t: 3 + r(k + 0.3) * 4 });
  }
  return { depth: l.depth, stars };
});
