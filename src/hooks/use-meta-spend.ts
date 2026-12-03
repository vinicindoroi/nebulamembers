import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMetaConnection } from "./use-meta-connection";
import type { MetaPeriod } from "@/lib/meta/core";
import { getDashboardMetaSpend } from "@/lib/meta.functions";
import { dashboardSpendRange } from "@/lib/meta/dashboard-roas";

export function useMetaSpend(period: MetaPeriod, currency: string | null, enabled = true, revenueCurrencies: string[] = []) {
  const { userId, connection } = useMetaConnection();
  const accounts = connection.data?.accounts ?? [];
  const fetchSpend = useServerFn(getDashboardMetaSpend);
  const range = dashboardSpendRange(period);
  const queryClient = useQueryClient();
  const queryKey = ["meta", userId, "dashboard-spend-v2", accounts.map((account) => account.id).sort(), range.from, range.to, currency, revenueCurrencies.join(",")];
  const q = useQuery({
    queryKey,
    queryFn: () => {
      if (!currency) throw new Error("Moeda Stripe indisponível.");
      return fetchSpend({ data: { ...range, currency: currency.toUpperCase(), refresh: false, revenueCurrencies } });
    },
    enabled: enabled && !!userId && !!currency && accounts.length > 0,
    staleTime: 3 * 60_000,
    refetchInterval: 3 * 60_000,
    retry: false,
  });
  const refresh = useMutation({
    mutationFn: async () => {
      if (!currency) throw new Error("Moeda Stripe indisponível.");
      return fetchSpend({ data: { ...range, currency: currency.toUpperCase(), refresh: true, revenueCurrencies } });
    },
    onSuccess: (data) => queryClient.setQueryData(queryKey, data),
  });
  return { ...q, isError: q.isError || refresh.isError, isFetching: q.isFetching || refresh.isPending, refresh: () => refresh.mutate(), connected: enabled && !!connection.data?.connected };
}
