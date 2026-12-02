import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";
import { supabase } from "@/integrations/supabase/client";
import { MEMBER_TABS, PRIVATE_BY_DEFAULT_TABS, isTabPublic, type TabVisibility } from "@/lib/plan-access";

/** Abas em teste: desligadas, só admins veem; ligadas, seguem as permissões de cada plano. */
export function TabVisibilityToggles() {
  const [vis, setVis] = useState<TabVisibility>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    (supabase.from("app_settings" as any) as any).select("value").eq("key", "tab_visibility").maybeSingle()
      .then(({ data }: { data: { value: TabVisibility } | null }) => { setVis(data?.value ?? null); setReady(true); });
  }, []);
  const toggle = async (path: string, on: boolean) => {
    const prev = vis;
    const next = { ...(vis ?? {}), [path]: on };
    setVis(next);
    const { error } = await (supabase.from("app_settings" as any) as any)
      .upsert({ key: "tab_visibility", value: next, updated_at: new Date().toISOString() }, { onConflict: "key" });
    if (error) { setVis(prev); toast.error("Não foi possível salvar"); return; }
    toast.success(on ? "Aba liberada para os alunos" : "Aba visível só para admins");
  };
  return (
    <section className="rounded-2xl border border-border bg-card overflow-hidden">
      <div className="px-4 py-3 border-b border-border">
        <h2 className="text-sm font-semibold">Abas em teste</h2>
        <p className="text-xs text-muted-foreground">Desligada: só admins veem. Ligada: os alunos veem conforme o plano.</p>
      </div>
      <div className="divide-y divide-border">
        {PRIVATE_BY_DEFAULT_TABS.map((path) => (
          <label key={path} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
            <span>{MEMBER_TABS.find((t) => t.path === path)?.label ?? path} <span className="text-xs text-muted-foreground">— {isTabPublic(vis, path) ? "pública" : "só admins"}</span></span>
            <Switch disabled={!ready} checked={isTabPublic(vis, path)} onCheckedChange={(on) => toggle(path, on)} aria-label="Tornar pública" />
          </label>
        ))}
      </div>
    </section>
  );
}
