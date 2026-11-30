import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getStripeSales } from "@/lib/stripe-connect.functions";
import type { SalesWindow } from "@/lib/stripe-sales";
import { useAuth } from "@/hooks/use-auth";

/** The goal strip and sales panel share one cached request per member/period. */
export function useStripeSalesQuery(period: SalesWindow, enabled = true) {
  const { user } = useAuth();
  const fetchSales = useServerFn(getStripeSales);
  return useQuery({
    queryKey: ["stripe-sales", user?.id, String(period)],
    queryFn: () => fetchSales({ data: { period, offset: -new Date().getTimezoneOffset() } }),
    staleTime: 10 * 60_000,
    gcTime: 60 * 60_000,
    retry: false,
    enabled: enabled && Boolean(user),
  });
}