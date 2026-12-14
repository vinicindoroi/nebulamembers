function base64(bytes: Uint8Array) { return btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join("")); }
function bytes(value: string) { return Uint8Array.from(atob(value), (c) => c.charCodeAt(0)); }
async function key() {
  const secret = process.env["META_TOKENS_SECRET"];
  if (!secret) throw new Error("A conexão Facebook ainda não foi configurada.");
  const raw = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret));
  return crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
}

/** What the ciphertext holds; part of the AES-GCM associated data so a token and an app secret can't be swapped. */
export type MetaSecretKind = "token" | "app-secret";
// v2 ciphertexts bind user AND kind. Values without the prefix are the original format (user id only) and still decrypt.
const V2 = "v2:";
const aad = (userId: string, kind: MetaSecretKind | null) => new TextEncoder().encode(kind ? `meta-${kind}:${userId}` : userId);

export async function encryptMetaToken(token: string, userId: string, kind: MetaSecretKind = "token") {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: aad(userId, kind) }, await key(), new TextEncoder().encode(token)));
  const packed = new Uint8Array(iv.length + ciphertext.length);
  packed.set(iv); packed.set(ciphertext, iv.length);
  return V2 + base64(packed);
}
export async function decryptMetaToken(value: string, userId: string, kind: MetaSecretKind = "token") {
  const v2 = value.startsWith(V2);
  const packed = bytes(v2 ? value.slice(V2.length) : value);
  const result = await crypto.subtle.decrypt({ name: "AES-GCM", iv: packed.subarray(0, 12), additionalData: aad(userId, v2 ? kind : null) }, await key(), packed.subarray(12));
  return new TextDecoder().decode(result);
}
export async function hashState(value: string) {
  return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value))), (b) => b.toString(16).padStart(2, "0")).join("");
}
