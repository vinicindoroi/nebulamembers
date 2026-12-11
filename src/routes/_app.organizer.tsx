import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Flame,
  Plus,
  Search,
  Trello,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/members/PageHeader";
import { PeriodPill } from "@/components/dashboard/DashUI";
import { KanbanBoard } from "@/components/organizer/KanbanBoard";
import { EisenhowerView } from "@/components/organizer/EisenhowerView";
import { FinanceView } from "@/components/organizer/FinanceView";
import { NotesWall } from "@/components/organizer/NotesWall";
import { TaskDialog, emptyDraft, type TaskDraft } from "@/components/organizer/TaskDialog";
import { ProjectSwitcher, TeamButton, TeamDialog } from "@/components/organizer/TeamAndProjects";
import { useOrganizer } from "@/components/organizer/useOrganizer";
import {
  boardStats,
  dueStatus,
  EMPTY_FILTER,
  isFilterActive,
  localISODate,
  matchesFilter,
  newId,
  placeTask,
  PRIORITY_LABEL,
  quadrantFlags,
  resolveDoneColumn,
  type ColumnColor,
  type Note,
  type NoteColor,
  type Quadrant,
  type Task,
  type TaskFilter,
} from "@/lib/organizer";

export const Route = createFileRoute("/_app/organizer")({
  component: OrganizerPage,
  head: () => ({
    meta: [
      { title: "Organização Operacional — Nebula Members" },
      { name: "description", content: "Organização Operacional na plataforma Nebula Members." },
      { property: "og:title", content: "Organização Operacional — Nebula Members" },
      {
        property: "og:description",
        content: "Organização Operacional na plataforma Nebula Members.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

type View = "kanban" | "eisenhower" | "finance";
type DueFilter = "all" | "overdue" | "today";
const VIEW_KEY = "nebula_organizer_view";
const VIEWS: { value: View; label: string }[] = [
  { value: "kanban", label: "Kanban" },
  { value: "eisenhower", label: "Eisenhower" },
  { value: "finance", label: "Finanças" },
];

function isTyping(el: EventTarget | null): boolean {
  const n = el as HTMLElement | null;
  return !!n && (n.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(n.tagName));
}

function OrganizerPage() {
  const org = useOrganizer();
  const {
    tasks,
    columns,
    categories,
    notes,
    team,
    setTasks,
    setColumns,
    setCategories,
    setNotes,
    setTeam,
  } = org;
  const [today] = useState(() => localISODate());
  const [view, setView] = useState<View>("kanban");
  const [filter, setFilter] = useState<TaskFilter>(EMPTY_FILTER);
  const [due, setDue] = useState<DueFilter>("all");
  const [draft, setDraft] = useState<TaskDraft | null>(null);
  const [teamOpen, setTeamOpen] = useState(false);
  const [dragId, setDragId] = useState<string | null>(null);
  const [completing, setCompleting] = useState<Set<string>>(new Set());
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const saved = localStorage.getItem(VIEW_KEY) as View | null;
    if (saved && VIEWS.some((v) => v.value === saved)) setView(saved);
  }, []);
  const changeView = (v: View) => {
    setView(v);
    try {
      localStorage.setItem(VIEW_KEY, v);
    } catch {
      /* ignore */
    }
  };

  // Trocar de projeto limpa filtros que podem não existir no outro quadro.
  useEffect(() => {
    setFilter(EMPTY_FILTER);
    setDue("all");
  }, [org.projectId]);

  const doneCol = resolveDoneColumn(columns);
  const firstOpenCol = columns.find((c) => c.id !== doneCol)?.id ?? columns[0]?.id ?? "todo";
  const stats = useMemo(() => boardStats(tasks, doneCol, today), [tasks, doneCol, today]);
  const filtered = isFilterActive(filter) || due !== "all";
  const visible = useCallback(
    (t: Task) => {
      if (!matchesFilter(t, filter)) return false;
      if (due === "all") return true;
      return dueStatus(t.date, today, t.column === doneCol) === due;
    },
    [filter, due, today, doneCol],
  );
  const usedCategories = useMemo(
    () => Array.from(new Set([...categories, ...tasks.map((t) => t.category)])).filter(Boolean),
    [categories, tasks],
  );

  // Atalhos: N cria tarefa, / busca.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        isTyping(e.target) ||
        document.querySelector("[role=dialog]")
      )
        return;
      if (e.key === "n" || e.key === "N") {
        e.preventDefault();
        setDraft(emptyDraft(firstOpenCol, today));
      }
      if (e.key === "/" && view !== "finance") {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [firstOpenCol, today, view]);

  const registerCategory = (cat: string) => {
    if (cat && !categories.includes(cat)) setCategories((prev) => [...prev, cat]);
  };

  // --- tarefas ---
  const saveDraft = (d: TaskDraft) => {
    const id = d.id;
    if (!id) return;
    registerCategory(d.category);
    setTasks((prev) => {
      const before = prev.find((t) => t.id === id);
      const updated = prev.map((t) => (t.id === id ? { ...t, ...d, id } : t));
      // mudou de coluna pelo formulário: vai para o fim da coluna nova
      return before && before.column !== d.column
        ? placeTask(updated, id, d.column, null)
        : updated;
    });
    toast.success("Tarefa atualizada");
    setDraft(null);
  };

  const addTask = (task: Task) =>
    setTasks((prev) => {
      const next = [...prev, task];
      return placeTask(next, task.id, task.column, null);
    });

  const createFromDraft = (d: TaskDraft) => {
    if (d.id) return saveDraft(d);
    registerCategory(d.category);
    addTask({ ...d, id: newId("task") } as Task);
    toast.success("Tarefa criada");
    setDraft(null);
  };

  const quickAdd = (col: string, title: string) =>
    addTask({ ...emptyDraft(col, ""), title, id: newId("task") } as Task);

  const removeTask = (t: Task) => {
    const index = tasks.findIndex((x) => x.id === t.id);
    setTasks((prev) => prev.filter((x) => x.id !== t.id));
    setDraft(null);
    toast("Tarefa excluída", {
      action: {
        label: "Desfazer",
        onClick: () =>
          setTasks((prev) =>
            prev.some((x) => x.id === t.id)
              ? prev
              : [...prev.slice(0, index), t, ...prev.slice(index)],
          ),
      },
    });
  };

  const moveTo = (t: Task, col: string) => {
    if (col === doneCol && t.column !== doneCol) return toggleDone(t);
    setTasks((prev) => placeTask(prev, t.id, col, null));
  };

  const toggleDone = (t: Task) => {
    if (t.column === doneCol) {
      setTasks((prev) => placeTask(prev, t.id, firstOpenCol, null));
      return;
    }
    setCompleting((s) => new Set(s).add(t.id));
    window.setTimeout(() => {
      setCompleting((s) => {
        const n = new Set(s);
        n.delete(t.id);
        return n;
      });
      setTasks((prev) => placeTask(prev, t.id, doneCol, null));
      toast.success("Tarefa concluída", {
        action: {
          label: "Desfazer",
          onClick: () => setTasks((prev) => placeTask(prev, t.id, t.column, null)),
        },
      });
    }, 320);
  };

  const onDragStart = (e: DragEvent, id: string) => {
    e.dataTransfer.setData("text/plain", id);
    e.dataTransfer.effectAllowed = "move";
    setDragId(id);
  };
  const onDragEnd = () => setDragId(null);
  const dropTask = (id: string, col: string, beforeId: string | null) => {
    setTasks((prev) => placeTask(prev, id, col, beforeId));
    setDragId(null);
  };
  const dropQuadrant = (id: string, q: Quadrant) => {
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, ...quadrantFlags(q) } : t)));
    setDragId(null);
  };

  // --- colunas ---
  const renameColumn = (id: string, title: string) =>
    setColumns((prev) => prev.map((c) => (c.id === id ? { ...c, title } : c)));
  const recolorColumn = (id: string, color: ColumnColor) =>
    setColumns((prev) => prev.map((c) => (c.id === id ? { ...c, color } : c)));
  const shiftColumn = (id: string, dir: -1 | 1) =>
    setColumns((prev) => {
      const i = prev.findIndex((c) => c.id === id),
        j = i + dir;
      if (i < 0 || j < 0 || j >= prev.length) return prev;
      const next = [...prev];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });
  const addColumn = (title: string) =>
    setColumns((prev) => [...prev, { id: newId("col"), title, color: "cyan" }]);
  const deleteColumn = (id: string) => {
    const col = columns.find((c) => c.id === id);
    const rest = columns.filter((c) => c.id !== id);
    if (!col || !rest.length) return;
    const index = columns.indexOf(col);
    const fallback = rest[0];
    const moved = tasks.filter((t) => t.column === id).map((t) => t.id);
    setColumns(rest);
    if (moved.length)
      setTasks((prev) => prev.map((t) => (t.column === id ? { ...t, column: fallback.id } : t)));
    toast(`Coluna “${col.title}” excluída`, {
      description: moved.length
        ? `${moved.length} ${moved.length === 1 ? "tarefa foi" : "tarefas foram"} para “${fallback.title}”.`
        : undefined,
      action: {
        label: "Desfazer",
        onClick: () => {
          setColumns((prev) =>
            prev.some((c) => c.id === id)
              ? prev
              : [...prev.slice(0, index), col, ...prev.slice(index)],
          );
          if (moved.length)
            setTasks((prev) => prev.map((t) => (moved.includes(t.id) ? { ...t, column: id } : t)));
        },
      },
    });
  };

  // --- notas ---
  const addNote = (content: string, color: NoteColor) =>
    setNotes((prev) => [{ id: newId("note"), content, color, date: today }, ...prev]);
  const changeNote = (id: string, content: string) =>
    setNotes((prev) => prev.map((n) => (n.id === id ? { ...n, content } : n)));
  const deleteNote = (n: Note) => {
    const index = notes.findIndex((x) => x.id === n.id);
    setNotes((prev) => prev.filter((x) => x.id !== n.id));
    toast("Nota excluída", {
      action: {
        label: "Desfazer",
        onClick: () =>
          setNotes((prev) =>
            prev.some((x) => x.id === n.id)
              ? prev
              : [...prev.slice(0, index), n, ...prev.slice(index)],
          ),
      },
    });
  };

  // --- projetos e equipe ---
  const createProject = (name: string) => {
    const p = { id: newId("proj"), name, color: "purple" };
    org.saveProjects([...org.projects, p]);
    org.setProjectId(p.id);
    toast.success(`Projeto “${name}” criado`);
  };
  const deleteProject = (id: string) => {
    const rest = org.projects.filter((p) => p.id !== id);
    if (!rest.length) return;
    org.saveProjects(rest);
    if (org.projectId === id) org.setProjectId(rest[0].id);
  };
  const addMember = (label: string) => {
    if (team.some((m) => m.email.toLowerCase() === label.toLowerCase()))
      return toast.error("Essa pessoa já está na equipe");
    setTeam((prev) => [...prev, { id: newId("member"), email: label, role: "member" }]);
  };
  const removeMember = (id: string) => {
    setTeam((prev) => prev.filter((m) => m.id !== id));
    setTasks((prev) => prev.map((t) => (t.assignee === id ? { ...t, assignee: undefined } : t)));
  };

  const clearFilters = () => {
    setFilter(EMPTY_FILTER);
    setDue("all");
  };
  const boardProps = {
    tasks,
    visible,
    columns,
    doneCol,
    today,
    team,
    dragId,
    completing,
    onDragStart,
    onDragEnd,
    onOpen: (t: Task) => setDraft({ ...t }),
    onToggleDone: toggleDone,
    onMoveTo: moveTo,
    onDelete: removeTask,
  };

  return (
    <div className="org space-y-6 pb-16">
      <PageHeader
        icon={Trello}
        eyebrow="Workspace pessoal"
        title="Quadro de Operações"
        subtitle="Tarefas, prioridades e finanças da sua operação em um só lugar."
        actions={
          <>
            <ProjectSwitcher
              projects={org.projects}
              activeId={org.projectId}
              onSelect={org.setProjectId}
              onCreate={createProject}
              onDelete={deleteProject}
            />
            <TeamButton team={team} onOpen={() => setTeamOpen(true)} />
            <button
              type="button"
              onClick={() => setDraft(emptyDraft(firstOpenCol, today))}
              className="org-primary-btn"
              title="Nova tarefa (N)"
            >
              <Plus className="h-4 w-4" /> Nova tarefa <kbd className="org-kbd">N</kbd>
            </button>
          </>
        }
      />

      {view !== "finance" && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="nb-tile nb-tile-accent">
            <p className="nb-eyebrow flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5" /> Progresso do quadro
            </p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{stats.rate}%</p>
            <div className="org-progress mt-2" aria-hidden>
              <span style={{ width: `${stats.rate}%` }} />
            </div>
            <p className="mt-1.5 text-xs text-muted-foreground">
              {stats.done} de {stats.total}{" "}
              {stats.total === 1 ? "tarefa concluída" : "tarefas concluídas"}
            </p>
          </div>
          <StatTile
            icon={Flame}
            label="Prioridade alta"
            value={stats.highPending}
            hint={stats.highPending ? "em aberto" : "Nenhuma pendente"}
            tone="var(--org-high)"
            active={filter.priority === "alta"}
            onClick={() =>
              setFilter((f) => ({ ...f, priority: f.priority === "alta" ? "all" : "alta" }))
            }
          />
          <StatTile
            icon={AlertTriangle}
            label="Atrasadas"
            value={stats.overdue}
            hint={stats.overdue ? "passaram do prazo" : "Tudo em dia"}
            tone="var(--org-high)"
            active={due === "overdue"}
            onClick={() => setDue((d) => (d === "overdue" ? "all" : "overdue"))}
          />
          <StatTile
            icon={CalendarClock}
            label="Vencem hoje"
            value={stats.dueToday}
            hint={stats.dueToday ? "para entregar hoje" : "Nada para hoje"}
            tone="var(--org-mid)"
            active={due === "today"}
            onClick={() => setDue((d) => (d === "today" ? "all" : "today"))}
          />
        </div>
      )}

      <div className="org-toolbar">
        <PeriodPill options={VIEWS} value={view} onChange={changeView} label="Visualização" />
        {view !== "finance" && (
          <div className="org-filters flex min-w-0 flex-1 flex-wrap items-center justify-end gap-2">
            <label className="org-search">
              <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
              <input
                ref={searchRef}
                value={filter.query}
                onChange={(e) => setFilter((f) => ({ ...f, query: e.target.value }))}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    setFilter((f) => ({ ...f, query: "" }));
                    e.currentTarget.blur();
                  }
                }}
                placeholder="Buscar tarefas"
                aria-label="Buscar tarefas"
              />
              <kbd className="org-kbd">/</kbd>
            </label>
            <select
              className="nb-select"
              value={filter.priority}
              onChange={(e) =>
                setFilter((f) => ({ ...f, priority: e.target.value as TaskFilter["priority"] }))
              }
              aria-label="Filtrar por prioridade"
            >
              <option value="all">Toda prioridade</option>
              {(["alta", "media", "baixa"] as const).map((p) => (
                <option key={p} value={p}>
                  {PRIORITY_LABEL[p]}
                </option>
              ))}
            </select>
            <select
              className="nb-select"
              value={filter.category}
              onChange={(e) => setFilter((f) => ({ ...f, category: e.target.value }))}
              aria-label="Filtrar por categoria"
            >
              <option value="all">Toda categoria</option>
              {usedCategories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            {team.length > 0 && (
              <select
                className="nb-select"
                value={filter.assignee}
                onChange={(e) => setFilter((f) => ({ ...f, assignee: e.target.value }))}
                aria-label="Filtrar por responsável"
              >
                <option value="all">Qualquer responsável</option>
                <option value="none">Você</option>
                {team.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.email}
                  </option>
                ))}
              </select>
            )}
            {filtered && (
              <button type="button" onClick={clearFilters} className="org-ghost-btn">
                <X className="h-3.5 w-3.5" /> Limpar
              </button>
            )}
          </div>
        )}
      </div>

      <div key={view} className="org-view">
        {view === "finance" ? (
          <FinanceView activeProjectId={org.projectId} />
        ) : !org.ready ? (
          <BoardSkeleton />
        ) : view === "eisenhower" ? (
          <EisenhowerView {...boardProps} onDropQuadrant={dropQuadrant} />
        ) : (
          <KanbanBoard
            {...boardProps}
            filtered={filtered}
            onDropTask={dropTask}
            onQuickAdd={quickAdd}
            onRenameColumn={renameColumn}
            onRecolorColumn={recolorColumn}
            onShiftColumn={shiftColumn}
            onDeleteColumn={deleteColumn}
            onAddColumn={addColumn}
          />
        )}
      </div>

      {view !== "finance" && (
        <NotesWall notes={notes} onAdd={addNote} onChange={changeNote} onDelete={deleteNote} />
      )}

      <TaskDialog
        open={!!draft}
        draft={draft}
        columns={columns}
        categories={usedCategories}
        team={team}
        onClose={() => setDraft(null)}
        onSave={createFromDraft}
        onDelete={(id) => {
          const t = tasks.find((x) => x.id === id);
          if (t) removeTask(t);
        }}
      />
      <TeamDialog
        open={teamOpen}
        onClose={() => setTeamOpen(false)}
        team={team}
        onAdd={addMember}
        onRemove={removeMember}
      />
    </div>
  );
}

function StatTile({
  icon: Icon,
  label,
  value,
  hint,
  tone,
  active,
  onClick,
}: {
  icon: typeof Flame;
  label: string;
  value: number;
  hint: string;
  tone: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className="nb-tile org-stat text-left"
      data-hot={value > 0 || undefined}
      style={{ ["--tone" as string]: tone }}
      title={active ? "Remover filtro" : "Filtrar o quadro"}
    >
      <p className="nb-eyebrow flex items-center gap-1.5">
        <Icon className="h-3.5 w-3.5" /> {label}
      </p>
      <p className="org-stat-value mt-1 text-2xl font-semibold tabular-nums">{value}</p>
      <p className="mt-1.5 text-xs text-muted-foreground">{hint}</p>
    </button>
  );
}

function BoardSkeleton() {
  return (
    <div className="org-board" style={{ ["--cols" as string]: 3 }} aria-hidden>
      {[3, 2, 1].map((n, i) => (
        <div key={i} className="org-col">
          <div className="h-5 w-28 animate-pulse rounded bg-foreground/10" />
          {Array.from({ length: n }).map((_, j) => (
            <div key={j} className="h-20 animate-pulse rounded-xl bg-foreground/[0.06]" />
          ))}
        </div>
      ))}
    </div>
  );
}
