import { reusableSalesSnapshot, sliceSalesSnapshot, type SalesSnapshot } from "./stripe-sales-cache";
import { createStripeReader } from "./stripe-api.server";

/** Call only after approved-owner authorization; never share request queues across RPCs. */
export async function cachedStripeSales(userId: string, connectionVersion: string, key: string, from: number, to: number, reader = createStripeReader()) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const table = "student_stripe_sales_cache" as never;
  const now = Math.floor(Date.now() / 1000);
  const { data } = await supabaseAdmin.from(table).select("*").eq("user_id", userId).maybeSingle();
  const cached = data as SalesSnapshot | null;
  if (cached && reusableSalesSnapshot(cached, connectionVersion, from, to, now)) return sliceSalesSnapshot(cached, from, to);
  const payload = await reader.fetchSales(key, from, to);
  // One bounded snapshot per member; incomplete results must not replace complete reusable data.
  if (!payload.truncated) {
    const { error } = await supabaseAdmin.from(table).upsert({ user_id: userId, connection_version: connectionVersion, from_ts: from, to_ts: to, payload, updated_at: new Date().toISOString() } as never);
    if (error) console.error("Stripe sales cache write failed");
  }
  return payload;
}