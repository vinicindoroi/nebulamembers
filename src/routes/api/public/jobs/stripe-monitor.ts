import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";
import { isPendingPlan } from "@/lib/approval";

export const Route = createFileRoute("/api/public/jobs/stripe-monitor")({
  server: { handlers: { POST: async ({ request }) => {
    const denied = await authenticateCronRequest(request);
    if (denied) return denied;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { monitorStripe } = await import("@/lib/stripe-monitor.server");
    const { data, error } = await supabaseAdmin.from("student_stripe_connections")
      .select("user_id, key_ciphertext, monitor_checked_at").order("monitor_checked_at", { ascending: true, nullsFirst: true }).limit(100);
    if (error) return Response.json({ ok: false }, { status: 500 });
    let failed = 0;
    const rows = data ?? [];
    for (let i = 0; i < rows.length; i += 6) {
      await Promise.all(rows.slice(i, i + 6).map(async (row) => {
        const { data: profile } = await supabaseAdmin.from("profiles").select("plan, status").eq("id", row.user_id).maybeSingle();
        const { data: admin } = await supabaseAdmin.from("user_roles").select("user_id").eq("user_id", row.user_id).eq("role", "admin").maybeSingle();
        if (!admin && (isPendingPlan(profile?.plan) || profile?.status !== "active")) return;
        try { await monitorStripe(row.user_id, row.key_ciphertext); } catch { failed++; }
      }));
    }
    return Response.json({ ok: failed === 0, checked: rows.length, failed }, { status: failed ? 503 : 200 });
  } } },
});