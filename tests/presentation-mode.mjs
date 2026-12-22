import assert from "node:assert/strict";
import { isPresentationMode, presentationSearch } from "../src/lib/presentation-mode.ts";

for (const query of ["?apresentationmode", "?apresentationmode=1", "?apresentationmode=true", "?dev=1&apresentationmode"]) {
  assert.equal(isPresentationMode(query), true, query);
}
for (const query of ["", "?dev=1", "?apresentationmode=0", "?apresentationmode=false", "?apresentationmode=no"]) {
  assert.equal(isPresentationMode(query), false, query);
}
assert.deepEqual(presentationSearch({ apresentationmode: true }), { apresentationmode: true });
assert.deepEqual(presentationSearch({ apresentationmode: "", dev: 1 }), { apresentationmode: true });
assert.deepEqual(presentationSearch({ dev: 1 }), {});
console.log("presentation-mode: ok");