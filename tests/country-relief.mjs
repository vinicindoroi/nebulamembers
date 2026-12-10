import assert from 'node:assert/strict';
import { countryDots, decodeDots, latticePoint } from '../src/lib/country-relief.ts';
import { GLOBE_MAP_SAMPLES } from '../src/lib/country-dots.ts';

assert.deepEqual(decodeDots('a.1.2'), [10, 11, 13]);
assert.deepEqual(decodeDots(''), []);

// Lattice runs from the north pole to the south pole, longitudes stay in [-180, 180).
const first = latticePoint(0), last = latticePoint(GLOBE_MAP_SAMPLES - 1);
assert.ok(first[0] > 89 && last[0] < -89);
for (let i = 0; i < GLOBE_MAP_SAMPLES; i += 997) { const [, lng] = latticePoint(i); assert.ok(lng >= -180 && lng < 180); }

// Every country's dots fall inside a plausible bounding box of that country.
const inBox = (code, [s, n], [w, e]) => countryDots(code).every(([lat, lng]) => lat >= s && lat <= n && lng >= w && lng <= e);
assert.ok(countryDots('BR').length > 150);
assert.ok(inBox('BR', [-34, 6], [-74, -34]));
assert.ok(inBox('PT', [32, 43], [-32, -6])); // includes Madeira/Azores
assert.ok(countryDots('US').length > 300);
assert.ok(inBox('NG', [4, 14], [2, 15]));
assert.deepEqual(countryDots('XX'), []);
assert.equal(countryDots('br'), countryDots('BR')); // cached, case-insensitive
console.log('country-relief: lattice, decode and country boxes passed');
