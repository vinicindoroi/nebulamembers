import assert from "node:assert/strict";
import { firstName, sharedOwner } from "../src/lib/group-integrations.ts";

const peers = [
  { userId: "b", connectedAt: "2026-05-02T10:00:00+00:00" },
  { userId: "c", connectedAt: "2026-03-01T10:00:00Z" },
];
// Own connection always wins over the group's.
assert.equal(sharedOwner("a", true, peers), "a");
// Without one, the member reads the oldest connection in the group.
assert.equal(sharedOwner("a", false, peers), "c");
// No peer connected: nothing is shared.
assert.equal(sharedOwner("a", false, []), "a");
assert.equal(sharedOwner("a", false, [{ userId: "a", connectedAt: "2026-01-01T00:00:00Z" }]), "a");
assert.equal(firstName("  Gabriel Covolam "), "Gabriel");
assert.equal(firstName(""), null);
console.log("group-integrations: ok");
