import assert from "node:assert/strict";
import { FUNNEL_TEMPLATES, buildTemplate } from "../src/lib/funnel-templates.ts";

const t = FUNNEL_TEMPLATES[0];
const { nodes, edges } = buildTemplate(t, "s1");
assert.equal(nodes.length, t.steps.length);
assert.equal(edges.length, t.steps.length - 1);
assert.equal(new Set(nodes.map((n) => n.id)).size, nodes.length);
assert.deepEqual(nodes.map((n) => n.position.x), [0, 300, 600, 900, 1200]);
for (const [i, e] of edges.entries()) {
  assert.equal(e.source, nodes[i].id);
  assert.equal(e.target, nodes[i + 1].id);
  assert.equal(e.sourceHandle, "right-source");
  assert.equal(e.targetHandle, "left-target");
}
assert.notEqual(buildTemplate(t, "a").nodes[0].id, buildTemplate(t, "b").nodes[0].id);
for (const tpl of FUNNEL_TEMPLATES) assert.ok(tpl.steps.length >= 3, tpl.id);
console.log("funnel-templates: ok");
