import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Plus, Edit3, Trash2, BookOpen, X, ImageIcon, Tag as TagIcon, DollarSign, FileText, Folder, Eye, Palette, Crown } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { usePlans } from "@/hooks/use-plans";
import { CourseBanners } from "@/components/admin/CourseBanners";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/admin/courses")({
  component: Page,
  head: () => ({ meta: [
    { title: "Gerenciar cursos — Nebula Members" },
    { name: "description", content: "Gerencie cursos e seus níveis de acesso na Nebula Members." },
    { property: "og:title", content: "Gerenciar cursos — Nebula Members" },
    { property: "og:description", content: "Gerencie cursos e seus níveis de acesso na Nebula Members." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
});

type Course = { id: string; title: string; description: string | null; tag: string | null; cover_url: string | null; status: string; price: number | null; category_id: string | null; gradient_from: string | null; gradient_to: string | null; is_premium: boolean | null; offer_id: string | null; access_level: string | null; access_levels: string[] | null; title_visible: boolean | null };
type Cat = { id: string; name: string };
type Offer = { id: string; name: string };

function Page() {
  const queryClient = useQueryClient();
  const [rows, setRows] = useState<Course[]>([]);
  const [cats, setCats] = useState<Cat[]>([]);
  const [offers, setOffers] = useState<Offer[]>([]);
  const [editing, setEditing] = useState<Partial<Course> | null>(null);
  const [bannersOpen, setBannersOpen] = useState(false);

  const load = async () => {
    const [{ data: c }, { data: ct }, { data: of }] = await Promise.all([
      supabase.from("courses").select("*").order("created_at", { ascending: false }),
      supabase.from("categories").select("id,name"),
      supabase.from("offers").select("id,name").eq("active", true),
    ]);
    setRows((c ?? []) as any); setCats((ct ?? []) as any); setOffers((of ?? []) as Offer[]);
  };
  useEffect(() => { load(); }, []);

  const remove = async (id: string) => {
    if (!confirm("Excluir este curso?")) return;
    const { error } = await supabase.from("courses").delete().eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Curso excluído");
    queryClient.invalidateQueries({ queryKey: ["courses"] });
    load();
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div><h1 className="text-2xl font-semibold tracking-tight">Cursos</h1><p className="text-sm text-muted-foreground">{rows.length} cursos</p></div>
        <div className="flex gap-2"><Button variant="outline" onClick={() => setBannersOpen(true)}><ImageIcon />Banners</Button><Button onClick={() => setEditing({})}><Plus />Novo curso</Button></div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {rows.map((c) => {
          const hasGradient = !!(c.gradient_from && c.gradient_to);
          const gFrom = c.gradient_from || "#6366f1";
          const gTo = c.gradient_to || "#8b5cf6";
          const catName = cats.find((cat) => cat.id === c.category_id)?.name;
          return (
            <div key={c.id} className="glass rounded-2xl overflow-hidden hover:bg-muted/50 transition group">
              <div className="relative aspect-video">
                {c.cover_url && (
                  <img src={c.cover_url} alt="" className="absolute inset-0 w-full h-full object-cover" />
                )}
                {hasGradient && <div className="absolute inset-0" style={{ background: `linear-gradient(to top, ${gFrom}, ${gTo}00)` }} />}
                <div className="absolute inset-0 bg-gradient-to-t from-black/40 to-transparent" />
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-4">
                  {c.title_visible !== false && <h3 className="text-white font-semibold text-base leading-tight drop-shadow-lg">{c.title}</h3>}
                  {c.description && <p className="text-white/70 text-xs mt-1 line-clamp-2 max-w-[85%]">{c.description}</p>}
                </div>
                <div className="absolute top-2 right-2 flex gap-1 opacity-0 group-hover:opacity-100 transition">
                  <button onClick={() => setEditing(c)} className="p-1.5 rounded-lg bg-black/50 backdrop-blur-sm hover:bg-black/70 text-white"><Edit3 className="h-3.5 w-3.5" /></button>
                  <button onClick={() => remove(c.id)} className="p-1.5 rounded-lg bg-black/50 backdrop-blur-sm hover:bg-red-500/80 text-white"><Trash2 className="h-3.5 w-3.5" /></button>
                </div>
              </div>
              <div className="p-4">
                <div className="flex items-center gap-2 mb-1">
                  <span className={`text-[10px] uppercase tracking-wider px-2 py-0.5 rounded ${c.status === "published" ? "bg-emerald-500/10 text-emerald-400" : "bg-amber-500/10 text-amber-400"}`}>{c.status}</span>
                  {c.tag && <span className="text-[10px] px-2 py-0.5 rounded bg-muted/40 text-muted-foreground">{c.tag}</span>}
                </div>
                <div className="flex items-center justify-between mt-2">
                  <span className="text-xs text-muted-foreground">R$ {Number(c.price ?? 0).toFixed(2)}</span>
                </div>
              </div>
            </div>
          );
        })}
        {rows.length === 0 && <div className="glass rounded-2xl p-12 text-center text-sm text-muted-foreground col-span-full">Nenhum curso. Clique em "Novo curso".</div>}
      </div>

      {editing && <CourseModal initial={editing} cats={cats} offers={offers} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); queryClient.invalidateQueries({ queryKey: ["courses"] }); load(); }} />}
      {bannersOpen && <CourseBanners open={bannersOpen} onOpenChange={setBannersOpen} courses={rows} />}
    </div>
  );
}

function toHex(color: string): string {
  if (/^#[0-9a-f]{6}$/i.test(color)) return color;
  try {
    const ctx = document.createElement("canvas").getContext("2d")!;
    ctx.fillStyle = color;
    return ctx.fillStyle;
  } catch {
    return "#000000";
  }
}

function PlanMultiSelect({ options, selected, onChange, disabled }: { options: Array<{ slug: string; name: string }>; selected: string[]; onChange: (next: string[]) => void; disabled?: boolean }) {
  const toggle = (slug: string) => {
    if (disabled) return;
    onChange(selected.includes(slug) ? selected.filter((s) => s !== slug) : [...selected, slug]);
  };
  return (
    <div className={`grid grid-cols-2 gap-2 ${disabled ? "opacity-50 pointer-events-none" : ""}`}>
      {options.map((o) => {
        const active = selected.includes(o.slug);
        return (
          <button
            key={o.slug}
            type="button"
            onClick={() => toggle(o.slug)}
            className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-sm text-left transition ${
              active ? "border-primary/50 bg-primary/10 text-foreground" : "border-border bg-card text-muted-foreground hover:border-primary/30"
            }`}
          >
            <span className={`h-4 w-4 shrink-0 rounded border flex items-center justify-center text-[11px] font-bold ${active ? "bg-primary border-primary text-primary-foreground" : "border-border"}`}>
              {active && "✓"}
            </span>
            <span className="truncate">{o.name}</span>
          </button>
        );
      })}
    </div>
  );
}

function CourseModal({ initial, cats, offers, onClose, onSaved }: { initial: Partial<Course>; cats: Cat[]; offers: Offer[]; onClose: () => void; onSaved: () => void }) {
  const { plans, loading: plansLoading } = usePlans();
  const [f, setF] = useState({
    title: initial.title ?? "", description: initial.description ?? "", tag: initial.tag ?? "",
    status: initial.status ?? "draft", price: Number(initial.price ?? 0), category_id: initial.category_id ?? "",
    cover_url: initial.cover_url ?? "", gradient_from: initial.gradient_from ?? "#6366f1", gradient_to: initial.gradient_to ?? "#8b5cf6",
    is_premium: initial.is_premium ?? false, offer_id: initial.offer_id ?? "", access_level: (initial as any).access_level ?? "free",
    title_visible: (initial as any).title_visible ?? true,
  });
  const [noGradient, setNoGradient] = useState(
    initial.id ? !(initial.gradient_from && initial.gradient_to) : false,
  );
  const initialBanner = (initial as { banner_url?: string | null }).banner_url ?? "";
  const [bannerUrl, setBannerUrl] = useState(initialBanner);
  const [saving, setSaving] = useState(false);
  const accessOptions = [...plans].sort((a, b) => (a.level ?? 0) - (b.level ?? 0));
  const planOptions = accessOptions.map((p) => ({ slug: p.slug, name: p.name, level: p.level ?? 0 }));
  const [selectedPlans, setSelectedPlans] = useState<string[] | null>(
    (initial as any).access_levels && (initial as any).access_levels.length > 0
      ? (initial as any).access_levels.map((s: string) => (s ?? "").trim().toLowerCase()).filter(Boolean)
      : null
  );

  useEffect(() => {
    if (selectedPlans !== null || plansLoading) return;
    const legacyLevel = f.access_level === "premium" ? 2 : f.access_level === "pro" ? 1 : f.access_level === "free" ? 0
      : (accessOptions.find((p) => p.slug === f.access_level)?.level ?? 0);
    setSelectedPlans(planOptions.filter((o) => o.level >= legacyLevel).map((o) => o.slug));
  }, [selectedPlans, plansLoading, planOptions, f.access_level, accessOptions]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, [onClose]);

  const save = async () => {
    if (!f.title.trim() && !f.cover_url.trim()) return toast.error("Informe um título ou uma capa");
    setSaving(true);
    const selected = selectedPlans ?? [];
    const minLevel = selected.length > 0 ? Math.min(...selected.map((s) => planOptions.find((o) => o.slug === s)?.level ?? 0)) : 0;
    const minPlan = planOptions.find((o) => o.level === minLevel);
    const payload: any = { ...f, category_id: f.category_id || null, offer_id: f.offer_id || null, access_level: minPlan?.slug ?? "free", access_levels: selected, is_premium: minLevel > 0, gradient_from: noGradient ? null : f.gradient_from, gradient_to: noGradient ? null : f.gradient_to };
    // Only sent when changed, so saving still works before the banner_url migration runs.
    if (bannerUrl.trim() !== initialBanner) payload.banner_url = bannerUrl.trim() || null;
    const { error } = initial.id
      ? await supabase.from("courses").update(payload).eq("id", initial.id)
      : await supabase.from("courses").insert(payload);
    setSaving(false);
    if (error) return toast.error(error.message);
    toast.success("Curso salvo"); onSaved();
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[100] overflow-y-auto bg-black/70 backdrop-blur-md"
      style={{ animation: "modal-overlay-in 0.18s ease-out both" }}
      onClick={onClose}
    >
      <div className="min-h-full flex items-center justify-center p-4">
        <div
          className="relative w-full max-w-2xl rounded-2xl border border-border bg-[oklch(0.16_0.015_270)] shadow-[0_24px_80px_-12px_rgba(0,0,0,0.7)] overflow-hidden"
          style={{ animation: "modal-card-in 0.22s cubic-bezier(0.22, 1, 0.36, 1) both" }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="relative px-6 pt-5 pb-4 border-b border-border bg-gradient-to-b from-white/[0.04] to-transparent">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-widest text-primary/80 mb-1">
                  {initial.id ? "Editar" : "Criar"}
                </div>
                <h2 className="text-xl font-semibold tracking-tight">{initial.id ? "Editar curso" : "Novo curso"}</h2>
                <p className="text-xs text-muted-foreground mt-1">Defina os detalhes do curso. Você pode editar tudo depois.</p>
              </div>
              <button
                onClick={onClose}
                className="shrink-0 h-9 w-9 rounded-xl border border-border bg-card hover:bg-muted/50 flex items-center justify-center transition"
                aria-label="Fechar"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="px-6 py-5 space-y-5 max-h-[min(70vh,640px)] overflow-y-auto">
            <Field label="Título" icon={FileText}>
              <input
                value={f.title}
                onChange={(e) => setF({ ...f, title: e.target.value })}
                placeholder="Ex: Design Systems do zero"
                className="modal-inp"
                autoFocus
              />
            </Field>

            <Field label="Descrição" icon={FileText}>
              <textarea
                value={f.description}
                onChange={(e) => setF({ ...f, description: e.target.value })}
                rows={3}
                placeholder="Resumo curto sobre o que o aluno vai aprender..."
                className="modal-inp resize-none"
              />
            </Field>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field label="Categoria" icon={Folder}>
                <select value={f.category_id} onChange={(e) => setF({ ...f, category_id: e.target.value })} className="modal-inp">
                  <option value="">Sem categoria</option>
                  {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </Field>

              <Field label="Status" icon={Eye}>
                <select value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })} className="modal-inp">
                  <option value="draft">Rascunho</option>
                  <option value="published">Publicado</option>
                </select>
              </Field>

              <Field label="Tag" icon={TagIcon}>
                <input
                  value={f.tag}
                  onChange={(e) => setF({ ...f, tag: e.target.value })}
                  placeholder="Ex: Design"
                  className="modal-inp"
                />
              </Field>

              <Field label="Preço (R$)" icon={DollarSign}>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={f.price}
                  onChange={(e) => setF({ ...f, price: Number(e.target.value) })}
                  className="modal-inp"
                />
              </Field>
            </div>

            <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-4">
              <Field label="Acesso" icon={Crown}>
                {plansLoading || selectedPlans === null ? (
                  <p className="text-xs text-muted-foreground">Carregando níveis...</p>
                ) : (
                  <>
                    <PlanMultiSelect options={planOptions} selected={selectedPlans} onChange={setSelectedPlans} />
                    <p className="mt-2 text-[11px] text-muted-foreground">Marque todos os planos que podem ver este curso.</p>
                  </>
                )}
              </Field>
            </div>

            <Field label="URL da capa" icon={ImageIcon}>
              <input
                value={f.cover_url}
                onChange={(e) => setF({ ...f, cover_url: e.target.value })}
                placeholder="https://..."
                className="modal-inp"
              />
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
                <span>Recomendado: <span className="text-foreground">1280 × 720 px</span> (16:9, desktop)</span>
                <span>Mobile: <span className="text-foreground">750 × 422 px</span> (16:9, 2x)</span>
                <span>Máx. 1 MB · JPG ou WebP</span>
              </div>
            </Field>

            <Field label="Imagem larga do banner (opcional)" icon={ImageIcon}>
              <input
                value={bannerUrl}
                onChange={(e) => setBannerUrl(e.target.value)}
                placeholder="https://..."
                className="modal-inp"
              />
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
                <span>Usada no destaque do catálogo e no topo do curso. Sem ela, usa a capa.</span>
                <span>Recomendado: <span className="text-foreground">2400 × 1000 px</span> (12:5), assunto à direita</span>
                <span>Máx. 1,5 MB · JPG ou WebP</span>
              </div>
              {bannerUrl.trim() && (
                <div className="relative mt-3 aspect-[12/5] overflow-hidden rounded-xl border border-border bg-muted/20">
                  <img
                    src={bannerUrl.trim()}
                    alt=""
                    className="absolute inset-0 h-full w-full object-cover"
                    onError={(e) => ((e.target as HTMLImageElement).style.opacity = "0.15")}
                    onLoad={(e) => ((e.target as HTMLImageElement).style.opacity = "1")}
                  />
                  <div className="pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-black/70 to-transparent" />
                  <span className="absolute bottom-2 left-3 text-[11px] text-white/80">Texto do banner fica deste lado</span>
                </div>
              )}
            </Field>

            <Field label="Cores do degradê" icon={Palette}>
              <button
                type="button"
                onClick={() => setNoGradient((v) => !v)}
                className={`w-full mb-3 flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-sm transition ${noGradient ? "border-primary/50 bg-primary/10 text-foreground" : "border-border bg-muted/20 text-muted-foreground hover:bg-muted/40"}`}
              >
                <span>Sem degradê (capa limpa)</span>
                <span className={`h-5 w-9 rounded-full p-0.5 transition-colors ${noGradient ? "bg-primary" : "bg-muted"}`}>
                  <span className={`block h-4 w-4 rounded-full bg-white shadow transition-transform ${noGradient ? "translate-x-4" : "translate-x-0"}`} />
                </span>
              </button>
              {!noGradient && (
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-2 flex-1">
                  <label className="text-[11px] text-muted-foreground whitespace-nowrap">De:</label>
                  <div className="flex items-center gap-2 flex-1">
                    <input
                      type="color"
                      value={toHex(f.gradient_from)}
                      onChange={(e) => setF({ ...f, gradient_from: e.target.value })}
                      className="h-9 w-9 rounded-lg border border-border cursor-pointer bg-transparent shrink-0"
                    />
                    <input
                      type="text"
                      value={f.gradient_from}
                      onChange={(e) => setF({ ...f, gradient_from: e.target.value })}
                      placeholder="#6366f1 ou red"
                      className="modal-inp flex-1 font-mono text-xs"
                    />
                  </div>
                </div>
                <div className="flex items-center gap-2 flex-1">
                  <label className="text-[11px] text-muted-foreground whitespace-nowrap">Até:</label>
                  <div className="flex items-center gap-2 flex-1">
                    <input
                      type="color"
                      value={toHex(f.gradient_to)}
                      onChange={(e) => setF({ ...f, gradient_to: e.target.value })}
                      className="h-9 w-9 rounded-lg border border-border cursor-pointer bg-transparent shrink-0"
                    />
                    <input
                      type="text"
                      value={f.gradient_to}
                      onChange={(e) => setF({ ...f, gradient_to: e.target.value })}
                      placeholder="#8b5cf6 ou blue"
                      className="modal-inp flex-1 font-mono text-xs"
                    />
                  </div>
                </div>
              </div>
              )}
              {!noGradient && (
              <div className="mt-3 flex gap-2 flex-wrap">
                {[
                  ["#6366f1", "#8b5cf6"],
                  ["#ec4899", "#f97316"],
                  ["#06b6d4", "#3b82f6"],
                  ["#10b981", "#059669"],
                  ["#f59e0b", "#ef4444"],
                  ["#8b5cf6", "#ec4899"],
                ].map(([from, to]) => (
                  <button
                    key={from + to}
                    type="button"
                    onClick={() => setF({ ...f, gradient_from: from, gradient_to: to })}
                    className="w-8 h-8 rounded-lg border border-border hover:border-white/30 hover:scale-110 transition-all shadow-sm"
                    style={{ background: `linear-gradient(135deg, ${from}, ${to})` }}
                    title={`${from} → ${to}`}
                  />
                ))}
              </div>
              )}
            </Field>

            <label className="flex items-center justify-between gap-3 rounded-xl border border-border bg-muted/20 px-4 py-3 cursor-pointer select-none">
              <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <Eye className="h-3.5 w-3.5" />
                Mostrar título sobre a capa
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={f.title_visible}
                onClick={() => setF({ ...f, title_visible: !f.title_visible })}
                className={`relative h-5 w-9 rounded-full transition-colors ${f.title_visible ? "bg-primary" : "bg-muted"}`}
              >
                <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform ${f.title_visible ? "translate-x-4" : "translate-x-0.5"}`} />
              </button>
            </label>

            <div>
              <label className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground mb-1.5">
                <Eye className="h-3.5 w-3.5" />
                Preview da capa
              </label>
              <div className="relative aspect-video w-full rounded-xl overflow-hidden border border-border">
                {f.cover_url && (
                  <img src={f.cover_url} alt="" className="absolute inset-0 w-full h-full object-cover" onError={(e) => ((e.target as HTMLImageElement).style.display = "none")} />
                )}
                {!noGradient && <div className="absolute inset-0" style={{ background: `linear-gradient(to top, ${f.gradient_from}, ${f.gradient_to}00)` }} />}
                <div className="absolute inset-0 bg-gradient-to-t from-black/40 to-transparent" />
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-6">
                  {f.title_visible && (
                  <h3 className="text-white font-bold text-lg leading-tight drop-shadow-lg">
                    {f.title || "Título do curso"}
                  </h3>
                  )}
                  {f.description && (
                    <p className="text-white/70 text-sm mt-1.5 line-clamp-2 max-w-[80%]">{f.description}</p>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="px-6 py-4 border-t border-border bg-card flex items-center justify-between gap-3">
            <div className="text-[11px] text-muted-foreground">
              {f.status === "published" ? "Será publicado ao salvar" : "Salvo como rascunho"}
            </div>
            <div className="flex gap-2">
              <button
                onClick={onClose}
                className="px-4 py-2 rounded-xl text-sm border border-border hover:bg-muted/50 transition"
              >
                Cancelar
              </button>
              <button
                onClick={save}
                disabled={saving}
                className="gradient-primary text-primary-foreground px-4 py-2 rounded-xl text-sm font-medium disabled:opacity-50 shadow-[0_8px_24px_-8px_oklch(0.65_0.22_290/0.6)] transition"
              >
                {saving ? "Salvando..." : initial.id ? "Salvar alterações" : "Criar curso"}
              </button>
            </div>
          </div>
        </div>
      </div>

      <style>{`
        @keyframes modal-overlay-in { from { opacity: 0 } to { opacity: 1 } }
        @keyframes modal-card-in {
          from { opacity: 0; transform: translateY(12px) scale(0.98) }
          to   { opacity: 1; transform: translateY(0) scale(1) }
        }
        .modal-inp {
          width: 100%;
          background: rgba(255,255,255,0.04);
          border: 1px solid rgba(255,255,255,0.08);
          border-radius: 0.75rem;
          padding: 0.625rem 0.875rem;
          font-size: 0.875rem;
          color: inherit;
          outline: none;
          transition: border-color 0.15s, background 0.15s, box-shadow 0.15s;
        }
        .modal-inp::placeholder { color: oklch(0.7 0.02 270 / 0.5) }
        .modal-inp:hover { background: rgba(255,255,255,0.06); border-color: rgba(255,255,255,0.12) }
        .modal-inp:focus {
          background: rgba(255,255,255,0.06);
          border-color: oklch(0.65 0.22 290 / 0.5);
          box-shadow: 0 0 0 3px oklch(0.65 0.22 290 / 0.15);
        }
        select.modal-inp { color-scheme: dark; appearance: none; -webkit-appearance: none; background-image: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%23a1a1aa' stroke-width='2.5' stroke-linecap='round' stroke-linejoin='round'><polyline points='6 9 12 15 18 9'/></svg>"); background-repeat: no-repeat; background-position: right 0.75rem center; padding-right: 2rem; }
        select.modal-inp option { background: oklch(0.18 0.015 270); color: oklch(0.98 0.005 270); }
      `}</style>
    </div>,
    document.body
  );
}

function Field({ label, icon: Icon, required, children }: { label: string; icon?: typeof FileText; required?: boolean; children: React.ReactNode }) {
  return (
    <div>
      <label className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground mb-1.5">
        {Icon && <Icon className="h-3.5 w-3.5" />}
        {label}
        {required && <span className="text-primary">*</span>}
      </label>
      {children}
    </div>
  );
}