/** Regras puras de progresso e catálogo de cursos (aba Cursos, dashboard e perfil usam as mesmas). */

export type LessonRef = {
  id: string | null;
  module_id: string | null;
  position: number | null;
  title?: string | null;
  duration?: number | null;
  duration_min?: number | null;
};
export type ModuleRef = { id: string; position: number | null };

/** Ordem em que o aluno assiste: módulos pela posição, aulas pela posição; aulas sem módulo vão por último. */
export function orderLessons<T extends LessonRef>(lessons: T[], modules: ModuleRef[]): T[] {
  const modPos = new Map(modules.map((m) => [m.id, m.position ?? 0]));
  const rank = (l: T) =>
    l.module_id && modPos.has(l.module_id) ? modPos.get(l.module_id)! : Number.MAX_SAFE_INTEGER;
  return [...lessons].sort((a, b) => rank(a) - rank(b) || (a.position ?? 0) - (b.position ?? 0));
}

/** Primeira aula ainda não concluída, na ordem do curso. Nulo quando tudo está concluído ou não há aulas. */
export function nextLesson<T extends LessonRef>(ordered: T[], done: Set<string>): T | null {
  return ordered.find((l) => l.id && !done.has(l.id)) ?? null;
}

export type CourseStatus = "new" | "progress" | "done";

export type CourseSummary = {
  totalLessons: number;
  completedLessons: number;
  progress: number;
  status: CourseStatus;
  nextLessonId: string | null;
  nextLessonTitle: string | null;
  lastActivityAt: string | null;
  totalMinutes: number;
};

export function summarizeCourse(
  ordered: LessonRef[],
  done: Set<string>,
  completedAt: Map<string, string>,
): CourseSummary {
  const total = ordered.length;
  let completed = 0,
    minutes = 0;
  let last: string | null = null;
  for (const l of ordered) {
    minutes += Math.max(0, Number(l.duration ?? l.duration_min ?? 0) || 0);
    if (!l.id || !done.has(l.id)) continue;
    completed++;
    const at = completedAt.get(l.id);
    if (at && (!last || at > last)) last = at;
  }
  const next = nextLesson(ordered, done);
  const status: CourseStatus =
    total > 0 && completed === total ? "done" : completed > 0 ? "progress" : "new";
  return {
    totalLessons: total,
    completedLessons: completed,
    progress: total ? Math.round((completed / total) * 100) : 0,
    status,
    nextLessonId: next?.id ?? null,
    nextLessonTitle: next?.title ?? null,
    lastActivityAt: last,
    totalMinutes: Math.round(minutes),
  };
}

export function formatMinutes(min: number): string {
  if (!min || min < 1) return "";
  const h = Math.floor(min / 60),
    m = Math.round(min % 60);
  if (!h) return `${m} min`;
  return m ? `${h}h ${m}min` : `${h}h`;
}

export type CatalogSort = "recommended" | "recent" | "az" | "progress";

type Sortable = {
  title: string;
  progress: number;
  status: CourseStatus;
  lastActivityAt: string | null;
};

/** Recomendado: em andamento (mais recente primeiro), depois não iniciados, depois concluídos; o resto mantém a ordem do admin. */
export function sortCatalog<T extends Sortable>(courses: T[], mode: CatalogSort): T[] {
  const list = courses.map((c, i) => ({ c, i }));
  const act = (c: T) => c.lastActivityAt ?? "";
  const rank: Record<CourseStatus, number> = { progress: 0, new: 1, done: 2 };
  const cmp: Record<CatalogSort, (a: { c: T; i: number }, b: { c: T; i: number }) => number> = {
    recommended: (a, b) =>
      rank[a.c.status] - rank[b.c.status] ||
      (a.c.status === "progress" ? act(b.c).localeCompare(act(a.c)) : 0) ||
      a.i - b.i,
    recent: (a, b) => act(b.c).localeCompare(act(a.c)) || a.i - b.i,
    az: (a, b) => a.c.title.localeCompare(b.c.title, "pt-BR", { sensitivity: "base" }),
    progress: (a, b) => b.c.progress - a.c.progress || a.i - b.i,
  };
  return list.sort(cmp[mode]).map((x) => x.c);
}

function fold(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

export function matchesCourse(
  c: { title: string; description: string | null; tag: string | null },
  query: string,
): boolean {
  const q = fold(query.trim());
  if (!q) return true;
  return [c.title, c.description ?? "", c.tag ?? ""].some((s) => fold(s).includes(q));
}
