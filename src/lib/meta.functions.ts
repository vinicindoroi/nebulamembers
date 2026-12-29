import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { evaluateOwnAppToken, metaDateRange, metaPeriodSchema, metaReportSchema, oauthStateValid, ownAppInputSchema } from "./meta/core";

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
    const { error } = await db.from("student_meta_connections").upsert({ user_id: context.userId, facebook_user_id: identity.id, token_ciphertext: await encryptMetaToken(credentials.token, context.userId), facebook_name: identity.name, expires_at: credentials.expiresAt, connected_at: new Date().toISOString(), app_id: null, app_secret_ciphertext: null, can_manage: true }, { onConflict: "user_id,facebook_user_id" });
    if (error) throw new Error("Não foi possível salvar sua conexão Facebook.");
    return { name: identity.name };
  });

import { loadProfiles } from "./meta/profiles.server";

/** Main path: the member connects the Meta app they created themselves, so nothing waits on the Nebula app. */
export const connectOwnMetaApp = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => {
    const parsed = ownAppInputSchema.safeParse(data);
    if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Confira os dados do app.");
    return parsed.data;
  })
  .handler(async ({ context, data }) => {
    const { approvedMetaUser, metaStore } = await import("./meta/storage.server");
    await approvedMetaUser(context.supabase);
    const { inspectMetaToken, extendMetaToken, createMetaReader, MetaError } = await import("./meta/api.server");
    const { encryptMetaToken } = await import("./meta/crypto.server");
    let info;
    try { info = await inspectMetaToken(data.appId, data.appSecret, data.token); }
    catch (error) {
      if (error instanceof MetaError && error.quota) throw new Error("A Meta limitou as consultas por alguns minutos. Espere um pouco e tente conectar de novo.");
      // 101 = app id/secret pair rejected; 190 here is the app token built from them, not the pasted token.
      if (error instanceof MetaError && (error.code === 101 || error.code === 190 || error.code === 100)) throw new Error("A Meta não reconheceu esse ID do app com essa chave secreta. Confira os dois em Configurações do app → Básico.");
      throw new Error("Não foi possível falar com a Meta agora. Tente de novo em instantes.");
    }
    const check = evaluateOwnAppToken(info, data.appId);
    if (!check.ok) throw new Error(check.error);
    let token = data.token, expiresAt = check.expiresAt;
    if (check.extend) {
      // Best effort: a failed extension keeps the valid short token and its real expiry.
      const long = await extendMetaToken(data.appId, data.appSecret, data.token).catch(() => null);
      if (long) { token = long.token; expiresAt = long.expiresAt; }
    }
    let identity;
    try { identity = await createMetaReader(token, data.appSecret).whoAmI(); }
    catch (error) { throw new Error(error instanceof MetaError ? error.message : "Não foi possível confirmar o token na Meta."); }
    const db = await metaStore();
    const { error: cacheError } = await db.from("student_meta_reports").delete().eq("user_id", context.userId).like("cache_key", "accounts:%");
    if (cacheError) throw new Error("Não foi possível atualizar a conexão.");
    // The pre-multi-profile row is replaced; tell the member instead of removing it silently.
    const { data: legacy } = await db.from("student_meta_connections").delete().eq("user_id", context.userId).eq("facebook_user_id", "legacy").select("id");
    // The system user is usually called "Nebula" (guide step 4) for everyone; the app's own name tells connections apart.
    const name = info.application?.trim() || identity.name || `App ${data.appId}`;
    const { error } = await db.from("student_meta_connections").upsert({
      user_id: context.userId, facebook_user_id: identity.id, facebook_name: name,
      token_ciphertext: await encryptMetaToken(token, context.userId, "token"), app_id: data.appId,
      app_secret_ciphertext: await encryptMetaToken(data.appSecret, context.userId, "app-secret"), can_manage: check.canManage,
      expires_at: expiresAt, connected_at: new Date().toISOString(),
    }, { onConflict: "user_id,facebook_user_id" });
    if (error) throw new Error("Não foi possível salvar a conexão do seu app.");
    return { name, canManage: check.canManage, expiresAt, replacedLegacy: (legacy?.length ?? 0) > 0 };
  });

export const getMetaConnection = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const storage = await import("./meta/storage.server");
    await storage.approvedMetaUser(context.supabase);
    const { integrationOwner } = await import("./group-integrations.server");
    const { ownerId, shared, ownerName } = await integrationOwner(context.userId, "meta");
    const { configured, nebulaLogin, profiles } = await loadProfiles(ownerId);
    const seen = new Set<string>();
    const accounts = profiles.flatMap((p) => p.accounts).filter((a) => a.enabled && !seen.has(a.id) && seen.add(a.id));
    // Tokens and app secrets never leave the server.
    // shared = connected by a group peer: this member uses it but cannot disconnect it or change its accounts.
    return { configured, nebulaLogin, connected: profiles.length > 0, shared, ownerName, profiles: profiles.map(({ token: _t, secret: _s, ...p }) => p), accounts };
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
    const [storage, { createMetaReader }] = await Promise.all([
      import("./meta/storage.server"), import("./meta/api.server"),
    ]);
    await storage.approvedMetaUser(context.supabase);
    const { ownerId } = await (await import("./group-integrations.server")).integrationOwner(context.userId, "meta");
    const { version, profiles } = await loadProfiles(ownerId);
    const owner = profiles.find((p) => p.token && p.accounts.some((a) => a.id === data.accountId && a.enabled));
    const account = owner?.accounts.find((a) => a.id === data.accountId);
    if (!owner?.token || !account) throw new Error("Essa conta não está autorizada ou foi desativada.");
    const range = metaDateRange(data.period, account.timezone_name);
    const cacheKey = `${version}:${account.id}:${range.since}:${range.until}`;
    const cached = await storage.cachedMeta(ownerId, cacheKey);
    if (cached) return metaReportSchema.parse(cached);
    const { enabled: _e, ...plain } = account;
    const report = await createMetaReader(owner.token, owner.secret).report(plain, data.period);
    await storage.saveMetaCache(ownerId, cacheKey, { ...report, account: { ...report.account }, range: { ...report.range }, campaigns: report.campaigns.map((campaign) => ({ ...campaign })) }, report.retryAt);
    return report;
  });

export const getDashboardMetaSpend = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), currency: z.string().regex(/^[A-Z]{3}$/), refresh: z.boolean().default(false), revenueCurrencies: z.array(z.string().regex(/^[A-Z]{3}$/)).max(20).default([]) }).strict().refine((data) => data.from <= data.to && Date.parse(data.to) - Date.parse(data.from) <= 90 * 86_400_000, "Período inválido.").parse(data))
  .handler(async ({ context, data }) => {
    const { approvedMetaUser } = await import("./meta/storage.server");
    await approvedMetaUser(context.supabase);
    const { ownerId } = await (await import("./group-integrations.server")).integrationOwner(context.userId, "meta");
    const { fetchMetaCampaignRows } = await import("./meta/campaign-data.server");
    const { exchangeRate } = await import("./revenue-exchange.server");
    const { dashboardInvestment } = await import("./meta/dashboard-roas");
    const input = { level: "account" as const, from: data.from, to: data.to, refresh: data.refresh, maxAgeMs: 3 * 60_000 };
    let result = await fetchMetaCampaignRows(ownerId, input);
    // One retry for accounts that failed transiently. Never after a Meta throttle: an immediate retry only spends more quota.
    if (!result.quotaLimited && (result.warnings.length || result.rows.length !== result.targets.length)) result = await fetchMetaCampaignRows(ownerId, input);
    const currencies = [...new Set(result.rows.flatMap((row) => row.currency ? [row.currency.toUpperCase()] : []))];
    const rates = Object.fromEntries(await Promise.all(currencies.map(async (currency) => [currency, await exchangeRate(currency, data.currency)] as const)));
    const complete = result.warnings.length === 0 && result.rows.length === result.targets.length;
    const revenueRates = Object.fromEntries(await Promise.all(data.revenueCurrencies.map(async (c) => [c, await exchangeRate(c, data.currency)] as const)));
    return {
      revenueRates,
      spend: complete ? dashboardInvestment(result.rows, data.currency, rates) : null,
      currency: data.currency,
      fetchedAt: result.fetchedAt,
      accountCount: result.targets.length,
      warning: !complete ? "Investimento Meta incompleto; ROAS indisponível." : null,
    };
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
