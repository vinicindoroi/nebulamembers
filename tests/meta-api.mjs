import assert from "node:assert/strict";
import { createMetaReader, MetaError } from "../src/lib/meta/api.server.ts";
process.env["META_APP_ID"] = "test-app";
process.env["META_APP_SECRET"] = "test-secret";
process.env["META_LOGIN_CONFIG_ID"] = "test-config";
process.env["META_GRAPH_VERSION"] = "v25.0";
const originalFetch = globalThis.fetch;
const calls = [];
globalThis.fetch = async (input, options) => {
  const url = new URL(input);
  const bearer = new Headers(options.headers).get("Authorization");
  calls.push({ path: url.pathname, after: url.searchParams.get("after"), bearer });
  assert.equal(url.hostname, "graph.facebook.com");
  assert.equal(url.searchParams.has("access_token"), false);
  if (bearer === "Bearer bad-token") return Response.json({ error: { code: 190, message: "Expired bad-token" } }, { status: 401 });
  if (!url.searchParams.get("after")) return Response.json({ data: [{ id: bearer === "Bearer token-a" ? "act_1" : "act_2", name: "Minha conta", currency: "BRL", timezone_name: "America/Sao_Paulo" }], paging: { next: "https://untrusted.test/?access_token=do-not-follow", cursors: { after: "cursor-2" } } });
  return Response.json({ data: [] });
};
try {
  assert.equal((await createMetaReader("token-a").accounts()).rows[0]?.id, "act_1");
  assert.equal((await createMetaReader("token-b").accounts()).rows[0]?.id, "act_2");
  // Só as páginas da lista direta; as contas via Gerenciador de Negócios têm chamadas próprias.
  assert.equal(calls.filter((call) => call.path.endsWith("/me/adaccounts")).length, 4);
  assert.equal(calls[1]?.after, "cursor-2");
  await assert.rejects(() => createMetaReader("bad-token").accounts(), (error) => error instanceof MetaError && error.reconnect && !error.message.includes("bad-token"));
} finally { globalThis.fetch = originalFetch; }
console.log("meta-api: credenciais separadas, paginação segura e reconexão OK");
// App próprio do aluno: versão padrão atual, prova assinada com a chave DO ALUNO, contas só do usuário do sistema,
// troca de token por POST e mensagens em português.
{
  const { createMetaReader: reader, extendMetaToken, inspectMetaToken, metaGraphVersion, DEFAULT_META_GRAPH_VERSION } = await import("../src/lib/meta/api.server.ts");
  const { createHmac } = await import("node:crypto");
  process.env["META_GRAPH_VERSION"] = "v23.0"; // vencida: cai no padrão
  assert.equal(metaGraphVersion(), DEFAULT_META_GRAPH_VERSION);
  process.env["META_GRAPH_VERSION"] = "v27.0";
  assert.equal(metaGraphVersion(), "v27.0");
  delete process.env["META_GRAPH_VERSION"];
  assert.equal(metaGraphVersion(), DEFAULT_META_GRAPH_VERSION);

  const seen = [];
  globalThis.fetch = async (input, options = {}) => {
    const url = new URL(input);
    const body = options.body ? new URLSearchParams(String(options.body)) : null;
    seen.push({ path: url.pathname, query: url.search, method: options.method ?? "GET", body, auth: new Headers(options.headers).get("Authorization") });
    if (url.pathname.endsWith("/debug_token")) return Response.json({ data: { app_id: "123", application: "Meu painel", type: "SYSTEM_USER", is_valid: true, expires_at: 0, scopes: ["ads_read"] } });
    if (url.pathname.endsWith("/oauth/access_token")) return Response.json({ access_token: "long-token", expires_in: 5_184_000 });
    if (url.pathname.endsWith("/me/adaccounts")) return Response.json({ data: [{ id: "act_9", name: "Conta", currency: "BRL", timezone_name: "America/Sao_Paulo" }] });
    if (url.pathname.endsWith("/act_9/campaigns")) return Response.json({ error: { code: 17, message: "User request limit reached" } }, { status: 400 });
    return Response.json({ data: [] });
  };
  try {
    const own = reader("own-token", "member-secret");
    const acc = await own.accounts({ businessEdges: false });
    assert.deepEqual(acc.rows.map((a) => a.id), ["act_9"]);
    assert.equal(seen.some((c) => c.path.endsWith("/me/businesses")), false); // usuário do sistema: só contas atribuídas
    const call = seen.find((c) => c.path.endsWith("/me/adaccounts"));
    const proof = new URLSearchParams(call.query).get("appsecret_proof");
    assert.equal(proof, createHmac("sha256", "member-secret").update("own-token").digest("hex"));
    assert.equal(call.auth, "Bearer own-token");

    const info = await inspectMetaToken("123", "member-secret", "own-token");
    assert.equal(info.application, "Meu painel");
    const dbg = seen.find((c) => c.path.endsWith("/debug_token"));
    assert.equal(dbg.auth, "Bearer 123|member-secret");
    assert.equal(dbg.query.includes("member-secret"), false);

    await extendMetaToken("123", "member-secret", "short-token");
    const ex = seen.find((c) => c.path.endsWith("/oauth/access_token"));
    assert.equal(ex.method, "POST");
    assert.equal(ex.query.includes("member-secret") || ex.query.includes("short-token"), false); // nada sensível na URL
    assert.equal(ex.body.get("client_secret"), "member-secret");

    const limited = await own.report({ id: "act_9", name: "Conta", currency: "BRL", timezone_name: "America/Sao_Paulo" }, 7);
    assert.equal(limited.partial, true);
    assert.match(limited.warning, /limitou as consultas/);
  } finally { globalThis.fetch = originalFetch; }
  console.log("meta-api: app próprio (versão, prova com a chave do aluno, contas atribuídas, POST, limites) OK");
}
