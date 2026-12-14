import assert from "node:assert/strict";
import { evaluateOwnAppToken, ownAppInputSchema } from "../src/lib/meta/core.ts";

const now = Date.parse("2026-12-14T12:00:00Z");
const app = "123456789012345";
const base = { app_id: app, is_valid: true, type: "SYSTEM_USER", expires_at: 0, scopes: ["ads_read", "ads_management"] };

// Token do usuário do sistema sem validade: aceito, sem troca, com edição liberada.
assert.deepEqual(evaluateOwnAppToken(base, app, now), { ok: true, expiresAt: null, extend: false, canManage: true });
// Só ads_read: conecta em modo leitura.
const readOnly = evaluateOwnAppToken({ ...base, scopes: ["ads_read"] }, app, now);
assert.equal(readOnly.ok && readOnly.canManage, false);
assert.equal(readOnly.ok, true);
// Token pessoal curto: aceito e marcado para virar o de 60 dias.
const personal = evaluateOwnAppToken({ ...base, type: "USER", expires_at: now / 1000 + 3600 }, app, now);
assert.equal(personal.ok && personal.extend, true);
assert.equal(personal.ok && personal.expiresAt, new Date(now + 3600_000).toISOString());
// Recusados: inválido, vencido, de outro app, sem leitura de anúncios.
assert.equal(evaluateOwnAppToken({ ...base, is_valid: false }, app, now).ok, false);
assert.equal(evaluateOwnAppToken({ ...base, expires_at: now / 1000 - 1 }, app, now).ok, false);
assert.equal(evaluateOwnAppToken({ ...base, app_id: "999999999" }, app, now).ok, false);
assert.equal(evaluateOwnAppToken({ ...base, scopes: ["public_profile"] }, app, now).ok, false);
assert.equal(evaluateOwnAppToken({ ...base, scopes: undefined }, app, now).ok, false);

// Formato dos dados colados (espaços nas pontas são tolerados).
const good = { appId: ` ${app} `, appSecret: "0123456789abcdef0123456789abcdef", token: "EAA" + "b".repeat(180) };
assert.equal(ownAppInputSchema.parse(good).appId, app);
assert.equal(ownAppInputSchema.safeParse({ ...good, appId: "meu-app" }).success, false);
assert.equal(ownAppInputSchema.safeParse({ ...good, appSecret: "curta" }).success, false);
assert.equal(ownAppInputSchema.safeParse({ ...good, token: "EAA curto" }).success, false);
console.log("meta-own-app: validação do token e dos dados do app próprio OK");
