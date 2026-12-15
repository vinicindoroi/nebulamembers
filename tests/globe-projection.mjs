import assert from 'node:assert/strict';
import { projectGlobePoint, globeFrame, liftedLocation } from '../src/lib/globe-projection.ts';

const front = projectGlobePoint([0, -90], 0, 0, 480);
assert.ok(Math.abs(front.x - 240) < 0.001);
assert.equal(front.y, 240);
assert.equal(front.visible, true);
assert.equal(projectGlobePoint([0, 90], 0, 0, 480).visible, false);
assert.equal(projectGlobePoint([0, -90], Math.PI, 0, 480).visible, false);
assert.ok(projectGlobePoint([45, -90], 0, 0, 480).y < 240);
const resized = projectGlobePoint([45, -90], 0, 0, 240);
assert.equal(resized.y, projectGlobePoint([45, -90], 0, 0, 480).y / 2);
// Framed view (scale + offset on a non-square canvas) keeps the facing point at the sphere centre.
const view = { width: 900, height: 600, scale: 2.4, offset: [0, 300] };
const frame = globeFrame(view);
const centre = projectGlobePoint([0, -90], 0, 0, view);
assert.ok(Math.abs(centre.x - frame.cx) < 0.001 && Math.abs(centre.y - frame.cy) < 0.001);
assert.ok(Math.abs(frame.cy - (300 + 2.4 * 300 / 2)) < 0.001);
assert.ok(Math.abs(frame.r - 0.8 * 2.4 * 300) < 0.001);
// A point 30° north sits r*sin(30°)*(0.82/0.8) above the centre, independent of canvas aspect.
const north = projectGlobePoint([30, -90], 0, 0, view);
assert.ok(Math.abs((frame.cy - north.y) - frame.r * 0.5 * 0.82 / 0.8) < 0.001);
assert.equal(Math.abs(north.x - frame.cx) < 0.001, true);
// Legacy numeric size equals an unscaled square view.
assert.deepEqual(projectGlobePoint([20, 10], 0.4, 0.2, 480), projectGlobePoint([20, 10], 0.4, 0.2, { width: 480, height: 480 }));
// Elevation moves points outward from the centre; zero elevation sits on the 0.8 sphere.
const flat = projectGlobePoint([30, -90], 0, 0, view, 0);
assert.ok(Math.abs((frame.cy - flat.y) - frame.r * 0.5) < 0.001);
assert.ok(frame.cy - projectGlobePoint([30, -90], 0, 0, view, 0.01).y < frame.cy - north.y);
console.log('Globe projection: front/back, rotation, resize, framed view and elevation passed');
// Raised relief sits exactly on its land dot on screen, also far from the centre and on a big zoomed planet.
{
  const view = { width: 1120, height: 700, scale: 2.4, offset: [180, 420] };
  const cases = [[[51.5, -0.1], 0.3, 0.6], [[9, 8], -1.2, 0.2], [[-33.9, 151.2], 2.1, -0.5], [[64, 26], 0.9, 0.9], [[40, -100], -0.4, 0.3]];
  for (const e of [0.01, 0.03]) for (const [loc, phi, theta] of cases) {
    const base = projectGlobePoint(loc, phi, theta, view, 0);
    if (!base.visible) continue;
    const raised = projectGlobePoint(liftedLocation(loc, phi, theta, e), phi, theta, view, e);
    const drift = projectGlobePoint(loc, phi, theta, view, e);
    assert.ok(Math.hypot(raised.x - base.x, raised.y - base.y) < 0.01, `lifted ${loc} e=${e}`);
    assert.ok(raised.visible);
    // Sanity: without the correction it really drifts.
    const f = globeFrame(view);
    if (Math.hypot(base.x - f.cx, base.y - f.cy) > 200) assert.ok(Math.hypot(drift.x - base.x, drift.y - base.y) > 1);
  }
  assert.deepEqual(liftedLocation([10, 20], 1, 0.3, 0), [10, 20]);
}
console.log("globe-projection: relief lift ok");
