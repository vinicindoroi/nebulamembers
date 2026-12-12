import assert from "node:assert/strict";
import { canShowDemoMode } from "../src/lib/demo-mode.ts";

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