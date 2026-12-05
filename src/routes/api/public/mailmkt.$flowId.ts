import { createFileRoute } from "@tanstack/react-router";
import { extractContactFromPayload } from "@/lib/mailmkt/core";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, x-mailmkt-secret",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...CORS },
  });
}

async function safeEqual(a: string, b: string): Promise<boolean> {
  if (!a || !b) return false;
  const { createHash, timingSafeEqual } = await import("node:crypto");
  const ha = createHash("sha256").update(a, "utf8").digest();
  const hb = createHash("sha256").update(b, "utf8").digest();
  return timingSafeEqual(ha, hb);
}

export const Route = createFileRoute("/api/public/mailmkt/$flowId")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: CORS }),
      POST: async ({ params, request }) => {
        const { flowId } = params;
        if (!/^[0-9a-f-]{36}$/i.test(flowId)) {
          return json({ ok: false, error: "invalid_flow_id" }, 400);
        }

        const url = new URL(request.url);
        const authHeader = request.headers.get("authorization") ?? "";
        const bearerMatch = /^Bearer\s+([^\s,]+)$/i.exec(authHeader);
        const providedSecret =
          request.headers.get("x-mailmkt-secret")?.trim() ||
          bearerMatch?.[1]?.trim() ||
          url.searchParams.get("secret")?.trim() ||
          "";

        if (!providedSecret) {
          return json({ ok: false, error: "missing_webhook_secret" }, 401);
        }

        let body: Record<string, unknown> = {};
        try {
          const text = await request.text();
          if (text) body = JSON.parse(text) as Record<string, unknown>;
        } catch {
          return json({ ok: false, error: "invalid_json" }, 400);
        }

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const db = supabaseAdmin as any;

        const { data: flow, error: flowErr } = await db
          .from("mailmkt_flows")
          .select("*")
          .eq("id", flowId)
          .maybeSingle();

        if (flowErr) return json({ ok: false, error: flowErr.message }, 500);
        if (!flow) return json({ ok: false, error: "flow_not_found" }, 404);

        const { data: config, error: cfgErr } = await db
          .from("mailmkt_configs")
          .select("*")
          .eq("user_id", flow.user_id)
          .maybeSingle();

        if (cfgErr) return json({ ok: false, error: cfgErr.message }, 500);
        if (!config || !(await safeEqual(providedSecret, config.webhook_secret ?? ""))) {
          return json({ ok: false, error: "unauthorized_secret" }, 401);
        }

        if (!flow.active) {
          return json({ ok: false, skipped: true, reason: "flow_paused" }, 200);
        }

        const { email, name, variables } = extractContactFromPayload(body);
        if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          return json({ ok: false, error: "missing_or_invalid_email" }, 400);
        }

        const { enrollAndExecuteFlow } = await import("@/lib/mailmkt/engine.server");
        const result = await enrollAndExecuteFlow(db, {
          flow,
          config,
          email,
          name,
          variables,
          source: "webhook",
        });

        return json({ ok: true, ...result }, 200);
      },
    },
  },
});
