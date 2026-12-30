import assert from "node:assert/strict";
const { snapMovedNodes } = await import("../src/lib/funnel-snap.ts");

// Four nodes moved together (2x2 grid like Upsell/Downsell), one static node nearby to snap to.
const grid = new Map([
  ["u1", { x: 103, y: 41 }], ["u2", { x: 433, y: 41 }],
  ["d1", { x: 103, y: 291 }], ["d2", { x: 433, y: 291 }],
]);
const relative = (m) => [...m].map(([id, p]) => [id, p.x - m.get("u1").x, p.y - m.get("u1").y]);
const staticNode = { id: "email", position: { x: -60, y: 47 }, width: 74, height: 74 };
const grabbed = { id: "u1", position: grid.get("u1"), width: 212, height: 150 };
const r = snapMovedNodes(grabbed, grid, [staticNode, ...[...grid].map(([id, position]) => ({ id, position, width: 212, height: 150 }))], 10);
// The grabbed node snaps its top edge to the e-mail node (41 -> 47)...
assert.equal(r.targets.get("u1").y, 47);
assert.equal(r.guideY, 47);
// ...and every other moved node moved by the same amount: internal layout unchanged.
assert.deepEqual(relative(r.targets), relative(grid));
// Moving nodes never act as snap targets for each other.
const onlySelf = snapMovedNodes(grabbed, grid, [...grid].map(([id, position]) => ({ id, position, width: 212, height: 150 })), 10);
assert.deepEqual([...onlySelf.targets], [...grid]);
assert.equal(onlySelf.guideX, null);
// Whole-pixel shift even for a half-pixel centre snap.
const half = snapMovedNodes({ id: "a", position: { x: 0, y: 0 }, width: 101, height: 40 }, new Map([["a", { x: 0, y: 0 }], ["b", { x: 300, y: 10 }]]),
  [{ id: "c", position: { x: 3, y: 500 }, width: 100, height: 40 }], 10);
const a = half.targets.get("a"), b = half.targets.get("b");
assert.ok(Number.isInteger(a.x) && Number.isInteger(b.x));
assert.equal(b.x - a.x, 300);
// Ctrl (disabled): positions unchanged.
assert.deepEqual([...snapMovedNodes(grabbed, grid, [staticNode], 10, false).targets], [...grid]);
console.log("funnel-snap: multi-drag keeps alignment OK");
