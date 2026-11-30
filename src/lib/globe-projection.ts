/** Matches COBE's marker transform, including elevation and back-face occlusion. */
export function projectGlobePoint(location: [number, number], phi: number, theta: number, size: number) {
  const lat = location[0] * Math.PI / 180;
  const lon = location[1] * Math.PI / 180 - Math.PI;
  const radius = 0.82;
  const x = -Math.cos(lat) * Math.cos(lon) * radius;
  const y = Math.sin(lat) * radius;
  const z = Math.cos(lat) * Math.sin(lon) * radius;
  const px = Math.cos(phi) * x + Math.sin(phi) * z;
  const py = Math.sin(phi) * Math.sin(theta) * x + Math.cos(theta) * y - Math.cos(phi) * Math.sin(theta) * z;
  const depth = -Math.sin(phi) * Math.cos(theta) * x + Math.sin(theta) * y + Math.cos(phi) * Math.cos(theta) * z;
  return { x: (px + 1) * size / 2, y: (1 - py) * size / 2, visible: depth >= 0 || px * px + py * py >= 0.64 };
}