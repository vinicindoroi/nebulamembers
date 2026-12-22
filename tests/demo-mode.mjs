import assert from "node:assert/strict";
import { canShowDemoMode, shouldUseDemoSales } from "../src/lib/demo-mode.ts";

for (const host of ["nebulamembers.online", "www.nebulamembers.online", "nebulamembers.lovable.app"]) {
  assert.equal(canShowDemoMode(host, 1, true), true);
  assert.equal(canShowDemoMode(host, "1", true), true);
  for (const dev of [undefined, 0, "0", "11", true]) {
    assert.equal(canShowDemoMode(host, dev, true), false);
  }
  assert.equal(canShowDemoMode(host, 1, false), false);
}
assert.equal(canShowDemoMode("localhost", undefined, true), true);
assert.equal(canShowDemoMode("localhost", 1, false), false);
assert.equal(canShowDemoMode("NEBULAMEMBERS.ONLINE", undefined, true), false);
console.log("demo-mode: production opt-in, exact flag and admin-only access ok");
for (const admin of [true, false]) {
  for (const manual of [true, false]) {
    assert.equal(shouldUseDemoSales(true, manual, admin), true, "presentation always uses demo sales");
    assert.equal(shouldUseDemoSales(false, manual, admin), manual && admin, "normal mode preserves manual admin toggle");
  }
}
console.log("demo-mode: presentation sales and normal-mode restoration ok");