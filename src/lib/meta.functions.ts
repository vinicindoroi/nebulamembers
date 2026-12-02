import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { accountSchema, metaDateRange, metaPeriodSchema, metaReportSchema, oauthStateValid } from "./meta/core";

export const startMetaConnection = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { approvedMetaUser, metaStore } = await import("./meta/storage.server");
    await approvedMetaUser(context.supabase);
    const { metaConfig } = await import("./meta/api.server");
    const config = metaConfig();
    if (!config) throw new Error("A conexão Facebook aguarda configuração pela administração.");
    const request = getRequest();
    const url = new URL(request.url);
    const forwarded = url.hostname === "localhost" ? request.headers.get("x-forwarded-host") : null;
    const origin = forwarded ? new URL(`https://${forwarded}`).origin : url.origin;
    const redirectUri = `${origin}/api/public/meta/callback`;
    const state = Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, "0")).join("");
    const { hashState } = await import("./meta/crypto.server");
    const db = await metaStore();
    const { error: clearError } = await db.from("student_meta_oauth_states").delete().eq("user_id", context.userId);
    if (clearError) throw new Error("Não foi possível iniciar a conexão.");
    const { error } = await db.from("student_meta_oauth_states").insert({ user_id: context.userId, state_hash: await hashState(state), redirect_uri: redirectUri, expires_at: new Date(Date.now() + 10 * 60_000).toISOString() });
    if (error) throw new Error("Não foi possível iniciar a conexão.");
    const auth = new URL(`https://www.facebook.com/${config.version}/dialog/oauth`);
    auth.search = new URLSearchParams({ client_id: config.appId, redirect_uri: redirectUri, state, config_id: config.configId, response_type: "code", override_default_response_type: "true", auth_type: "rerequest" }).toString();
    return { authorizationUrl: auth.toString() };
  });

export const finishMetaConnection = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ state: z.string().regex(/^[a-f0-9]{64}$/), code: z.string().min(1).max(4096) }).strict().parse(data))
  .handler(async ({ context, data }) => {
    const { approvedMetaUser, metaStore } = await import("./meta/storage.server");
    await approvedMetaUser(context.supabase);
    const { hashState, encryptMetaToken } = await import("./meta/crypto.server");
    const db = await metaStore();
    // Atomic, one-use consumption binds this authorization to the signed-in app user.
    const { data: stateRow, error: stateError } = await db.from("student_meta_oauth_states").delete().eq("state_hash", await hashState(data.state)).eq("user_id", context.userId).gt("expires_at", new Date().toISOString()).select("user_id,expires_at,redirect_uri").maybeSingle();
    if (stateError || !oauthStateValid(stateRow, context.userId) || !stateRow) throw new Error("Essa conexão expirou ou pertence a outra sessão. Tente novamente.");
    const { exchangeMetaCode, createMetaReader } = await import("./meta/api.server");
    const credentials = await exchangeMetaCode(data.code, stateRow.redirect_uri);
    const identity = await createMetaReader(credentials.token).identity();
    const { error: cacheError } = await db.from("student_meta_reports").delete().eq("user_id", context.userId).like("cache_key", "accounts:%");
    if (cacheError) throw new Error("Não foi possível atualizar a conexão.");
    await db.from("student_meta_connections").delete().eq("user_id", context.userId).eq("facebook_user_id", "legacy");
    const { error } = await db.from("student_meta_connections").upsert({ user_id: context.userId, facebook_user_id: identity.id, token_ciphertext: await encryptMetaToken(credentials.token, context.userId), facebook_name: identity.name, expires_at: credentials.expiresAt, connected_at: new Date().toISOString() }, { onConflict: "user_id,facebook_user_id" });
    if (error) throw new Error("Não foi possível salvar sua conexão Facebook.");
    return { name: identity.name };
  });

type MetaAccountRow = z.infer<typeof accountSchema> & { enabled: boolean };
const cachedAccountsSchema = z.object({ rows: z.array(accountSchema), partial: z.boolean() });

async function loadProfiles(userId: string) {
  const storage = await import("./meta/storage.server");
  const { metaConfig, createMetaReader, MetaError } = await import("./meta/api.server");
  const config = metaConfig();
  const rows = await storage.metaConnections(userId);
  const settings = await storage.metaAccountSettings(userId);
  const profiles = await Promise.all(rows.map(async (row) => {
    const base = { id: row.id, name: row.facebook_name, expiresAt: row.expires_at };
    const token = config ? await storage.metaTokenFor(row, userId) : null;
    if (!token || !config) return { ...base, reconnect: true, partial: false, accounts: [] as Array<MetaAccountRow>, token: null as string | null };
    try {
      const key = `accounts:${config.version}:${row.id}`;
      const cached = await storage.cachedMeta(userId, key);
      const list = cached ? cachedAccountsSchema.parse(cached) : await createMetaReader(token).accounts();
      if (!cached) await storage.saveMetaCache(userId, key, { rows: list.rows.map((a) => ({ ...a })), partial: list.partial }, "retryAt" in list && typeof list.retryAt === "string" ? list.retryAt : null);
      return { ...base, reconnect: false, partial: list.partial, token, accounts: list.rows.map((a) => ({ ...a, enabled: settings.get(a.id) ?? true })) };
    } catch (error) {
      if (error instanceof MetaError && error.reconnect) return { ...base, reconnect: true, partial: false, accounts: [] as Array<MetaAccountRow>, token: null as string | null };
      throw error;
    }
  }));
  return { configured: !!config, config, profiles };
}

export const getMetaConnection = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const storage = await import("./meta/storage.server");
    await storage.approvedMetaUser(context.supabase);
    const { configured, profiles } = await loadProfiles(context.userId);
    const seen = new Set<string>();
    const accounts = profiles.flatMap((p) => p.accounts).filter((a) => a.enabled && !seen.has(a.id) && seen.add(a.id));
    return { configured, connected: profiles.length > 0, profiles: profiles.map(({ token: _t, ...p }) => p), accounts };
  });

export const setMetaAccountsEnabled = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ accountIds: z.array(z.string().regex(/^act_\d+$/)).min(1).max(500), enabled: z.boolean() }).strict().parse(data))
  .handler(async ({ context, data }) => {
    const { approvedMetaUser, metaStore } = await import("./meta/storage.server");
    await approvedMetaUser(context.supabase);
    const db = await metaStore();
    const { error } = await db.from("student_meta_account_settings").upsert(data.accountIds.map((account_id) => ({ user_id: context.userId, account_id, enabled: data.enabled })));
    if (error) throw new Error("Não foi possível atualizar as contas.");
    return { ok: true };
  });

export const getMetaCampaigns = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ accountId: z.string().regex(/^act_\d+$/), period: metaPeriodSchema }).strict().parse(data))
  .handler(async ({ context, data }) => {
    const storage = await import("./meta/storage.server");
    await storage.approvedMetaUser(context.supabase);
    const { createMetaReader } = await import("./meta/api.server");
    const { config, profiles } = await loadProfiles(context.userId);
    if (!config) throw new Error("Reconecte seu Facebook para consultar as campanhas.");
    const owner = profiles.find((p) => p.token && p.accounts.some((a) => a.id === data.accountId && a.enabled));
    const account = owner?.accounts.find((a) => a.id === data.accountId);
    if (!owner?.token || !account) throw new Error("Essa conta não está autorizada ou foi desativada.");
    const range = metaDateRange(data.period, account.timezone_name);
    const cacheKey = `${config.version}:${account.id}:${range.since}:${range.until}`;
    const cached = await storage.cachedMeta(context.userId, cacheKey);
    if (cached) return metaReportSchema.parse(cached);
    const { enabled: _e, ...plain } = account;
    const report = await createMetaReader(owner.token).report(plain, data.period);
    await storage.saveMetaCache(context.userId, cacheKey, { ...report, account: { ...report.account }, range: { ...report.range }, campaigns: report.campaigns.map((campaign) => ({ ...campaign })) }, report.retryAt);
    return report;
  });

export const disconnectMeta = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ connectionId: z.string().uuid().optional() }).strict().parse(data ?? {}))
  .handler(async ({ context, data }) => {
    const { approvedMetaUser, metaStore } = await import("./meta/storage.server");
    await approvedMetaUser(context.supabase);
    const db = await metaStore();
    let del = db.from("student_meta_connections").delete().eq("user_id", context.userId);
    if (data.connectionId) del = del.eq("id", data.connectionId);
    const { error } = await del;
    if (error) throw new Error("Não foi possível desconectar seu Facebook.");
    const { count } = await db.from("student_meta_connections").select("id", { count: "exact", head: true }).eq("user_id", context.userId);
    const tables = count ? ["student_meta_reports"] as const : ["student_meta_oauth_states", "student_meta_reports", "student_meta_account_settings"] as const;
    for (const table of tables) {
      const { error: e } = await db.from(table).delete().eq("user_id", context.userId);
      if (e) throw new Error("Não foi possível desconectar seu Facebook.");
    }
    return { ok: true };
  });
