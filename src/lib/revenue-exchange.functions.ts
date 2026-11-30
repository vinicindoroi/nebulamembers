import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

export const getRevenueExchangeRate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ currency: z.string().regex(/^[a-zA-Z]{3}$/).transform((v) => v.toUpperCase()) }).parse(input))
  .handler(async ({ data }) => {
    const { exchangeToBRL } = await import("./revenue-exchange.server");
    return exchangeToBRL(data.currency);
  });