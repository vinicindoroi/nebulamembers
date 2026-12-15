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

const SPHERE = 0.8; // COBE sphere radius in its own units

/**
 * Where to place a marker drawn at `elevation` so that, seen from the camera, it sits exactly on top
 * of the land dot at `location` (COBE lifts markers radially, which on screen pushes them away from
 * the sphere centre by (0.8 + e) / 0.8, so raised relief drifted off its country near the edge).
 * Same rotation as COBE / projectGlobePoint; only valid for points facing the camera.
 */
export function liftedLocation(location: [number, number], phi: number, theta: number, elevation: number): [number, number] {
  if (elevation <= 0) return location;
  const lat = location[0] * Math.PI / 180;
  const lon = location[1] * Math.PI / 180 - Math.PI;
  const x = -Math.cos(lat) * Math.cos(lon), y = Math.sin(lat), z = Math.cos(lat) * Math.sin(lon);
  const sp = Math.sin(phi), cp = Math.cos(phi), st = Math.sin(theta), ct = Math.cos(theta);
  // View space (unit sphere): screen x/y and depth towards the camera.
  const vx = cp * x + sp * z;
  const vy = sp * st * x + ct * y - cp * st * z;
  // The raised point must project where the surface dot does: R·u.xy = 0.8·v.xy, on the camera's side.
  const k = SPHERE / (SPHERE + elevation);
  const ux = vx * k, uy = vy * k;
  const uz = Math.sqrt(Math.max(0, 1 - ux * ux - uy * uy));
  // Back to world space (transpose of the rotation).
  const wx = cp * ux + sp * st * uy - sp * ct * uz;
  const wy = ct * uy + st * uz;
  const wz = sp * ux - cp * st * uy + cp * ct * uz;
  const outLat = Math.asin(Math.max(-1, Math.min(1, wy))) * 180 / Math.PI;
  let outLng = (Math.atan2(wz, -wx) + Math.PI) * 180 / Math.PI;
  outLng = ((outLng + 540) % 360) - 180;
  return [outLat, outLng];
}
