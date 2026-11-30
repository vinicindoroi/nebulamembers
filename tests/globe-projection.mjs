import assert from 'node:assert/strict';
import { projectGlobePoint } from '../src/lib/globe-projection.ts';

const front = projectGlobePoint([0, -90], 0, 0, 480);
assert.ok(Math.abs(front.x - 240) < 0.001);
assert.equal(front.y, 240);
assert.equal(front.visible, true);
assert.equal(projectGlobePoint([0, 90], 0, 0, 480).visible, false);
assert.equal(projectGlobePoint([0, -90], Math.PI, 0, 480).visible, false);
assert.ok(projectGlobePoint([45, -90], 0, 0, 480).y < 240);
const resized = projectGlobePoint([45, -90], 0, 0, 240);
assert.equal(resized.y, projectGlobePoint([45, -90], 0, 0, 480).y / 2);
console.log('Globe projection: front/back, rotation and resize passed');