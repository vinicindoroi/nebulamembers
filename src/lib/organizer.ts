/** Regras puras do Quadro de Operações (aba Organização). Tudo fica no localStorage do aluno. */

export type TaskPriority = "alta" | "media" | "baixa";
export type ColumnColor = "red" | "amber" | "emerald" | "blue" | "purple" | "pink" | "cyan";
export type NoteColor = "purple" | "blue" | "pink" | "amber";

export type Subtask = { id: string; text: string; completed: boolean };
export type TaskLink = { id: string; url: string; title: string };

export type Task = {
  id: string;
  title: string;
  description: string;
  priority: TaskPriority;
  column: string;
  category: string;
  date: string;
  subtasks?: Subtask[];
  links?: TaskLink[];
  urgente?: boolean;
  importante?: boolean;
  assignee?: string;
};

export type Column = { id: string; title: string; color: ColumnColor };
export type Project = { id: string; name: string; color: string };
export type Note = { id: string; content: string; color: NoteColor; date: string };
export type TeamMember = { id: string; email: string; role: "owner" | "member"; avatar?: string };
export type Transaction = {
  id: string;
  description: string;
  amount: number;
  type: "income" | "expense";
  category: string;
  date: string;
};

export const DEFAULT_PROJECTS: Project[] = [
  { id: "default", name: "Operação Principal", color: "purple" },
];
export const DEFAULT_COLUMNS: Column[] = [
  { id: "todo", title: "A Fazer", color: "red" },
  { id: "in_progress", title: "Em Andamento", color: "amber" },
  { id: "done", title: "Concluído", color: "emerald" },
];
export const DEFAULT_CATEGORIES = [
  "Geral",
  "Tráfego",
  "Copy",
  "Tecnologia",
  "Estratégia",
  "Sucesso",
];
export const COLUMN_COLORS: ColumnColor[] = [
  "red",
  "amber",
  "emerald",
  "cyan",
  "blue",
  "purple",
  "pink",
];
export const NOTE_COLORS: NoteColor[] = ["purple", "blue", "pink", "amber"];

export const PRIORITY_LABEL: Record<TaskPriority, string> = {
  alta: "Alta",
  media: "Média",
  baixa: "Baixa",
};

export function newId(prefix: string): string {
  const rnd =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now().toString(36)}-${rnd}`;
}

/** Data local no formato AAAA-MM-DD (sem pular de dia por causa do fuso). */
export function localISODate(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function dayNumber(iso: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return null;
  return Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86_400_000;
}

export type DueStatus = "overdue" | "today" | "tomorrow" | "soon" | "later";

/** Situação do prazo em relação a `today` (AAAA-MM-DD). Tarefas concluídas não têm prazo. */
export function dueStatus(date: string | undefined, today: string, done = false): DueStatus | null {
  if (done || !date) return null;
  const d = dayNumber(date),
    t = dayNumber(today);
  if (d == null || t == null) return null;
  const diff = d - t;
  if (diff < 0) return "overdue";
  if (diff === 0) return "today";
  if (diff === 1) return "tomorrow";
  if (diff <= 6) return "soon";
  return "later";
}

export function formatDue(date: string, status: DueStatus | null): string {
  if (status === "overdue") return `Atrasada · ${date.split("-").reverse().slice(0, 2).join("/")}`;
  if (status === "today") return "Hoje";
  if (status === "tomorrow") return "Amanhã";
  return date.split("-").reverse().slice(0, 2).join("/");
}

/** Coluna que conta como "concluída": id "done", título com "conclu", ou a última. */
export function resolveDoneColumn(columns: Column[]): string {
  return (
    columns.find((c) => c.id === "done" || c.title?.toLowerCase().includes("conclu"))?.id ??
    columns[columns.length - 1]?.id ??
    "done"
  );
}

/**
 * Move a tarefa para `column`, antes de `beforeId` (ou no fim da coluna se null).
 * A ordem do array define a ordem dentro de cada coluna.
 */
export function placeTask(
  tasks: Task[],
  id: string,
  column: string,
  beforeId: string | null,
): Task[] {
  const task = tasks.find((t) => t.id === id);
  if (!task || id === beforeId) return tasks;
  const rest = tasks.filter((t) => t.id !== id);
  const moved = { ...task, column };
  let at = beforeId ? rest.findIndex((t) => t.id === beforeId) : -1;
  if (at < 0) {
    // fim da coluna: logo após a última tarefa dela
    let last = -1;
    rest.forEach((t, i) => {
      if (t.column === column) last = i;
    });
    at = last + 1;
    if (last < 0) at = rest.length;
  }
  return [...rest.slice(0, at), moved, ...rest.slice(at)];
}

export type Quadrant = "q1" | "q2" | "q3" | "q4";

export function quadrantOf(t: Pick<Task, "urgente" | "importante">): Quadrant {
  const urgent = !!t.urgente;
  const important = t.importante !== false;
  if (urgent && important) return "q1";
  if (important) return "q2";
  if (urgent) return "q3";
  return "q4";
}

export function quadrantFlags(q: Quadrant): { urgente: boolean; importante: boolean } {
  return { urgente: q === "q1" || q === "q3", importante: q === "q1" || q === "q2" };
}

export type TaskFilter = {
  query: string;
  priority: TaskPriority | "all";
  category: string;
  assignee: string;
};
export const EMPTY_FILTER: TaskFilter = {
  query: "",
  priority: "all",
  category: "all",
  assignee: "all",
};

export function isFilterActive(f: TaskFilter): boolean {
  return (
    f.query.trim() !== "" || f.priority !== "all" || f.category !== "all" || f.assignee !== "all"
  );
}

function fold(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

export function matchesFilter(t: Task, f: TaskFilter): boolean {
  if (f.priority !== "all" && t.priority !== f.priority) return false;
  if (f.category !== "all" && t.category !== f.category) return false;
  if (f.assignee === "none" ? !!t.assignee : f.assignee !== "all" && t.assignee !== f.assignee)
    return false;
  const q = fold(f.query.trim());
  if (!q) return true;
  return [t.title, t.description, t.category, ...(t.subtasks ?? []).map((s) => s.text)].some((s) =>
    fold(s ?? "").includes(q),
  );
}

export type BoardStats = {
  total: number;
  done: number;
  rate: number;
  highPending: number;
  overdue: number;
  dueToday: number;
};

export function boardStats(tasks: Task[], doneCol: string, today: string): BoardStats {
  let done = 0,
    highPending = 0,
    overdue = 0,
    dueToday = 0;
  for (const t of tasks) {
    const isDone = t.column === doneCol;
    if (isDone) {
      done++;
      continue;
    }
    if (t.priority === "alta") highPending++;
    const s = dueStatus(t.date, today);
    if (s === "overdue") overdue++;
    else if (s === "today") dueToday++;
  }
  return {
    total: tasks.length,
    done,
    rate: tasks.length ? Math.round((done / tasks.length) * 100) : 0,
    highPending,
    overdue,
    dueToday,
  };
}

export function initials(label: string): string {
  const base = label
    .split("@")[0]
    .replace(/[._-]+/g, " ")
    .trim();
  const parts = base.split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  return (
    (parts[0][0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : (parts[0][1] ?? ""))
  ).toUpperCase();
}

/** Lê uma lista por projeto, com a chave antiga (sem sufixo) como fallback do projeto padrão. */
export function loadProjectList<T>(key: string, projectId: string, fallback: T[]): T[] {
  if (typeof window === "undefined") return fallback;
  const read = (k: string): T[] | null => {
    try {
      const raw = localStorage.getItem(k);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : null;
    } catch {
      return null;
    }
  };
  return read(`${key}_${projectId}`) ?? (projectId === "default" ? read(key) : null) ?? fallback;
}

export function saveProjectList<T>(key: string, projectId: string, value: T[]): void {
  try {
    localStorage.setItem(`${key}_${projectId}`, JSON.stringify(value));
  } catch {
    /* armazenamento cheio ou bloqueado: segue só em memória */
  }
}
