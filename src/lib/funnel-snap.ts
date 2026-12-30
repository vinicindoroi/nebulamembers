// Magnetic snapping for the funnel canvas, shared by single and multi-node drags.
// Pure: positions in, absolute targets out (tests/funnel-snap.mjs).

export type XY = { x: number; y: number };
export type SnapNode = { id: string; position: XY; width?: number; height?: number };

export type SnapResult = {
  /** Absolute position for every moved node (grabbed, other selected, group members). */
  targets: Map<string, XY>;
  /** Guide lines to draw (canvas coordinates), or null. */
  guideX: number | null;
  guideY: number | null;
};

/**
 * The grabbed node snaps to the centre or the left/top edge of any node that is not moving;
 * every other moved node shifts by exactly the same whole-pixel amount, so a selection or a group
 * keeps its internal alignment. `current` must hold the pre-snap position of every moved node.
 */
export function snapMovedNodes(grabbed: SnapNode, current: Map<string, XY>, others: SnapNode[], threshold: number, enabled = true): SnapResult {
  const targets = new Map<string, XY>();
  if (!enabled) {
    current.forEach((pos, id) => targets.set(id, { ...pos }));
    return { targets, guideX: null, guideY: null };
  }
  const w = grabbed.width ?? 160, h = grabbed.height ?? 80;
  const cx = grabbed.position.x + w / 2, cy = grabbed.position.y + h / 2;
  let snapX: number | null = null, snapY: number | null = null;
  let guideX: number | null = null, guideY: number | null = null;
  for (const node of others) {
    if (current.has(node.id)) continue; // never snap to something moving along
    const nw = node.width ?? 160, nh = node.height ?? 80;
    const ncx = node.position.x + nw / 2, ncy = node.position.y + nh / 2;
    if (snapX === null && Math.abs(cx - ncx) < threshold) { snapX = ncx - w / 2; guideX = ncx; }
    if (snapY === null && Math.abs(cy - ncy) < threshold) { snapY = ncy - h / 2; guideY = ncy; }
    if (snapX === null && Math.abs(grabbed.position.x - node.position.x) < threshold) { snapX = node.position.x; guideX = node.position.x; }
    if (snapY === null && Math.abs(grabbed.position.y - node.position.y) < threshold) { snapY = node.position.y; guideY = node.position.y; }
  }
  // Whole pixels: React Flow rounds each node on the next multi-drag, fractions would round apart.
  const dx = snapX !== null ? Math.round(snapX - grabbed.position.x) : 0;
  const dy = snapY !== null ? Math.round(snapY - grabbed.position.y) : 0;
  current.forEach((pos, id) => targets.set(id, { x: pos.x + dx, y: pos.y + dy }));
  return { targets, guideX, guideY };
}
