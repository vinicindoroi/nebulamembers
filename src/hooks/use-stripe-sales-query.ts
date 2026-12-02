import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getStripeSales, getStripeLifetimeRevenue, refreshStripeLifetimeRevenue } from "@/lib/stripe-connect.functions";
import type { SalesWindow } from "@/lib/stripe-sales";
import { useAuth } from "@/hooks/use-auth";

/** Period-filtered sales are cached independently of lifetime milestones. */
export function useStripeSalesQuery(period: SalesWindow, enabled = true) {
  const { user } = useAuth();
  const fetchSales = useServerFn(getStripeSales);
  return useQuery({
    queryKey: ["stripe-sales", user?.id, String(period), new Date().toLocaleDateString("en-CA"), new Date().getTimezoneOffset()],
    queryFn: () => fetchSales({ data: { period, offset: -new Date().getTimezoneOffset() } }),
    staleTime: 10 * 60_000,
    gcTime: 60 * 60_000,
    retry: false,
    enabled: enabled && Boolean(user),
  });
}

export function useStripeLifetimeRevenueQuery() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const fetchRevenue = useServerFn(getStripeLifetimeRevenue);
  const refreshRevenue = useServerFn(refreshStripeLifetimeRevenue);
  const queryKey = ["stripe-lifetime-revenue", user?.id];
  return useQuery({
    queryKey,
    queryFn: async () => {
      const result = await fetchRevenue();
      if (result && "stale" in result && result.stale) {
        // The stored total is already on screen; renew it without blocking the widget.
        void refreshRevenue()
          .then(() => queryClient.invalidateQueries({ queryKey }))
          .catch(() => { /* keep showing the stored total */ });
      }
      return result;
    },
    staleTime: 10 * 60_000,
    gcTime: 60 * 60_000,
    retry: false,
    enabled: Boolean(user),
  });
}