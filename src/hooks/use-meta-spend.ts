import { useQuery } from "@tanstack/react-query";
import { useMetaConnection } from "./use-meta-connection";
import type { MetaPeriod } from "@/lib/meta/core";

export function useMetaSpend(period: MetaPeriod): { spend: number; currency: string } | null {
  const { userId, connection } = useMetaConnection();
  const accounts = connection.data?.accounts ?? [];
  const accountId = accounts[0]?.id ?? "";
  const q = useQuery({
    queryKey: ["meta", userId, "campaigns", accountId, period],
    queryFn: () => null as never,
    enabled: false,
    staleTime: Infinity,
  });
  const data = q.data as any;
  if (!data?.campaigns) return null;
  const spend = data.campaigns.reduce((s: number, c: any) => s + (c.spend ?? 0), 0);
  return { spend, currency: data.account?.currency ?? "BRL" };
}
