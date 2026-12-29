import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { bestDay, dailySeries, hourlySeries, isRestrictedStripeKey, keyLast4, previousTotals, previousWindow, recentSales, SALES_PERIODS, salesBetween, summarizeDeclines, summarizeSales, validateRange, windowStartUnix, type SalesWindow } from "@/lib/stripe-sales";
import { lifetimeCacheIsFresh } from "@/lib/stripe-lifetime";

const TABLE = "student_stripe_connections" as never;
const LIFETIME_TABLE = "stripe_lifetime_totals" as never;

type LifetimeCache = {
  currency: string;
  revenue: number;
  orders: number;
  livemode: boolean;
  through_ts: number;
  updated_at: string;
};

/** Cached lifetime totals, readable only through this server function's owner check. */
async function readLifetimeCache(userId: string): Promise<LifetimeCache | null> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin
    .from(LIFETIME_TABLE)
    .select("currency, revenue, orders, livemode, through_ts, updated_at")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error((error as any).message);
  return (data as LifetimeCache | null) ?? null;
}

/** Read every charge page and store the net totals so the next open is instant. */
async function recomputeLifetimeTotals(userId: string, key: string, livemode: boolean) {
  const { createStripeReader } = await import("./stripe-api.server");
  const { lifetimeRevenue } = await import("./stripe-lifetime");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const until = String(Math.floor(Date.now() / 1000));
  const { stripeGet } = createStripeReader();
  const summary = await lifetimeRevenue((cursor) => stripeGet(key, "/charges", [
    ["limit", "100"], ["status", "succeeded"], ["created[lte]", until],
    ...(cursor ? [["starting_after", cursor] as [string, string]] : []),
  ]));
  if (summary.currency) {
    const { error } = await supabaseAdmin.from(LIFETIME_TABLE).upsert(
      {
        user_id: userId,
        currency: summary.currency,
        revenue: summary.revenue,
        orders: summary.orders,
        livemode,
        through_ts: Number(until),
        updated_at: new Date().toISOString(),
      } as never,
      { onConflict: "user_id" },
    );
    if (error) throw new Error((error as any).message);
  }
  return summary;
}

async function assertApproved(supabase: any) {
  const { data, error } = await supabase.rpc("is_member_approved");
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Seu cadastro ainda não foi aprovado.");
}

export const getStripeConnection = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertApproved(context.supabase);
    const { ownerId, shared, ownerName } = await (await import("./group-integrations.server")).integrationOwner(context.userId, "stripe");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin
      .from(TABLE)
      .select("key_last4, account_name, livemode, connected_at")
      .eq("user_id", ownerId)
      .maybeSingle();
    if (error) throw new Error((error as any).message);
    const row = data as { key_last4: string; account_name: string | null; livemode: boolean; connected_at: string } | null;
    // shared = connected by a group peer: this member only reads it.
    return row ? { ...row, shared, ownerName } : null;
  });

export const connectStripe = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ key: z.string().trim().min(10).max(300) }).parse(d))
  .handler(async ({ data, context }) => {
    await assertApproved(context.supabase);
    const key = data.key.trim();
    if (!isRestrictedStripeKey(key)) {
      throw new Error("Use uma chave restrita da Stripe (começa com rk_live_ ou rk_test_).");
    }
    const { stripeGet, StripeError } = await import("./stripe-api.server");
    try {
      await stripeGet(key, "/charges", [["limit", "1"]]);
    } catch (e) {
      if (e instanceof StripeError && e.status === 401) throw new Error("A Stripe recusou essa chave. Confira se copiou ela inteira.");
      if (e instanceof StripeError && e.status === 403) throw new Error("A chave não tem permissão de leitura em Charges. Ative “Leitura” e tente de novo.");
      throw new Error("Não foi possível falar com a Stripe agora. Tente de novo em instantes.");
    }
    let accountName: string | null = null;
    try {
      const acct = await stripeGet(key, "/account");
      accountName = acct?.settings?.dashboard?.display_name || acct?.business_profile?.name || acct?.email || null;
    } catch { /* restricted keys may not read the account */ }

    const { encryptStripeKey } = await import("./stripe-crypto.server");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const now = new Date().toISOString();
    const { error } = await supabaseAdmin.from(TABLE).upsert(
      {
        user_id: context.userId,
        key_ciphertext: await encryptStripeKey(key),
        key_last4: keyLast4(key),
        account_name: accountName,
        livemode: key.startsWith("rk_live_"),
        connected_at: now,
        updated_at: now,
        monitor_checked_at: null,
      } as never,
      { onConflict: "user_id" },
    );
    if (error) throw new Error((error as any).message);
    const { error: cacheError } = await supabaseAdmin.from(LIFETIME_TABLE).delete().eq("user_id", context.userId);
    if (cacheError) throw new Error("A Stripe foi conectada, mas não foi possível reiniciar o total acumulado.");
    await supabaseAdmin.from("student_stripe_sales_cache").delete().eq("user_id", context.userId);
    return { ok: true, accountName };
  });

export const disconnectStripe = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from(TABLE).delete().eq("user_id", context.userId);
    if (error) throw new Error((error as any).message);
    const { error: alertError } = await supabaseAdmin.from("student_stripe_alerts")
      .update({ active: false, resolved_at: new Date().toISOString() }).eq("user_id", context.userId).eq("active", true);
    if (alertError) throw new Error("A Stripe foi desconectada, mas não foi possível encerrar os alertas.");
    const { error: cacheError } = await supabaseAdmin.from(LIFETIME_TABLE).delete().eq("user_id", context.userId);
    if (cacheError) throw new Error("A Stripe foi desconectada, mas não foi possível limpar o total acumulado.");
    await supabaseAdmin.from("student_stripe_sales_cache").delete().eq("user_id", context.userId);
    return { ok: true };
  });

export const getStripeSales = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        period: z.union([z.literal("today"), z.number().int().refine((n) => (SALES_PERIODS as readonly number[]).includes(n))]),
        offset: z.number().int().min(-840).max(840),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertApproved(context.supabase);
    const { ownerId } = await (await import("./group-integrations.server")).integrationOwner(context.userId, "stripe");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: row, error } = await supabaseAdmin
      .from(TABLE)
      .select("key_ciphertext, account_name, livemode, updated_at")
      .eq("user_id", ownerId)
      .maybeSingle();
    if (error) throw new Error((error as any).message);
    if (!row) return { connected: false as const };
    const r = row as { key_ciphertext: string; account_name: string | null; livemode: boolean; updated_at: string };

    const [{ decryptStripeKey }, { StripeError }, { cachedStripeSales }] = await Promise.all([
      import("./stripe-crypto.server"), import("./stripe-api.server"), import("./stripe-sales-cache.server"),
    ]);
    const key = await decryptStripeKey(r.key_ciphertext);
    const since = windowStartUnix(data.period as SalesWindow, Math.floor(Date.now() / 1000), data.offset);
    try {
      const now = Math.floor(Date.now() / 1000);
      // One read covering the current and the previous window feeds the comparison; the history
      // reuses the same snapshot. A truncated combined read never replaces exact current numbers.
      const prevWin = previousWindow(data.period as SalesWindow, since, now);
      let read = prevWin ? await cachedStripeSales(ownerId, r.updated_at, key, prevWin[0], now) : null;
      if (read?.truncated) read = null;
      const current = read ? { ...read, sales: read.sales.filter((s) => s.created >= since && s.created <= now) } : await cachedStripeSales(ownerId, r.updated_at, key, since, now);
      const { sales, truncated, checkoutRead } = current;
      const summary = summarizeSales(sales);
      const previous = read && prevWin ? previousTotals(salesBetween(read.sales, prevWin[0], prevWin[1]), summary.currency) : null;
      const full = dailySeries(sales, summary.currency, since, now, data.offset);
      const spark = full.length <= 7 ? full : full.slice(-7);
      return {
        connected: true as const,
        accountName: r.account_name,
        livemode: r.livemode,
        truncated,
        checkoutRead,
        summary,
        previous,
        sparkline: spark.map((p) => ({ r: p.revenue, o: p.orders })),
      };
    } catch (e) {
      if (e instanceof StripeError && (e.status === 401 || e.status === 403)) {
        return { connected: true as const, invalidKey: true as const, accountName: r.account_name, livemode: r.livemode };
      }
      throw new Error("Não foi possível buscar suas vendas na Stripe agora.");
    }
  });

export const getStripeLifetimeRevenue = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertApproved(context.supabase);
    const { ownerId } = await (await import("./group-integrations.server")).integrationOwner(context.userId, "stripe");
    const { data: reported, error: reportedError } = await context.supabase
      .from("member_reported_revenue")
      .select("amount_brl")
      .eq("user_id", context.userId)
      .maybeSingle();
    if (reportedError) throw new Error("Não foi possível consultar seu histórico informado.");
    if (reported) return {
      connected: true as const,
      reportedRevenueBRL: Number(reported.amount_brl),
      stale: false as const,
    };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: row, error } = await supabaseAdmin.from(TABLE)
      .select("key_ciphertext, livemode").eq("user_id", ownerId).maybeSingle();
    if (error) throw new Error((error as any).message);
    if (!row) return { connected: false as const };
    const r = row as { key_ciphertext: string; livemode: boolean };

    const cached = await readLifetimeCache(ownerId);
    if (cached && cached.currency && cached.livemode === r.livemode) {
      // Show the stored total at once; a stale one is refreshed in the background.
      return {
        connected: true as const,
        livemode: r.livemode,
        summary: { currency: cached.currency, revenue: cached.revenue, orders: cached.orders },
        stale: !lifetimeCacheIsFresh(cached.updated_at, Date.now()),
      };
    }

    const { decryptStripeKey } = await import("./stripe-crypto.server");
    const { StripeError } = await import("./stripe-api.server");
    const key = await decryptStripeKey(r.key_ciphertext);
    try {
      const summary = await recomputeLifetimeTotals(ownerId, key, r.livemode);
      return { connected: true as const, livemode: r.livemode, summary, stale: false as const };
    } catch (e) {
      if (e instanceof StripeError && (e.status === 401 || e.status === 403)) {
        return { connected: true as const, invalidKey: true as const, livemode: r.livemode };
      }
      throw new Error("Não foi possível buscar seu faturamento acumulado na Stripe agora.");
    }
  });

/** Re-read every charge page so the next open of the widget is instant. */
export const refreshStripeLifetimeRevenue = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertApproved(context.supabase);
    const { ownerId } = await (await import("./group-integrations.server")).integrationOwner(context.userId, "stripe");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: row, error } = await supabaseAdmin.from(TABLE)
      .select("key_ciphertext, livemode").eq("user_id", ownerId).maybeSingle();
    if (error) throw new Error((error as any).message);
    if (!row) return { ok: false as const };
    const r = row as { key_ciphertext: string; livemode: boolean };
    const { decryptStripeKey } = await import("./stripe-crypto.server");
    const key = await decryptStripeKey(r.key_ciphertext);
    await recomputeLifetimeTotals(ownerId, key, r.livemode);
    return { ok: true as const };
  });

/** Sales history for a custom range: totals, top countries/campaigns, daily series and latest sales. */
export const getStripeSalesHistory = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        from: z.number().int().min(0),
        to: z.number().int().min(0),
        offset: z.number().int().min(-840).max(840),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertApproved(context.supabase);
    const { ownerId } = await (await import("./group-integrations.server")).integrationOwner(context.userId, "stripe");
    const now = Math.floor(Date.now() / 1000);
    const to = Math.min(data.to, now);
    const invalid = validateRange(data.from, to, now);
    if (invalid) throw new Error(invalid);

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: row, error } = await supabaseAdmin
      .from(TABLE)
      .select("key_ciphertext, livemode, updated_at")
      .eq("user_id", ownerId)
      .maybeSingle();
    if (error) throw new Error((error as any).message);
    if (!row) return { connected: false as const };
    const r = row as { key_ciphertext: string; livemode: boolean; updated_at: string };

    const [{ decryptStripeKey }, { createStripeReader, StripeError }, { cachedStripeSales }] = await Promise.all([
      import("./stripe-crypto.server"), import("./stripe-api.server"), import("./stripe-sales-cache.server"),
    ]);
    const reader = createStripeReader();
    const key = await decryptStripeKey(r.key_ciphertext);
    try {
      const [{ sales, truncated }, failed] = await Promise.all([
        cachedStripeSales(ownerId, r.updated_at, key, data.from, to, reader),
        reader.fetchDeclines(key, data.from, to).catch((e) => { console.error("declines", e); return null; }),
      ]);
      const summary = summarizeSales(sales);
      const series = dailySeries(sales, summary.currency, data.from, to, data.offset);
      return {
        connected: true as const,
        livemode: r.livemode,
        truncated,
        summary,
        series,
        hours: hourlySeries(sales, summary.currency, data.from, to, data.offset),
        bestDay: bestDay(series),
        recent: recentSales(sales.filter((s) => s.currency === summary.currency), 8),
        declines: failed ? { ...summarizeDeclines(failed.declines, sales.length), truncated: failed.truncated } : null,
      };
    } catch (e) {
      if (e instanceof StripeError && (e.status === 401 || e.status === 403)) return { connected: true as const, invalidKey: true as const };
      throw new Error("Não foi possível buscar seu histórico na Stripe agora.");
    }
  });

/** Saúde da conta: contestações, estornos, alertas de fraude, saldo e saques (somente leitura). */
export const getStripeHealth = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertApproved(context.supabase);
    const { ownerId } = await (await import("./group-integrations.server")).integrationOwner(context.userId, "stripe");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: row, error } = await supabaseAdmin
      .from(TABLE)
      .select("key_ciphertext, account_name, livemode")
      .eq("user_id", ownerId)
      .maybeSingle();
    if (error) throw new Error((error as any).message);
    if (!row) return { connected: false as const };
    const r = row as { key_ciphertext: string; account_name: string | null; livemode: boolean };

    const [{ decryptStripeKey }, { createStripeReader, StripeError }, { computeHealth, summarizeBalance, mapPayouts }] = await Promise.all([
      import("./stripe-crypto.server"), import("./stripe-api.server"), import("./stripe-health"),
    ]);
    const { stripeGet } = createStripeReader();
    const key = await decryptStripeKey(r.key_ciphertext);
    const missing: string[] = [];

    // Lista paginada; sem permissão (403) vira null e entra em `missing`.
    const list = async (label: string, path: string, params: Array<[string, string]>, maxPages: number) => {
      const out: any[] = [];
      let after: string | undefined;
      try {
        for (let p = 0; p < maxPages; p++) {
          const page = await stripeGet(key, path, [["limit", "100"], ...params, ...(after ? [["starting_after", after] as [string, string]] : [])]);
          const data = (page?.data ?? []) as any[];
          out.push(...data);
          if (!page?.has_more || !data.length) break;
          after = data[data.length - 1].id;
        }
        return out;
      } catch (e) {
        if (e instanceof StripeError && e.status === 403) { missing.push(label); return null; }
        throw e;
      }
    };
    const one = async (label: string, path: string) => {
      try { return await stripeGet(key, path); } catch (e) {
        if (e instanceof StripeError && e.status === 403) { missing.push(label); return null; }
        throw e;
      }
    };

    const now = new Date();
    const monthStart = Math.floor(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1) / 1000);
    const since90 = Math.floor(Date.now() / 1000) - 90 * 86400;
    try {
      const [charges, disputes, efws, refunds, account, balance, payouts] = await Promise.all([
        list("Charges", "/charges", [["created[gte]", String(monthStart)]], 20),
        list("Disputes", "/disputes", [["created[gte]", String(since90)]], 5),
        list("Radar (alertas de fraude)", "/radar/early_fraud_warnings", [["created[gte]", String(since90)]], 5),
        list("Refunds", "/refunds", [["created[gte]", String(monthStart)]], 10),
        one("Account", "/account"),
        one("Balance", "/balance"),
        list("Payouts", "/payouts", [["created[gte]", String(since90)]], 3),
      ]);
      return {
        connected: true as const,
        accountName: r.account_name,
        livemode: r.livemode,
        missing,
        health: computeHealth({ monthStart, charges, disputes, efws, refunds, account }),
        balance: summarizeBalance(balance),
        payouts: payouts ? mapPayouts(payouts).slice(0, 30) : null,
        syncedAt: new Date().toISOString(),
      };
    } catch (e) {
      if (e instanceof StripeError && e.status === 401) return { connected: true as const, invalidKey: true as const };
      console.error("stripe-health", e);
      throw new Error("Não foi possível consultar a saúde da sua Stripe agora.");
    }
  });
