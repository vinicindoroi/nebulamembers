import assert from "node:assert/strict";
import { FLOW_TEMPLATES, buildFlowImplementationPrompt } from "../src/lib/mailmkt/core.ts";
const tpl = FLOW_TEMPLATES.find((t) => t.nodes.some((n) => n.type === "delay"));
const p = buildFlowImplementationPrompt({ name: tpl.name, trigger_event: tpl.triggerEvent, nodes: tpl.nodes, edges: tpl.edges });
assert.ok(p.includes("Aguardar"));
assert.ok(p.includes("```html"));
assert.ok(!p.includes("/api/public/mailmkt"));
console.log("mailmkt ok");
