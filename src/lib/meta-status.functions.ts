import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { MetaStatusResult } from "./meta-status";

/** Public Meta service status. `null` when the status page could not be read (never reported as "ok"). */
export const getMetaStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async (): Promise<MetaStatusResult | null> => {
    const { fetchMetaStatus } = await import("./meta-status.server");
    try {
      return await fetchMetaStatus();
    } catch (error) {
      console.error("meta-status", error instanceof Error ? error.message : error);
      return null;
    }
  });
