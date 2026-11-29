import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import { AlertTriangle, ArrowRight } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { getStripeAlerts } from "@/lib/stripe-alerts.functions";

export function StripeAlertsBanner() {
  const { user } = useAuth();
  const fetchAlerts = useServerFn(getStripeAlerts);
  const q = useQuery({ queryKey: ["stripe-alerts", user?.id], queryFn: () => fetchAlerts(), enabled: !!user, staleTime: 60_000, refetchInterval: 60_000, retry: false });
  if (q.isError) return <p role="status" className="text-sm text-muted-foreground">Não foi possível verificar os alertas da Stripe agora.</p>;
  if (!q.data?.length) return null;
  return <section aria-label="Alertas da Stripe" className="space-y-3">
    {q.data.map((alert) => <div key={alert.id} role="alert" className="flex flex-col gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-4 sm:flex-row sm:items-center">
      <AlertTriangle className="h-5 w-5 shrink-0 text-destructive" />
      <div className="min-w-0 flex-1"><h2 className="text-sm font-semibold">{alert.title}</h2><p className="mt-1 text-sm text-muted-foreground">{alert.message}</p></div>
      <Button asChild variant="outline" size="sm"><Link to="/settings" search={{ tab: "integrations" } as never}>Ver conexão <ArrowRight className="h-4 w-4" /></Link></Button>
    </div>)}
  </section>;
}