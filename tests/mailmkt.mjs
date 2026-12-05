import assert from "node:assert/strict";
import { FLOW_TEMPLATES, buildFlowImplementationPrompt } from "../src/lib/mailmkt/core.ts";
const tpl = FLOW_TEMPLATES.find((t) => t.nodes.some((n) => n.type === "delay"));
const p = buildFlowImplementationPrompt({ name: tpl.name, trigger_event: tpl.triggerEvent, nodes: tpl.nodes, edges: tpl.edges });
assert.ok(p.includes("Aguardar"));
assert.ok(p.includes("```html"));
assert.ok(!p.includes("/api/public/mailmkt"));
console.log("mailmkt ok");
{
  const w = buildFlowImplementationPrompt({ name: tpl.name, trigger_event: tpl.triggerEvent, nodes: tpl.nodes, edges: tpl.edges }, "", "worker-checkout");
  if (!w.includes("D1") || !w.includes("scheduled") || !w.includes("Worker do checkout")) throw new Error("worker prompt missing D1/cron");
  const n = buildFlowImplementationPrompt({ name: tpl.name, trigger_event: tpl.triggerEvent, nodes: tpl.nodes, edges: tpl.edges }, "", "worker-new");
  if (!n.includes("Worker novo") || !n.includes("/enroll")) throw new Error("new worker prompt");
  console.log("worker prompts ok");
}
