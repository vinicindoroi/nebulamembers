import assert from "node:assert/strict";
process.env["META_TOKENS_SECRET"] = "test-secret-with-enough-entropy-0123456789";
const { encryptMetaToken, decryptMetaToken } = await import("../src/lib/meta/crypto.server.ts");

const sealed = await encryptMetaToken("EAA-token", "user-a");
assert.ok(sealed.startsWith("v2:"));
assert.equal(await decryptMetaToken(sealed, "user-a"), "EAA-token");
// Outro aluno não abre.
await assert.rejects(() => decryptMetaToken(sealed, "user-b"));
// Token e chave secreta não podem ser trocados de coluna.
const secret = await encryptMetaToken("0123456789abcdef0123456789abcdef", "user-a", "app-secret");
await assert.rejects(() => decryptMetaToken(secret, "user-a", "token"));
assert.equal(await decryptMetaToken(secret, "user-a", "app-secret"), "0123456789abcdef0123456789abcdef");

// Formato antigo (sem prefixo, AAD = id do usuário) continua abrindo.
const raw = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(process.env["META_TOKENS_SECRET"]));
const key = await crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt"]);
const iv = crypto.getRandomValues(new Uint8Array(12));
const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: new TextEncoder().encode("user-a") }, key, new TextEncoder().encode("old-token")));
const legacy = btoa(String.fromCharCode(...iv, ...ct));
assert.equal(await decryptMetaToken(legacy, "user-a"), "old-token");
assert.equal(await decryptMetaToken(legacy, "user-a", "app-secret"), "old-token");
console.log("meta-crypto: AES-GCM por usuário e por tipo, formato antigo compatível OK");
