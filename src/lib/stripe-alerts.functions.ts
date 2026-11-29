import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const getStripeAlerts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: approved, error } = await context.supabase.rpc("is_member_approved");
    if (error || !approved) throw new Error("Acesso não autorizado.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: connection, error: connectionError } = await supabaseAdmin.from("student_stripe_connections")
      .select("key_ciphertext, monitor_checked_at").eq("user_id", context.userId).maybeSingle();
    if (connectionError) throw new Error("Não foi possível consultar sua conexão Stripe.");
    if (!connection) return [];
    if (!connection.monitor_checked_at || Date.now() - Date.parse(connection.monitor_checked_at) > 10 * 60_000) {
      const { monitorStripe } = await import("./stripe-monitor.server");
      await monitorStripe(context.userId, connection.key_ciphertext);
    }
    const result = await context.supabase.from("student_stripe_alerts")
      .select("id, code, title, message, last_seen_at").eq("user_id", context.userId).eq("active", true).order("first_seen_at");
    if (result.error) throw new Error("Não foi possível consultar seus alertas Stripe.");
    return result.data;
  });