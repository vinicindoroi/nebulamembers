import assert from "node:assert/strict";
import { isMemberNotificationVisible } from "../src/lib/notification-visibility.ts";

assert.equal(isMemberNotificationVisible({ title: "Abriu um horário na agenda" }), false);
assert.equal(isMemberNotificationVisible({ title: "Sua call foi remarcada" }), true);
assert.equal(isMemberNotificationVisible({ title: "Nova resposta à sua dúvida" }), true);
console.log("notification-visibility: ok");