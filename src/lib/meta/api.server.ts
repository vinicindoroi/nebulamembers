import { z } from "zod";
import { accountSchema, campaignSchema, insightSchema, campaignMetrics, metaDateRange, type MetaAccount, type MetaPeriod, type MetaReport } from "./core.ts";

export function metaConfig() {
  const appId = process.env["META_APP_ID"];
  const appSecret = process.env["META_APP_SECRET"];
  const configId = process.env["META_LOGIN_CONFIG_ID"];
  const version = process.env["META_GRAPH_VERSION"];
  if (!appId || !appSecret || !configId || !version || !/^v\d+\.\d+$/.test(version)) return null;
  return { appId, appSecret, configId, version };
}
/** Newest-but-settled default; Marketing API versions expire about a year after release. */
export const DEFAULT_META_GRAPH_VERSION = "v26.0";
/** Oldest major still accepted from META_GRAPH_VERSION; older values fall back to the default. */
const MIN_META_GRAPH_MAJOR = 25;
/** Graph version for every Meta call; own-app connections work even without the Nebula app settings. */
export function metaGraphVersion() {
  const version = process.env["META_GRAPH_VERSION"];
  const match = version ? /^v(\d+)\.\d+$/.exec(version) : null;
  return match && Number(match[1]) >= MIN_META_GRAPH_MAJOR ? version! : DEFAULT_META_GRAPH_VERSION;
}
const QUOTA_CODES = [4, 17, 32, 613, 80000, 80003, 80004, 80014];
const PERMISSION_CODES = [10, 200, 294];
export class MetaError extends Error {
  // Plain fields (no constructor parameter properties) so Node's type stripping can load this file in tests.
  status: number;
  code: number;
  retryAt: string | null;
  constructor(status: number, code: number, message: string, retryAt: string | null = null) {
    super(message);
    this.status = status; this.code = code; this.retryAt = retryAt;
  }
  get reconnect() { return this.code === 190; }
  get quota() { return this.status === 429 || QUOTA_CODES.includes(this.code); }
  get permission() { return PERMISSION_CODES.includes(this.code) || (this.code > 200 && this.code < 300); }
}

/** Plain-Portuguese text for the Meta errors members actually hit; Meta's own text otherwise. */
export function friendlyMetaMessage(code: number, status: number, metaText: string) {
  if (code === 190) return "A Meta não aceita mais este acesso (token vencido, apagado ou trocado). Gere um token novo e conecte de novo.";
  if (status === 429 || QUOTA_CODES.includes(code)) return "A Meta limitou as consultas desta conta por alguns minutos. Os dados voltam sozinhos; evite sincronizar várias vezes seguidas.";
  if (PERMISSION_CODES.includes(code) || (code > 200 && code < 300)) return "A Meta recusou: esta conexão não tem permissão para isso nesta conta. Confira se a conta foi liberada com \"Gerenciar campanhas\" para o usuário do sistema.";
  return `Meta (${status}): ${metaText}`;
}
async function jsonResponse(response: Response, sensitive: string[]) {
  const body: unknown = await response.json().catch(() => null);
  const failure = z.object({ error: z.object({ code: z.number().optional(), message: z.string().optional(), error_user_msg: z.string().optional() }) }).safeParse(body);
  if (!response.ok || failure.success) {
    let message = failure.success ? failure.data.error.error_user_msg ?? failure.data.error.message ?? "Não foi possível consultar a Meta." : "Não foi possível consultar a Meta.";
    for (const secret of sensitive) if (secret) message = message.split(secret).join("[oculto]");
    message = message.replace(/https?:\/\/\S+/g, "[endereço omitido]").slice(0, 400);
    const retryHeader = response.headers.get("Retry-After");
    const retryTime = retryHeader ? Number.isFinite(Number(retryHeader)) ? Date.now() + Number(retryHeader) * 1000 : Date.parse(retryHeader) : 0;
    const code = failure.success ? failure.data.error.code ?? 0 : 0;
    throw new MetaError(response.status, code, friendlyMetaMessage(code, response.status, message), new Date(Math.max(Date.now() + 15 * 60_000, Number.isFinite(retryTime) ? retryTime : 0)).toISOString());
  }
  return body;
}
export async function exchangeMetaCode(code: string, redirectUri: string) {
  const config = metaConfig();
  if (!config) throw new Error("A conexão Facebook ainda não foi configurada.");
  const exchange = async (params: Record<string, string>) => {
    const url = new URL(`https://graph.facebook.com/${config.version}/oauth/access_token`);
    url.search = new URLSearchParams({ client_id: config.appId, client_secret: config.appSecret, ...params }).toString();
    const response = await fetch(url, { signal: AbortSignal.timeout(15_000), redirect: "manual" });
    return z.object({ access_token: z.string(), expires_in: z.number().optional() }).parse(await jsonResponse(response, [config.appSecret, code, ...Object.values(params)]));
  };
  const short = await exchange({ code, redirect_uri: redirectUri });
  const long = await exchange({ grant_type: "fb_exchange_token", fb_exchange_token: short.access_token });
  if (!long.expires_in || long.expires_in <= 0) throw new Error("Configure o login da Meta para autorizações de usuário com validade definida.");
  return { token: long.access_token, expiresAt: new Date(Date.now() + long.expires_in * 1000).toISOString() };
}
/** Checks a pasted token against the member's own app: which app issued it, its permissions and expiry. */
export async function inspectMetaToken(appId: string, appSecret: string, token: string) {
  const url = new URL(`https://graph.facebook.com/${metaGraphVersion()}/debug_token`);
  url.search = new URLSearchParams({ input_token: token }).toString();
  const response = await fetch(url, { headers: { Authorization: `Bearer ${appId}|${appSecret}` }, signal: AbortSignal.timeout(15_000), redirect: "manual" });
  const body = await jsonResponse(response, [token, appSecret]);
  return z.object({ data: z.object({
    app_id: z.string().optional(), application: z.string().optional(), type: z.string().optional(), is_valid: z.boolean().optional(),
    expires_at: z.number().optional(), data_access_expires_at: z.number().optional(), scopes: z.array(z.string()).optional(),
    error: z.object({ code: z.number().optional(), message: z.string().optional() }).optional(),
  }) }).parse(body).data;
}
/** Trades a short personal token from the member's own app for the 60-day one. */
export async function extendMetaToken(appId: string, appSecret: string, token: string) {
  // POST keeps the secret and the token out of the URL (and so out of any request log).
  const response = await fetch(`https://graph.facebook.com/${metaGraphVersion()}/oauth/access_token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: appId, client_secret: appSecret, grant_type: "fb_exchange_token", fb_exchange_token: token }),
    signal: AbortSignal.timeout(15_000), redirect: "manual",
  });
  const long = z.object({ access_token: z.string(), expires_in: z.number().optional() }).parse(await jsonResponse(response, [token, appSecret]));
  return { token: long.access_token, expiresAt: long.expires_in && long.expires_in > 0 ? new Date(Date.now() + long.expires_in * 1000).toISOString() : null };
}
/** `appSecret` is the member's own app secret; without it the token belongs to the Nebula app. */
export function createMetaReader(token: string, appSecret?: string | null) {
  const signer = () => {
    const secret = appSecret ?? metaConfig()?.appSecret;
    if (!secret) throw new Error("A conexão Facebook ainda não foi configurada.");
    return { appSecret: secret, version: metaGraphVersion() };
  };
  const get = async (path: string, params: Record<string, string> = {}) => {
    const config = signer();
    const secretKey = await crypto.subtle.importKey("raw", new TextEncoder().encode(config.appSecret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    const proof = Array.from(new Uint8Array(await crypto.subtle.sign("HMAC", secretKey, new TextEncoder().encode(token))), (b) => b.toString(16).padStart(2, "0")).join("");
    const url = new URL(`https://graph.facebook.com/${config.version}/${path}`);
    url.search = new URLSearchParams({ ...params, appsecret_proof: proof }).toString();
    const response = await fetch(url, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(20_000), redirect: "manual" });
    return jsonResponse(response, [token, config.appSecret, proof]);
  };
  const post = async (path: string, body: Record<string, string>) => {
    const config = signer();
    const secretKey = await crypto.subtle.importKey("raw", new TextEncoder().encode(config.appSecret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    const proof = Array.from(new Uint8Array(await crypto.subtle.sign("HMAC", secretKey, new TextEncoder().encode(token))), (b) => b.toString(16).padStart(2, "0")).join("");
    const response = await fetch(`https://graph.facebook.com/${config.version}/${path}`, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ ...body, appsecret_proof: proof }), signal: AbortSignal.timeout(20_000), redirect: "manual" });
    return jsonResponse(response, [token, config.appSecret, proof]);
  };
  const list = async <T>(path: string, schema: z.ZodType<T>, params: Record<string, string> = {}) => {
    const rows: T[] = [];
    let after: string | undefined;
    for (let page = 0; page < 10; page++) {
      let raw: unknown;
      try { raw = await get(path, { ...params, limit: "100", ...(after ? { after } : {}) }); }
      catch (error) {
        if (error instanceof MetaError && error.quota) return { rows, partial: true, warning: error.message, retryAt: error.retryAt };
        throw error;
      }
      const response = z.object({ data: z.array(schema), paging: z.object({ next: z.string().optional(), cursors: z.object({ after: z.string().optional() }).optional() }).optional() }).parse(raw);
      rows.push(...response.data);
      // Never follow provider next URLs, which may contain credentials.
      if (!response.paging?.next) return { rows, partial: false, warning: null, retryAt: null };
      after = response.paging.cursors?.after;
      if (!after) return { rows, partial: true, warning: null, retryAt: null };
    }
    return { rows, partial: true, warning: null, retryAt: null };
  };
  return {
    get, post, list,
    /** Name and id behind the token (a person or a Business system user); permissions are checked by the caller. */
    async whoAmI() {
      return z.object({ id: z.string(), name: z.string().optional() }).parse(await get("me", { fields: "id,name" }));
    },
    async identity() {
      const permissions = await list("me/permissions", z.object({ permission: z.string(), status: z.string() }));
      if (!permissions.rows.some((p) => p.permission === "ads_read" && p.status === "granted")) throw new Error("Autorize a leitura das campanhas para conectar o Facebook.");
      return z.object({ id: z.string(), name: z.string() }).parse(await get("me", { fields: "id,name" }));
    },
    /**
     * Direct accounts plus Business Manager (owned + client) accounts, like TRACKLY: /me/adaccounts misses BM-only access.
     * `businessEdges: false` for system-user tokens: /me/adaccounts is exactly what was assigned to them, while the BM
     * edges can list accounts the token cannot read, which would break every report that includes them.
     */
    async accounts(options: { businessEdges?: boolean } = {}) {
      const fields = "id,name,currency,timezone_name,account_status";
      const direct = await list("me/adaccounts", accountSchema, { fields });
      if (options.businessEdges === false) return direct;
      const byId = new Map(direct.rows.map((a) => [a.id, a]));
      try {
        const businesses = await list("me/businesses", z.object({ id: z.string() }), { fields: "id" });
        const bmEdges = businesses.rows.flatMap((b) => ["owned_ad_accounts", "client_ad_accounts"].map((edge) => ({ bId: b.id, edge })));
        const bmResults = await Promise.all(bmEdges.map(({ bId, edge }) => list(`${bId}/${edge}`, accountSchema, { fields }).catch(() => ({ rows: [] as z.infer<typeof accountSchema>[], partial: false, warning: null, retryAt: null }))));
        for (const result of bmResults) for (const a of result.rows) if (!byId.has(a.id)) byId.set(a.id, a);
      } catch { /* business_management not granted: direct accounts only */ }
      return { ...direct, rows: [...byId.values()] };
    },
    async report(account: MetaAccount, period: MetaPeriod): Promise<MetaReport> {
      const range = metaDateRange(period, account.timezone_name);
      const campaigns = await list(`${account.id}/campaigns`, campaignSchema, { fields: "id,name,objective,effective_status", filtering: JSON.stringify([{ field: "effective_status", operator: "NOT_IN", value: ["ARCHIVED", "DELETED"] }]) });
      const insights = campaigns.retryAt ? { rows: [], partial: true, warning: campaigns.warning, retryAt: campaigns.retryAt } : await list(`${account.id}/insights`, insightSchema, { level: "campaign", fields: "campaign_id,spend,impressions,inline_link_clicks,actions,action_values", time_range: JSON.stringify(range), use_unified_attribution_setting: "true" });
      const byId = new Map(insights.rows.map((row) => [row.campaign_id, row]));
      return { account, range, campaigns: campaigns.rows.map((campaign) => campaignMetrics(campaign, byId.get(campaign.id), !insights.partial)).sort((a, b) => b.spend - a.spend), partial: campaigns.partial || insights.partial, fetchedAt: new Date().toISOString(), warning: campaigns.warning ?? insights.warning, retryAt: campaigns.retryAt ?? insights.retryAt };
    },
  };
}