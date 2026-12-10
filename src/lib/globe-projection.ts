/** Canvas framing passed to COBE: CSS size, zoom (`scale`) and CSS-pixel `offset`. */
export type GlobeView = { width: number; height: number; scale?: number; offset?: [number, number] };

/** Sphere radius in CSS px and the sphere centre for a given framing (matches COBE's shader). */
export function globeFrame(view: GlobeView) {
  const scale = view.scale ?? 1;
  const [ox, oy] = view.offset ?? [0, 0];
  return {
    cx: (scale * ox / view.width + 1) * view.width / 2,
    cy: (1 + scale * oy / view.height) * view.height / 2,
    r: 0.8 * scale * view.height / 2,
  };
}

/**
 * Matches COBE's marker transform, including elevation and back-face occlusion.
 * `view` may be a square size (legacy) or a full framing with scale/offset;
 * `elevation` must match the `markerElevation` passed to COBE.
 */
export function projectGlobePoint(location: [number, number], phi: number, theta: number, view: number | GlobeView, elevation = 0.02) {
  const v: GlobeView = typeof view === "number" ? { width: view, height: view } : view;
  const scale = v.scale ?? 1;
  const [ox, oy] = v.offset ?? [0, 0];
  const lat = location[0] * Math.PI / 180;
  const lon = location[1] * Math.PI / 180 - Math.PI;
  const radius = 0.8 + elevation; // COBE sphere radius + markerElevation
  const x = -Math.cos(lat) * Math.cos(lon) * radius;
  const y = Math.sin(lat) * radius;
  const z = Math.cos(lat) * Math.sin(lon) * radius;
  const px = Math.cos(phi) * x + Math.sin(phi) * z;
  const py = Math.sin(phi) * Math.sin(theta) * x + Math.cos(theta) * y - Math.cos(phi) * Math.sin(theta) * z;
  const depth = -Math.sin(phi) * Math.cos(theta) * x + Math.sin(theta) * y + Math.cos(phi) * Math.cos(theta) * z;
  const ndcX = scale * (px * v.height / v.width + ox / v.width);
  const ndcY = scale * (py - oy / v.height);
  return { x: (ndcX + 1) * v.width / 2, y: (1 - ndcY) * v.height / 2, visible: depth >= 0 || px * px + py * py >= 0.64 };
}
