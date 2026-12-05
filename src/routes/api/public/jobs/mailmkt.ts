import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

/**
 * Processa etapas agendadas (delays) dos fluxos de e-mail do MailMKT.
 */
export const Route = createFileRoute("/api/public/jobs/mailmkt")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const denied = await authenticateCronRequest(request);
        if (denied) return denied;

        try {
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const { runDueMailMktEnrollments } = await import("@/lib/mailmkt/engine.server");
          const result = await runDueMailMktEnrollments(supabaseAdmin as never);
          return Response.json({ ok: true, ...result });
        } catch (error) {
          return Response.json(
            { ok: false, error: error instanceof Error ? error.message : "Erro ao processar fila MailMKT" },
            { status: 500 },
          );
        }
      },
    },
  },
});
