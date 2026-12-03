import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

export const Route = createFileRoute("/api/public/jobs/meta-automation")({
  server: { handlers: { POST: async ({ request }) => {
    const denied = await authenticateCronRequest(request);
    if (denied) return denied;
    try {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { runDueAutomationRules } = await import("@/lib/automation/engine.server");
      const result = await runDueAutomationRules(supabaseAdmin);
      return Response.json({ ok: true, ...result });
    } catch (error) {
      return Response.json({ ok: false, error: error instanceof Error ? error.message : "Falha ao executar regras" }, { status: 500 });
    }
  } } },
});
