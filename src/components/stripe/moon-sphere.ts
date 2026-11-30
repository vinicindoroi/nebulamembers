// Tiny software-rendered 3D moon: maps an equirectangular texture onto a lit sphere.
export type MoonRenderer = { draw: (rotation: number, sunAngle: number) => void };

export function createMoonRenderer(canvas: HTMLCanvasElement, src: string, px = 112): MoonRenderer {
  canvas.width = px;
  canvas.height = px;
  const ctx = canvas.getContext("2d")!;
  const out = ctx.createImageData(px, px);
  let tex: Uint8ClampedArray | null = null;
  let tw = 0, th = 0;
  const img = new Image();
  img.onload = () => {
    tw = 512; th = 256;
    const c = document.createElement("canvas");
    c.width = tw; c.height = th;
    const cx = c.getContext("2d")!;
    cx.drawImage(img, 0, 0, tw, th);
    tex = cx.getImageData(0, 0, tw, th).data;
  };
  img.src = src;

  // Precompute sphere normals for the disc.
  const r = px / 2;
  const normals: { i: number; x: number; y: number; z: number; lat: number; edge: number }[] = [];
  for (let j = 0; j < px; j++) {
    for (let i = 0; i < px; i++) {
      const x = (i + 0.5 - r) / r, y = (j + 0.5 - r) / r;
      const d = x * x + y * y;
      if (d > 1) continue;
      const z = Math.sqrt(1 - d);
      normals.push({ i: (j * px + i) * 4, x, y, z, lat: Math.asin(y), edge: Math.min(1, (1 - Math.sqrt(d)) * r) });
    }
  }

  return {
    draw(rotation, sunAngle) {
      if (!tex) return;
      const data = out.data;
      data.fill(0);
      const lx = Math.sin(sunAngle), lz = Math.cos(sunAngle), ly = -0.15;
      const TWO_PI = Math.PI * 2;
      for (const n of normals) {
        let lon = Math.atan2(n.x, n.z) + rotation;
        lon = ((lon % TWO_PI) + TWO_PI) % TWO_PI;
        const u = Math.floor((lon / TWO_PI) * tw) % tw;
        const v = Math.min(th - 1, Math.floor((n.lat / Math.PI + 0.5) * th));
        const t = (v * tw + u) * 4;
        const lambert = n.x * lx + n.y * ly + n.z * lz;
        const light = Math.max(0, lambert) ** 0.8 * 1.15 + 0.035; // faint earthshine
        data[n.i] = tex[t]! * light;
        data[n.i + 1] = tex[t + 1]! * light;
        data[n.i + 2] = tex[t + 2]! * light * 1.03;
        data[n.i + 3] = 255 * n.edge;
      }
      ctx.putImageData(out, 0, 0);
    },
  };
}
