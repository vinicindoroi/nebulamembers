import assert from "node:assert/strict";
import { isMemberNotificationVisible, isNotificationForUser } from "../src/lib/notification-visibility.ts";

assert.equal(isMemberNotificationVisible({ title: "Abriu um horário na agenda" }), false);
assert.equal(isMemberNotificationVisible({ title: "Sua call foi remarcada" }), true);
assert.equal(isMemberNotificationVisible({ title: "Nova resposta à sua dúvida" }), true);

assert.equal(isNotificationForUser({ title: "Stripe: saques desativados", recipient_id: "student-1" }, "admin-1", "pro"), false);
assert.equal(isNotificationForUser({ title: "Stripe: saques desativados", recipient_id: "admin-1" }, "admin-1", "pro"), true);
assert.equal(isNotificationForUser({ title: "Aviso geral", recipient_id: null, audience: "all" }, "admin-1", "pro"), true);
assert.equal(isNotificationForUser({ title: "Aviso Starter", recipient_id: null, audience: "starter" }, "admin-1", "pro"), false);
assert.equal(isNotificationForUser({ title: "Aviso Pro", recipient_id: null, audience: "pro" }, "admin-1", "pro"), true);
assert.equal(isNotificationForUser({ title: "Abriu um horário na agenda", recipient_id: "admin-1" }, "admin-1", "pro"), false);
console.log("notification-visibility: ok");