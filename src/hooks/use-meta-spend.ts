import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMetaConnection } from "./use-meta-connection";
import type { MetaPeriod } from "@/lib/meta/core";
import { getDashboardMetaSpend } from "@/lib/meta.functions";
import { dashboardSpendRange } from "@/lib/meta/dashboard-roas";

export function useMetaSpend(period: MetaPeriod, currency: string | null, enabled = true) {
  const { userId, connection } = useMetaConnection();
  const accounts = connection.data?.accounts ?? [];
  const fetchSpend = useServerFn(getDashboardMetaSpend);
  const range = dashboardSpendRange(period);
  const q = useQuery({
    queryKey: ["meta", userId, "dashboard-spend", accounts.map((account) => account.id).sort(), range.from, range.to, currency],
    queryFn: () => {
      if (!currency) throw new Error("Moeda Stripe indisponível.");
      return fetchSpend({ data: { ...range, currency: currency.toUpperCase() } });
    },
    enabled: enabled && !!userId && !!currency && accounts.length > 0,
    staleTime: 15 * 60_000,
    retry: false,
  });
  return { ...q, connected: enabled && !!connection.data?.connected };
}
