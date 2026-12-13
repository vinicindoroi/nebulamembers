import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, useCallback, useRef, type ReactNode } from "react";
import { orderLessons, nextLesson, formatMinutes } from "@/lib/course-progress";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, Play, ArrowLeft, Lock, Download, Paperclip, Clock, ChevronRight, ChevronLeft, ChevronDown, Copy, CheckCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { usePlans } from "@/hooks/use-plans";
import { toast } from "sonner";
import { useAddXp } from "@/hooks/use-xp";
import { NebulaPlayer, type Chapter } from "@/components/player/NebulaPlayer";
import { LessonQuestions } from "@/components/lessons/LessonQuestions";
import { Button } from "@/components/ui/button";
import { getSignedVideoUrl, isStoragePath, getAttachmentDownloadUrl } from "@/lib/storage";
import {
  usePlayerSettings,
  useVideoProgress,
  useSaveVideoProgress,
  useBookmarks,
  useAddBookmark,
  useRemoveBookmark,
} from "@/hooks/use-player-settings";

export const Route = createFileRoute("/_app/courses/$courseId")({
  validateSearch: (search: Record<string, unknown>): { aula?: string } =>
    typeof search.aula === "string" && search.aula ? { aula: search.aula } : {},
  component: CourseDetail,
  head: () => ({
    meta: [
      { title: "Assistir curso — Nebula Members" },
      { name: "description", content: "Assista às aulas e acompanhe seu progresso na Nebula Members." },
      { property: "og:title", content: "Assistir curso — Nebula Members" },
      { property: "og:description", content: "Assista às aulas e acompanhe seu progresso na Nebula Members." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

type Lesson = {
  id: string;
  title: string;
  description: string | null;
  position: number;
  duration: number | null;
  duration_min: number | null;
  video_url: string | null;
  video_path: string | null;
  poster_url: string | null;
  captions_url: string | null;
  chapters: Chapter[] | null;
  content: string | null;
  is_free: boolean | null;
  is_premium: boolean | null;
  offer_id: string | null;
  access_level: string | null;
  access_levels: string[] | null;
  module_id: string | null;
};

type Module = {
  id: string;
  title: string;
  description: string | null;
  position: number;
  is_premium: boolean | null;
  offer_id: string | null;
  access_level: string | null;
  access_levels: string[] | null;
  cover_url: string | null;
  banner_url?: string | null;
  title_visible?: boolean | null;
};

function LessonDescription({ html }: { html: string }) {
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState(false);
  const hasCode = /<(pre|code)(\s|>)/i.test(html);
  const isLong = html.replace(/<[^>]*>/g, "").length > 700 || html.split("\n").length > 12;

  const copyCode = async () => {
    const container = document.createElement("div");
    container.innerHTML = html;
    const blocks = Array.from(container.querySelectorAll("pre, code"));
    const code = blocks.map((block) => block.textContent ?? "").filter(Boolean).join("\n\n");
    await navigator.clipboard.writeText(code || container.textContent || "");
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className="mt-4 overflow-hidden rounded-lg border border-border bg-background/40">
      {hasCode && (
        <div className="flex h-9 items-center justify-between border-b border-border px-3">
          <span className="font-mono text-[10px] font-semibold uppercase text-muted-foreground">Código</span>
          <Button type="button" variant="ghost" size="sm" onClick={copyCode} className="h-7 gap-1.5 px-2 text-xs">
            {copied ? <CheckCheck className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? "Copiado" : "Copiar"}
          </Button>
        </div>
      )}
      <div className={`lesson-description prose prose-invert max-w-none px-4 py-3 text-sm text-muted-foreground ${!expanded && isLong ? "max-h-64 overflow-hidden" : ""}`} dangerouslySetInnerHTML={{ __html: html }} />
      {isLong && (
        <div className="border-t border-border px-3 py-2">
          <Button type="button" variant="ghost" size="sm" onClick={() => setExpanded((value) => !value)} className="h-7 px-2 text-xs text-primary">
            {expanded ? "Recolher conteúdo" : "Ver conteúdo completo"}
          </Button>
        </div>
      )}
    </div>
  );
}

function CourseDetail() {
  const { courseId } = Route.useParams();
  const { user } = useAuth();
  const { plans } = usePlans();
  const qc = useQueryClient();
  const [activeLessonId, setActiveLessonId] = useState<string | null>(null);
  const [selectedModuleId, setSelectedModuleId] = useState<string | null>(null);
  const { aula } = Route.useSearch();
  const appliedAula = useRef<string | null>(null);
  const navigate = useNavigate();
  // Abrir aula atualiza a URL (?aula=) para recarregar ou compartilhar no mesmo ponto.
  const openLesson = useCallback((id: string | null) => {
    setActiveLessonId(id);
    appliedAula.current = id;
    navigate({ to: "/courses/$courseId", params: { courseId }, search: id ? { aula: id } : {}, replace: true });
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
  }, [courseId, navigate]);

  const { data, isLoading, error } = useQuery({
    queryKey: ["course", courseId, user?.id],
    enabled: !!user,
    queryFn: async () => {
      const [c, m, l, lc, p, o, prof] = await Promise.all([
        supabase.from("courses").select("*").eq("id", courseId).eq("status", "published").single(),
        supabase.from("modules").select("*").eq("course_id", courseId).order("position"),
        supabase.from("lessons_public").select("*").eq("course_id", courseId).order("position"),
        (supabase as any).from("lesson_content").select("*").eq("course_id", courseId),
        supabase.from("lesson_progress").select("lesson_id").eq("user_id", user!.id),
        supabase.from("offers").select("*").eq("active", true),
        (supabase as any).from("profiles").select("plan").eq("id", user!.id).maybeSingle(),
      ]);
      if (c.error) throw c.error;
      if (l.error) throw l.error;
      const contentById = new Map<string, any>((lc.data ?? []).map((x: any) => [x.id, x]));
      const lessons = ((l.data ?? []) as any[]).map((lesson) => ({ ...lesson, ...(contentById.get(lesson.id) ?? {}) }));
      const done = new Set((p.data ?? []).map((x) => x.lesson_id));
      const [{ data: unl }, { data: adm }] = await Promise.all([
        (supabase as any).from("content_unlocks").select("target_type, target_id").eq("user_id", user!.id),
        (supabase as any).rpc("has_role", { _user_id: user!.id, _role: "admin" }),
      ]);
      return {
        unlocks: new Set<string>((unl ?? []).map((u: any) => `${u.target_type}:${u.target_id}`)),
        isAdmin: !!adm,
        course: c.data,
        modules: (m.data ?? []) as Module[],
        lessons: lessons as unknown as Lesson[],
        done,
        offers: (o.data ?? []) as Array<{ id: string; name: string; description: string | null; price: number; checkout_url: string; badge_text: string | null }>,
        userPlan: ((prof.data?.plan as string) ?? "free").toLowerCase(),
      };
    },
  });

  const addXp = useAddXp();

  // ?aula=<id> (vindo de "Continuar" no catálogo) abre direto a aula, uma vez.
  useEffect(() => {
    if (!aula || appliedAula.current === aula || !data) return;
    appliedAula.current = aula;
    if (data.lessons.some((l) => l.id === aula)) setActiveLessonId(aula);
  }, [aula, data]);

  const toggle = useMutation({
    mutationFn: async ({ lessonId, completed }: { lessonId: string; completed: boolean }) => {
      if (completed) {
        const { error } = await supabase
          .from("lesson_progress")
          .delete()
          .eq("user_id", user!.id)
          .eq("lesson_id", lessonId);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("lesson_progress")
          .insert({ user_id: user!.id, lesson_id: lessonId });
        if (error) throw error;
        addXp.mutate("complete_lesson");
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["course", courseId] });
      qc.invalidateQueries({ queryKey: ["courses"] });
      qc.invalidateQueries({ queryKey: ["member-progress", user?.id] });
    },
    onError: (e: any) => toast.error(e.message),
  });

  if (isLoading)
    return (
      <div className="mx-auto w-full max-w-[1600px] space-y-6" aria-hidden>
        <div className="h-[clamp(18rem,48vh,28rem)] animate-pulse rounded-3xl bg-foreground/[0.05]" />
        <div className="h-16 w-full animate-pulse rounded-2xl bg-foreground/[0.04]" />
        <div className="space-y-3">{[0, 1, 2].map((i) => <div key={i} className="h-20 animate-pulse rounded-xl bg-foreground/[0.04]" />)}</div>
      </div>
    );
  if (error || !data) return <div className="text-sm text-red-400">Erro ao carregar curso.</div>;

  const { course, modules, lessons, done, offers, userPlan } = data;
  const total = lessons.length;
  const completed = lessons.filter((l) => done.has(l.id)).length;
  const progress = total ? Math.round((completed / total) * 100) : 0;
  const activeLesson = lessons.find((l) => l.id === activeLessonId) ?? lessons[0];

  // Hierarquia dinâmica: nível de cada plano vem de plans_config (admin > Planos).
  // Planos de nível maior herdam o acesso de todos os níveis menores.
  const planHierarchy: Record<string, number> = { free: 0, pro: 1, premium: 2 };
  const nameToSlug: Record<string, string> = {};
  for (const p of plans) {
    const slug = (p.slug ?? "").trim().toLowerCase();
    if (!slug) continue;
    planHierarchy[slug] = typeof p.level === "number" ? p.level : 2;
    nameToSlug[slug] = slug;
    const name = ((p as any).name ?? "").trim().toLowerCase();
    if (name) nameToSlug[name] = slug;
  }
  const rawUserPlan = (userPlan ?? "free").trim().toLowerCase();
  // O perfil pode guardar o NOME do plano ("Nebula Members") enquanto o conteúdo guarda o slug ("nebula-members").
  const normalizedUserPlan = nameToSlug[rawUserPlan] ?? rawUserPlan;
  const isPendingUserPlan = normalizedUserPlan === "" || normalizedUserPlan === "pending" || normalizedUserPlan === "pendente";
  // Planos personalizados sem nível configurado (ex.: "Individual") têm acesso alto; apenas "pending" fica sem acesso.
  const userLevel = isPendingUserPlan
    ? -1
    : (planHierarchy[normalizedUserPlan] ?? 3);
  const levelOf = (v: string | null | undefined) => planHierarchy[(v ?? "free").trim().toLowerCase()] ?? 0;
  // Se o conteúdo tem uma lista de planos (access_levels), o plano do usuário precisa estar nela.
  // Caso contrário, vale a hierarquia do access_level (nível maior herda os menores).
  const allowedBy = (levels: string[] | null | undefined, single: string | null | undefined) =>
    levels && levels.length > 0
      ? levels.some((s) => (s ?? "").trim().toLowerCase() === normalizedUserPlan)
      : userLevel >= levelOf(single);
  // Item é "restrito" quando nem todos os planos têm acesso.
  const totalPlans = Object.keys(planHierarchy).length;
  const isRestricted = (levels: string[] | null | undefined, single: string | null | undefined) =>
    levels && levels.length > 0 ? levels.length < totalPlans : levelOf(single) > 0;
  // Etiqueta discreta com os planos que têm acesso (substitui o cadeado quando o usuário já tem acesso).
  const planBadgeLabel = (levels: string[] | null | undefined, single: string | null | undefined) =>
    levels && levels.length > 0
      ? levels.map((s) => (s ?? "").replace(/-/g, " ")).join(" · ")
      : (single ?? "free").replace(/-/g, " ");
  const courseAccessLevel = (course.access_level ?? "free").toLowerCase();
  const courseLevel = levelOf(courseAccessLevel);
  const accessDenied = userLevel < courseLevel;

  const activeModule = modules.find((m) => m.id === activeLesson?.module_id);
  const isAdminUser = !!(data as any).isAdmin;
  const unlocks: Set<string> = (data as any).unlocks ?? new Set();
  const pwTarget: { type: "module" | "lesson"; id: string } | null =
    !isAdminUser && activeModule && (activeModule as any).password_protected && !unlocks.has(`module:${activeModule.id}`)
      ? { type: "module", id: activeModule.id }
      : !isAdminUser && activeLesson && (activeLesson as any).password_protected && !unlocks.has(`lesson:${activeLesson.id}`)
        ? { type: "lesson", id: activeLesson.id }
        : null;
  const isLocked =
    userLevel < courseLevel ||
    !allowedBy(activeModule?.access_levels, activeModule?.access_level) ||
    !allowedBy(activeLesson?.access_levels, activeLesson?.access_level);
  const premiumOffer = null as null | { id: string; name: string; description: string | null; price: number; checkout_url: string; badge_text: string | null };
  void offers;

  // group lessons by module, plus orphans (no module_id)
  const orphans = lessons.filter((l) => !l.module_id);
  const grouped: Array<{ mod: Module | null; items: Lesson[] }> = [
    ...modules.map((mod) => ({ mod, items: lessons.filter((l) => l.module_id === mod.id) })),
    ...(orphans.length ? [{ mod: null as Module | null, items: orphans }] : []),
  ].filter((g) => g.items.length > 0);

  const firstUncompletedLesson = nextLesson(orderLessons(lessons, modules), done) ?? lessons[0];
  const isStarted = completed > 0;

  const currentModuleId = selectedModuleId ?? (grouped[0]?.mod?.id ?? "orphans");
  const activeGroup = grouped.find((g) => (g.mod?.id ?? "orphans") === currentModuleId) ?? grouped[0];

  const ordered = orderLessons(lessons, modules);
  const activeIndex = activeLesson ? ordered.findIndex((l) => l.id === activeLesson.id) : -1;
  const prevLesson = activeIndex > 0 ? ordered[activeIndex - 1] : null;
  const nextInOrder = activeIndex >= 0 && activeIndex < ordered.length - 1 ? ordered[activeIndex + 1] : null;
  const totalMinutes = lessons.reduce((s, l) => s + (Number(l.duration ?? l.duration_min ?? 0) || 0), 0);
  const lessonLocked = (l: Lesson) => {
    const lMod = modules.find((m) => m.id === l.module_id);
    return userLevel < courseLevel || !allowedBy(lMod?.access_levels, lMod?.access_level) || !allowedBy(l.access_levels, l.access_level);
  };
  const moduleLabel = (mod: Module | null) => (mod ? `Módulo ${String(mod.position + 1).padStart(2, "0")}` : "Extras");
  const minutesOf = (l: Lesson) => Number(l.duration ?? l.duration_min ?? 0) || 0;
  const titleVisible = (course as { title_visible?: boolean | null }).title_visible !== false;
  const activeDone = activeLesson ? done.has(activeLesson.id) : false;

  const completeAndNext = () => {
    if (!activeLesson) return;
    if (!activeDone) toggle.mutate({ lessonId: activeLesson.id, completed: false });
    if (nextInOrder) openLesson(nextInOrder.id);
  };

  return (
    <div className="cd courses-catalog nfx mx-auto w-full max-w-[1600px] pb-12">
      {activeLessonId === null || total === 0 ? (
        <>
          <section className="cd-hero" data-art={!titleVisible || undefined}>
            <div className="nfx-bill-bg" data-active aria-hidden>
              {course.banner_url || course.cover_url ? <img src={(course.banner_url || course.cover_url)!} alt="" /> : <span className="nfx-bill-fallback" />}
            </div>
            <div className="nfx-bill-shade" aria-hidden />
            <Link to="/courses" className="cd-back"><ArrowLeft className="h-4 w-4" /> Cursos</Link>
            <div className="cd-hero-body">
              <p className="nfx-kicker">
                <span className="nfx-kicker-dot" />
                {course.tag ?? "Curso"}
                {completed === total && total > 0 && <span className="text-foreground/60">· Concluído</span>}
              </p>
              {titleVisible && <h1 className="nfx-bill-title font-course-display">{course.title}</h1>}
              <p className="nfx-bill-meta">
                {isStarted && <span className="nfx-match">{progress}% assistido</span>}
                <span>{grouped.length} {grouped.length === 1 ? "módulo" : "módulos"}</span>
                <span>·</span>
                <span>{total} {total === 1 ? "aula" : "aulas"}</span>
                {totalMinutes > 0 && <><span>·</span><span>{formatMinutes(totalMinutes)}</span></>}
              </p>
              {course.description && <p className="nfx-bill-desc line-clamp-3">{course.description}</p>}
              {total > 0 && firstUncompletedLesson && (
                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <button type="button" onClick={() => openLesson(firstUncompletedLesson.id)} className="nfx-btn nfx-btn-play">
                    <Play className="h-5 w-5" fill="currentColor" />
                    {completed === total ? "Assistir de novo" : isStarted ? "Continuar" : "Começar"}
                  </button>
                  {isStarted && completed < total && (
                    <span className="text-sm text-foreground/75">
                      Próxima: <strong className="font-semibold text-foreground">{firstUncompletedLesson.title}</strong>
                    </span>
                  )}
                </div>
              )}
              {isStarted && (
                <div className="nfx-bill-progress mt-1" aria-label={`${completed} de ${total} aulas concluídas`}><span style={{ width: `${progress}%` }} /></div>
              )}
            </div>
          </section>

          {total === 0 ? (
            <div className="nb-empty mt-8">
              <p className="text-sm text-muted-foreground">Este curso ainda não tem aulas publicadas.</p>
            </div>
          ) : (
            <div className="relative z-[2] -mt-10 space-y-6">
              {grouped.length > 1 && (
                <div className="cd-modules no-scrollbar" role="tablist" aria-label="Módulos do curso">
                  {grouped.map(({ mod, items }) => {
                    const id = mod?.id ?? "orphans";
                    const selected = id === currentModuleId;
                    const modDone = items.filter((l) => done.has(l.id)).length;
                    const pct = items.length ? Math.round((modDone / items.length) * 100) : 0;
                    const locked = !isAdminUser && mod && !allowedBy(mod.access_levels, mod.access_level);
                    return (
                      <button
                        key={id}
                        type="button"
                        role="tab"
                        aria-selected={selected}
                        onClick={() => setSelectedModuleId(id)}
                        className="cd-module"
                        data-selected={selected || undefined}
                      >
                        <span className="cd-module-thumb">
                          {mod?.cover_url ? <img src={mod.cover_url} alt="" loading="lazy" /> : course.cover_url ? <img src={course.cover_url} alt="" loading="lazy" className="opacity-60" /> : null}
                          {locked && <span className="cd-module-lock"><Lock className="h-3.5 w-3.5" /></span>}
                          {pct === 100 && <span className="cd-module-done"><Check className="h-3.5 w-3.5" /></span>}
                          <span className="cd-module-bar"><span style={{ width: `${pct}%` }} /></span>
                        </span>
                        <span className="min-w-0 text-left">
                          <span className="block text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{moduleLabel(mod)}</span>
                          {(mod?.title_visible ?? true) && <span className="block truncate text-sm font-semibold">{mod?.title ?? "Aulas sem módulo"}</span>}
                          <span className="block text-xs text-muted-foreground">{modDone}/{items.length} {items.length === 1 ? "aula" : "aulas"}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {activeGroup && (
                <section className="cd-episodes" key={currentModuleId}>
                  <header className="flex flex-wrap items-end justify-between gap-3 border-b border-border/60 pb-4">
                    <div className="min-w-0">
                      <p className="nb-eyebrow">{moduleLabel(activeGroup.mod)}</p>
                      <h2 className="font-course-display mt-1 flex items-center gap-2 text-xl font-bold sm:text-2xl">
                        <span className="truncate">{activeGroup.mod?.title ?? "Aulas sem módulo"}</span>
                        {!isAdminUser && activeGroup.mod && !allowedBy(activeGroup.mod.access_levels, activeGroup.mod.access_level) ? (
                          <Lock className="h-4 w-4 shrink-0 text-amber-400" />
                        ) : isRestricted(activeGroup.mod?.access_levels, activeGroup.mod?.access_level) ? (
                          <span className="shrink-0 rounded-full bg-foreground/10 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                            {planBadgeLabel(activeGroup.mod?.access_levels, activeGroup.mod?.access_level)}
                          </span>
                        ) : null}
                      </h2>
                      {activeGroup.mod?.description && <p className="mt-1 max-w-3xl text-sm text-muted-foreground">{activeGroup.mod.description}</p>}
                    </div>
                    <span className="text-sm text-muted-foreground">
                      {activeGroup.items.filter((l) => done.has(l.id)).length} de {activeGroup.items.length} concluídas
                    </span>
                  </header>
                  <ol className="divide-y divide-border/50">
                    {activeGroup.items.map((l, idx) => {
                      const isDone = done.has(l.id);
                      const locked = lessonLocked(l);
                      const isNext = l.id === firstUncompletedLesson?.id && isStarted;
                      const thumb = activeGroup.mod?.cover_url ?? course.cover_url;
                      return (
                        <li key={l.id}>
                          <button type="button" onClick={() => openLesson(l.id)} className="cd-episode group" data-done={isDone || undefined}>
                            <span className="cd-ep-num">{idx + 1}</span>
                            <span className="cd-ep-thumb">
                              {thumb && <img src={thumb} alt="" loading="lazy" />}
                              <span className="cd-ep-play" aria-hidden>
                                {locked ? <Lock className="h-4 w-4" /> : isDone ? <Check className="h-4 w-4" /> : <Play className="ml-0.5 h-4 w-4" fill="currentColor" />}
                              </span>
                              {isDone && <span className="cd-ep-bar" />}
                            </span>
                            <span className="min-w-0 flex-1 text-left">
                              <span className="flex items-center gap-2">
                                <span className="truncate text-[15px] font-semibold transition-colors group-hover:text-primary">{l.title}</span>
                                {isNext && <span className="cd-pill cd-pill-primary">Próxima</span>}
                                {l.is_free && <span className="cd-pill">Grátis</span>}
                                {locked && !l.is_free && <span className="cd-pill cd-pill-warn">Bloqueada</span>}
                              </span>
                              {l.description && (
                                <span className="mt-1 line-clamp-2 block text-sm text-muted-foreground">{stripHtml(l.description)}</span>
                              )}
                            </span>
                            <span className="hidden shrink-0 items-center gap-1.5 text-sm text-muted-foreground sm:flex">
                              {minutesOf(l) > 0 && <><Clock className="h-4 w-4" /> {minutesOf(l)} min</>}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ol>
                </section>
              )}
            </div>
          )}
        </>
      ) : (
        <div>
          <div className="cd-theater">
            {course.cover_url && (
              <div className="cd-theater-glow" aria-hidden><img src={course.cover_url} alt="" /></div>
            )}
            <div className="cd-topbar">
              <button type="button" onClick={() => openLesson(null)} className="cd-back cd-back-inline">
                <ArrowLeft className="h-4 w-4" />
                <span className="truncate">{course.title}</span>
              </button>
              <div className="flex items-center gap-3 text-sm text-muted-foreground">
                <span className="hidden tabular-nums sm:inline">{completed}/{total} aulas</span>
                <span className="cd-topbar-bar"><span style={{ width: `${progress}%` }} /></span>
                <span className="font-semibold tabular-nums text-foreground">{progress}%</span>
              </div>
            </div>
            <div className="cd-stage">
              <div className="cd-player">
                {isLocked ? (
                  <div className="relative flex aspect-video w-full flex-col items-center justify-center overflow-hidden rounded-2xl border border-border p-8 text-center">
                    {course.cover_url && <img src={course.cover_url} alt="" className="absolute inset-0 h-full w-full object-cover opacity-25 blur-sm" />}
                    <div className="absolute inset-0 bg-gradient-to-t from-background via-background/70 to-background/40" />
                    <div className="relative z-10 flex flex-col items-center">
                      <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full border border-amber-500/25 bg-amber-500/10">
                        <Lock className="h-7 w-7 text-amber-400" />
                      </div>
                      <h3 className="text-lg font-semibold">
                        {accessDenied ? `Conteúdo ${courseAccessLevel.charAt(0).toUpperCase() + courseAccessLevel.slice(1)}` : "Conteúdo exclusivo"}
                      </h3>
                      <p className="mt-2 max-w-sm text-sm text-muted-foreground">
                        {accessDenied
                          ? `Este curso faz parte do plano ${courseAccessLevel.charAt(0).toUpperCase() + courseAccessLevel.slice(1)}.`
                          : premiumOffer?.description || "Seu plano atual não inclui esta aula."}
                      </p>
                      {accessDenied && (
                        <Link to="/settings" className="nfx-btn nfx-btn-play mt-5 !h-11 !text-sm">Ver meu plano</Link>
                      )}
                    </div>
                  </div>
                ) : pwTarget ? (
                  <PasswordGate
                    key={`${pwTarget.type}-${pwTarget.id}`}
                    type={pwTarget.type}
                    id={pwTarget.id}
                    onUnlocked={() => qc.invalidateQueries({ queryKey: ["course", courseId] })}
                  />
                ) : (
                  <LessonPlayer lesson={activeLesson} lessons={ordered} onNextLesson={(nextId) => openLesson(nextId)} />
                )}
              </div>
            </div>
          </div>

          <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
            <div className="min-w-0 space-y-5">
              <section className="cd-lesson-head">
                <div className="min-w-0">
                  <p className="nb-eyebrow">
                    {moduleLabel(activeModule ?? null)} · Aula {activeIndex + 1} de {total}
                    {minutesOf(activeLesson) > 0 && ` · ${minutesOf(activeLesson)} min`}
                  </p>
                  <h1 className="font-course-display mt-1.5 text-2xl font-bold leading-tight sm:text-3xl">{activeLesson.title}</h1>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button type="button" variant="outline" size="icon" disabled={!prevLesson} onClick={() => prevLesson && openLesson(prevLesson.id)} aria-label="Aula anterior" title="Aula anterior">
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <Button
                    type="button"
                    variant={activeDone ? "outline" : "secondary"}
                    onClick={() => toggle.mutate({ lessonId: activeLesson.id, completed: activeDone })}
                    disabled={toggle.isPending}
                    className="cd-done-btn"
                    data-done={activeDone || undefined}
                  >
                    <Check className="h-4 w-4" />
                    {activeDone ? "Concluída" : "Marcar como concluída"}
                  </Button>
                  {nextInOrder && (
                    <Button type="button" onClick={completeAndNext} disabled={toggle.isPending} title={activeDone ? "Próxima aula" : "Concluir e ir para a próxima"}>
                      {activeDone ? "Próxima aula" : "Concluir e avançar"} <ChevronRight className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              </section>

              {(activeLesson.description || activeLesson.content) && (
                <section className="nb-panel p-5 sm:p-6">
                  <p className="nb-eyebrow mb-2">Sobre esta aula</p>
                  {activeLesson.description && <LessonDescription html={activeLesson.description} />}
                  {activeLesson.content && <div className="mt-4 whitespace-pre-wrap text-sm leading-relaxed">{activeLesson.content}</div>}
                </section>
              )}

              <LessonAttachments lessonId={activeLesson.id} />
              <LessonQuestions lessonId={activeLesson.id} />
            </div>

            <CourseSidebar
              grouped={grouped}
              activeLessonId={activeLesson.id}
              activeModuleId={activeLesson.module_id ?? "orphans"}
              done={done}
              completed={completed}
              total={total}
              progress={progress}
              moduleLabel={moduleLabel}
              isLessonLocked={lessonLocked}
              moduleBadge={(mod) =>
                !isAdminUser && !allowedBy(mod.access_levels, mod.access_level) ? (
                  <Lock className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                ) : isRestricted(mod.access_levels, mod.access_level) ? (
                  <span className="shrink-0 rounded-full bg-foreground/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-muted-foreground">{planBadgeLabel(mod.access_levels, mod.access_level)}</span>
                ) : null
              }
              onOpen={openLesson}
            />
          </div>
        </div>
      )}
    </div>
  );
}

function stripHtml(html: string): string {
  return html.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
}

function CourseSidebar({ grouped, activeLessonId, activeModuleId, done, completed, total, progress, moduleLabel, isLessonLocked, moduleBadge, onOpen }: {
  grouped: Array<{ mod: Module | null; items: Lesson[] }>;
  activeLessonId: string;
  activeModuleId: string;
  done: Set<string>;
  completed: number;
  total: number;
  progress: number;
  moduleLabel: (m: Module | null) => string;
  isLessonLocked: (l: Lesson) => boolean;
  moduleBadge: (m: Module) => ReactNode;
  onOpen: (id: string) => void;
}) {
  const [open, setOpen] = useState<Set<string>>(() => new Set([activeModuleId]));
  const listRef = useRef<HTMLDivElement>(null);
  useEffect(() => { setOpen((s) => (s.has(activeModuleId) ? s : new Set(s).add(activeModuleId))); }, [activeModuleId]);
  useEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>('[aria-current="true"]');
    el?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [activeLessonId]);
  const toggleMod = (id: string) => setOpen((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const r = 17, len = 2 * Math.PI * r;

  return (
    <aside className="cd-side">
      <header className="flex items-center gap-3 border-b border-border/60 px-4 py-4">
        <svg width="44" height="44" viewBox="0 0 44 44" className="-rotate-90 shrink-0" aria-hidden>
          <circle cx="22" cy="22" r={r} fill="none" strokeWidth="4" className="stroke-foreground/10" />
          <circle cx="22" cy="22" r={r} fill="none" strokeWidth="4" strokeLinecap="round" className="stroke-primary transition-all duration-700" strokeDasharray={len} strokeDashoffset={len * (1 - progress / 100)} />
        </svg>
        <div className="min-w-0">
          <p className="text-sm font-semibold">Conteúdo do curso</p>
          <p className="text-xs text-muted-foreground">{completed} de {total} aulas · {progress}%</p>
        </div>
      </header>
      <div ref={listRef} className="cd-side-list">
        {grouped.map(({ mod, items }) => {
          const id = mod?.id ?? "orphans";
          const isOpen = open.has(id);
          const modDone = items.filter((l) => done.has(l.id)).length;
          return (
            <div key={id} className="border-b border-border/40 last:border-0">
              <button type="button" onClick={() => toggleMod(id)} aria-expanded={isOpen} className="cd-side-mod">
                <span className="min-w-0 flex-1 text-left">
                  <span className="block text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{moduleLabel(mod)} · {modDone}/{items.length}</span>
                  <span className="flex items-center gap-2 truncate text-sm font-semibold">
                    <span className="truncate">{mod?.title ?? "Aulas sem módulo"}</span>
                    {mod && moduleBadge(mod)}
                  </span>
                </span>
                <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground transition-transform" style={{ transform: isOpen ? "rotate(180deg)" : undefined }} />
              </button>
              {isOpen && (
                <ol className="pb-2">
                  {items.map((l, i) => {
                    const isDone = done.has(l.id);
                    const active = l.id === activeLessonId;
                    const locked = isLessonLocked(l);
                    const mins = Number(l.duration ?? l.duration_min ?? 0) || 0;
                    return (
                      <li key={l.id}>
                        <button type="button" onClick={() => onOpen(l.id)} aria-current={active || undefined} className="cd-side-lesson" data-active={active || undefined}>
                          <span className="cd-side-state" data-done={isDone || undefined} data-locked={locked || undefined}>
                            {locked ? <Lock className="h-3 w-3" /> : isDone ? <Check className="h-3.5 w-3.5" /> : active ? <span className="cd-eq" aria-hidden><i /><i /><i /></span> : <span className="text-[11px] font-semibold">{i + 1}</span>}
                          </span>
                          <span className="min-w-0 flex-1 text-left">
                            <span className="block truncate text-[13px] font-medium">{l.title}</span>
                            {mins > 0 && <span className="block text-[11px] text-muted-foreground">{mins} min</span>}
                          </span>
                          {l.is_free && <span className="cd-pill">Grátis</span>}
                        </button>
                      </li>
                    );
                  })}
                </ol>
              )}
            </div>
          );
        })}
      </div>
    </aside>
  );
}

function LessonPlayer({ lesson, lessons, onNextLesson }: { lesson: Lesson; lessons: Lesson[]; onNextLesson: (id: string) => void }) {
  const { user } = useAuth();
  const { data: settings, isLoading: settingsLoading } = usePlayerSettings();
  const { data: videoProgress } = useVideoProgress(lesson.id, user?.id);
  const saveProgress = useSaveVideoProgress();
  const { data: bookmarks = [] } = useBookmarks(lesson.id, user?.id);
  const addBookmark = useAddBookmark();
  const removeBookmark = useRemoveBookmark();
  const [resolvedUrl, setResolvedUrl] = useState<string | null>(null);
  const [resolvedPoster, setResolvedPoster] = useState<string | null>(null);

  const url = lesson.video_url?.trim() || lesson.video_path?.trim();

  // Resolve signed URL for Supabase storage paths
  useEffect(() => {
    if (!url) { setResolvedUrl(null); return; }
    if (isStoragePath(url)) {
      getSignedVideoUrl(url).then(setResolvedUrl).catch(() => setResolvedUrl(null));
    } else {
      setResolvedUrl(url);
    }
  }, [url]);

  // Resolve poster URL
  useEffect(() => {
    const poster = lesson.poster_url?.trim();
    if (!poster) { setResolvedPoster(null); return; }
    if (isStoragePath(poster)) {
      getSignedVideoUrl(poster).then(setResolvedPoster).catch(() => setResolvedPoster(null));
    } else {
      setResolvedPoster(poster);
    }
  }, [lesson.poster_url]);

  const handleProgress = useCallback((time: number, duration: number) => {
    if (!user?.id || !lesson.id) return;
    saveProgress.mutate({
      userId: user.id,
      lessonId: lesson.id,
      currentTime: time,
      duration,
    });
  }, [user?.id, lesson.id, saveProgress]);

  const handleAddBookmark = useCallback((time: number) => {
    if (!user?.id) return;
    const label = prompt("Nome do marcador (opcional):");
    addBookmark.mutate({
      userId: user.id,
      lessonId: lesson.id,
      timeSeconds: time,
      label: label || undefined,
    });
    toast.success("Marcador adicionado");
  }, [user?.id, lesson.id, addBookmark]);

  const handleRemoveBookmark = useCallback((id: string) => {
    if (!user?.id) return;
    removeBookmark.mutate({ id, lessonId: lesson.id, userId: user.id });
  }, [user?.id, lesson.id, removeBookmark]);

  const handleEnded = useCallback(() => {
    if (!settings?.autoplay_next) return;
    const currentIdx = lessons.findIndex((l) => l.id === lesson.id);
    const next = lessons[currentIdx + 1];
    if (next) {
      onNextLesson(next.id);
      toast.info(`Avançando para: ${next.title}`);
    }
  }, [settings?.autoplay_next, lessons, lesson.id, onNextLesson]);

  if (!url) {
    return (
      <div className="aspect-video w-full rounded-2xl glass flex flex-col items-center justify-center text-center p-6">
        <Lock className="h-8 w-8 text-muted-foreground/50 mb-3" />
        <div className="text-sm font-medium">Sem vídeo cadastrado</div>
        <div className="text-xs text-muted-foreground mt-1">
          Adicione a URL do vídeo em <span className="text-foreground">Admin → Módulos & Aulas → Editar aula</span>.
        </div>
      </div>
    );
  }

  // If it's an embeddable URL (YouTube, Vimeo, etc.), use iframe
  const embed = toEmbedUrl(url);
  if (embed) {
    return <EmbedPlayer embed={embed} title={lesson.title} poster={resolvedPoster} youtubeId={youtubeIdFromUrl(url)} />;
  }

  // Custom player for direct video files
  if (!resolvedUrl) {
    return (
      <div className="aspect-video w-full rounded-2xl bg-black border border-border flex items-center justify-center">
        <div className="text-sm text-muted-foreground">Carregando player...</div>
      </div>
    );
  }

  return (
    <NebulaPlayer
      src={resolvedUrl}
      poster={resolvedPoster}
      title={lesson.title}
      captionsUrl={lesson.captions_url}
      chapters={lesson.chapters}
      settings={settings!}
      startAt={videoProgress?.current_time ?? 0}
      bookmarks={bookmarks}
      onProgress={handleProgress}
      onAddBookmark={handleAddBookmark}
      onRemoveBookmark={handleRemoveBookmark}
      onEnded={handleEnded}
    />
  );
}

function youtubeIdFromUrl(raw: string): string | null {
  try {
    const u = new URL(raw);
    const host = u.hostname.replace(/^www\./, "");
    if (host === "youtu.be") return u.pathname.slice(1) || null;
    if (host.endsWith("youtube.com") || host.endsWith("youtube-nocookie.com")) {
      if (u.pathname.startsWith("/embed/")) return u.pathname.split("/")[2] || null;
      const id = u.searchParams.get("v");
      if (id) return id;
      if (u.pathname.startsWith("/shorts/")) return u.pathname.split("/")[2] || null;
    }
  } catch {}
  return null;
}

const YT_PARAMS = "modestbranding=1&rel=0&iv_load_policy=3&playsinline=1&color=white";

function EmbedPlayer({ embed, title, poster, youtubeId }: { embed: string; title: string; poster: string | null; youtubeId: string | null }) {
  const [started, setStarted] = useState(false);
  const cover = poster || (youtubeId ? `https://i.ytimg.com/vi/${youtubeId}/maxresdefault.jpg` : null);

  if (!started) {
    return (
      <button
        type="button"
        onClick={() => setStarted(true)}
        className="group relative aspect-video w-full rounded-2xl overflow-hidden bg-black border border-border text-left"
        aria-label={`Assistir: ${title}`}
      >
        {cover ? (
          <img src={cover} alt="" className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />
        ) : (
          <div className="absolute inset-0 bg-card" />
        )}
        <div className="absolute inset-0 bg-black/30 transition-colors group-hover:bg-black/20" />
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-xl transition-transform duration-300 group-hover:scale-110">
            <Play className="h-7 w-7 fill-current" />
          </span>
        </div>
        <span className="absolute bottom-3 left-4 right-4 truncate text-sm font-medium text-white drop-shadow">{title}</span>
      </button>
    );
  }

  const src = embed.includes("?") ? `${embed}&autoplay=1` : `${embed}?autoplay=1`;
  return (
    <div className="aspect-video w-full rounded-2xl overflow-hidden bg-black border border-border">
      <iframe
        key={src}
        src={src}
        title={title}
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
        allowFullScreen
        className="w-full h-full"
      />
    </div>
  );
}

function toEmbedUrl(raw: string): string | null {
  try {
    const u = new URL(raw);
    const host = u.hostname.replace(/^www\./, "");

    // YouTube
    if (host === "youtu.be") {
      const id = u.pathname.slice(1);
      return id ? `https://www.youtube.com/embed/${id}?${YT_PARAMS}` : null;
    }
    if (host.endsWith("youtube.com") || host.endsWith("youtube-nocookie.com")) {
      if (u.pathname.startsWith("/embed/")) return raw.includes("?") ? `${raw}&${YT_PARAMS}` : `${raw}?${YT_PARAMS}`;
      const id = u.searchParams.get("v");
      if (id) return `https://www.youtube.com/embed/${id}?${YT_PARAMS}`;
      if (u.pathname.startsWith("/shorts/")) {
        const sid = u.pathname.split("/")[2];
        return sid ? `https://www.youtube.com/embed/${sid}?${YT_PARAMS}` : null;
      }
    }

    // Vimeo
    if (host.endsWith("vimeo.com")) {
      if (host === "player.vimeo.com") return raw;
      const id = u.pathname.split("/").filter(Boolean)[0];
      return id ? `https://player.vimeo.com/video/${id}` : null;
    }

    // Loom
    if (host.endsWith("loom.com")) {
      const parts = u.pathname.split("/").filter(Boolean);
      const idx = parts.indexOf("share");
      const id = idx >= 0 ? parts[idx + 1] : parts[parts.length - 1];
      return id ? `https://www.loom.com/embed/${id}` : null;
    }

    // Bunny / iframe-ready providers — passa direto
    if (host.includes("mediadelivery.net") || host.includes("iframe.mediadelivery") || host.includes("b-cdn.net")) {
      return raw;
    }

    // arquivos diretos: deixa o <video> tratar
    if (/\.(mp4|webm|ogg|mov|m3u8)$/i.test(u.pathname)) return null;

    // fallback: tenta como iframe
    return raw;
  } catch {
    return null;
  }
}

function LessonAttachments({ lessonId }: { lessonId: string }) {
  type Attachment = { id: string; file_name: string; file_path: string; file_size: number; mime_type: string | null };
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [downloading, setDownloading] = useState<string | null>(null);

  useEffect(() => {
    supabase
      .from("lesson_attachments")
      .select("*")
      .eq("lesson_id", lessonId)
      .order("created_at")
      .then(({ data }) => setAttachments((data ?? []) as Attachment[]));
  }, [lessonId]);

  if (attachments.length === 0) return null;

  const handleDownload = async (att: Attachment) => {
    setDownloading(att.id);
    try {
      const url = await getAttachmentDownloadUrl(att.file_path);
      const a = document.createElement("a");
      a.href = url;
      a.download = att.file_name;
      a.target = "_blank";
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (err: any) {
      toast.error("Erro ao baixar arquivo");
    } finally {
      setDownloading(null);
    }
  };

  const formatSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  return (
    <div className="glass rounded-2xl p-5">
      <div className="flex items-center gap-2 mb-3">
        <Paperclip className="h-4 w-4 text-primary" />
        <h3 className="text-sm font-medium">Materiais para download</h3>
      </div>
      <div className="space-y-2">
        {attachments.map((att) => (
          <button
            key={att.id}
            onClick={() => handleDownload(att)}
            disabled={downloading === att.id}
            className="w-full flex items-center gap-3 px-4 py-3 rounded-xl bg-card border border-border hover:border-primary/30 hover:bg-muted/50 transition text-left group disabled:opacity-50"
          >
            <div className="h-8 w-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0 group-hover:bg-primary/20 transition">
              <Download className="h-4 w-4" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-medium truncate">{att.file_name}</div>
              <div className="text-[10px] text-muted-foreground">{formatSize(att.file_size)}</div>
            </div>
            <span className="text-[10px] text-muted-foreground uppercase tracking-wider shrink-0">
              {downloading === att.id ? "Baixando..." : "Download"}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

function PasswordGate({ type, id, onUnlocked }: { type: "module" | "lesson"; id: string; onUnlocked: () => void }) {
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pw.trim()) return;
    setBusy(true);
    const { data, error } = await (supabase as any).rpc("unlock_content", { _type: type, _id: id, _password: pw });
    setBusy(false);
    if (error) return toast.error(error.message);
    if (!data) return toast.error("Senha incorreta");
    toast.success(type === "module" ? "Módulo desbloqueado" : "Aula desbloqueada");
    onUnlocked();
  };
  return (
    <form onSubmit={submit} className="aspect-video w-full rounded-2xl border border-border bg-card flex flex-col items-center justify-center text-center p-8">
      <div className="h-14 w-14 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center mb-4">
        <Lock className="h-6 w-6 text-primary" />
      </div>
      <h3 className="text-lg font-semibold">{type === "module" ? "Módulo protegido" : "Aula protegida"}</h3>
      <p className="text-sm text-muted-foreground mt-1">Digite a senha para acessar.</p>
      <div className="mt-4 flex w-full max-w-xs gap-2">
        <input type="password" autoFocus value={pw} onChange={(e) => setPw(e.target.value)} placeholder="Senha" className="h-10 flex-1 rounded-xl border border-border bg-background px-3 text-sm outline-none focus:border-primary/60" />
        <Button type="submit" disabled={busy} className="h-10">{busy ? "..." : "Entrar"}</Button>
      </div>
    </form>
  );
}
