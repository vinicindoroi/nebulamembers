import { useCallback, useEffect, useRef, useState } from "react";
import {
  DEFAULT_CATEGORIES,
  DEFAULT_COLUMNS,
  DEFAULT_PROJECTS,
  loadProjectList,
  saveProjectList,
  type Column,
  type Note,
  type Project,
  type Task,
  type TeamMember,
} from "@/lib/organizer";

const PROJECTS_KEY = "nebula_kanban_projects";
const ACTIVE_KEY = "nebula_kanban_active_project";

type Board = {
  tasks: Task[];
  columns: Column[];
  categories: string[];
  notes: Note[];
  team: TeamMember[];
};
const EMPTY_BOARD: Board = {
  tasks: [],
  columns: DEFAULT_COLUMNS,
  categories: DEFAULT_CATEGORIES,
  notes: [],
  team: [],
};

const KEYS: Record<keyof Board, string> = {
  tasks: "nebula_kanban_tasks",
  columns: "nebula_kanban_columns",
  categories: "nebula_kanban_categories",
  notes: "nebula_organizer_sticky_notes",
  team: "nebula_team_members",
};

function loadBoard(projectId: string): Board {
  const columns = loadProjectList<Column>(KEYS.columns, projectId, DEFAULT_COLUMNS);
  return {
    tasks: loadProjectList<Task>(KEYS.tasks, projectId, []),
    columns: columns.length ? columns : DEFAULT_COLUMNS,
    categories: loadProjectList<string>(KEYS.categories, projectId, DEFAULT_CATEGORIES),
    notes: loadProjectList<Note>(KEYS.notes, projectId, []),
    // Avatares antigos vinham de um serviço externo; o quadro agora mostra iniciais.
    team: loadProjectList<TeamMember>(KEYS.team, projectId, []).filter((m) => m.role !== "owner"),
  };
}

/**
 * Estado do quadro por projeto, lido do localStorage só depois de montar
 * (o HTML do servidor e o primeiro render do cliente ficam iguais).
 */
export function useOrganizer() {
  const [ready, setReady] = useState(false);
  const [projects, setProjects] = useState<Project[]>(DEFAULT_PROJECTS);
  const [projectId, setProjectId] = useState("default");
  const [board, setBoard] = useState<Board>(EMPTY_BOARD);
  const loadedFor = useRef<string | null>(null);

  useEffect(() => {
    let list = DEFAULT_PROJECTS;
    try {
      const parsed = JSON.parse(localStorage.getItem(PROJECTS_KEY) ?? "null");
      if (Array.isArray(parsed) && parsed.length) list = parsed;
    } catch {
      /* usa o padrão */
    }
    const saved = localStorage.getItem(ACTIVE_KEY);
    setProjects(list);
    setProjectId(saved && list.some((p) => p.id === saved) ? saved : list[0].id);
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(ACTIVE_KEY, projectId);
    } catch {
      /* ignore */
    }
    setBoard(loadBoard(projectId));
    loadedFor.current = projectId;
  }, [ready, projectId]);

  const update = useCallback(
    <K extends keyof Board>(key: K, next: Board[K] | ((prev: Board[K]) => Board[K])) => {
      setBoard((prev) => {
        const value =
          typeof next === "function" ? (next as (p: Board[K]) => Board[K])(prev[key]) : next;
        if (loadedFor.current) saveProjectList(KEYS[key], loadedFor.current, value as unknown[]);
        return { ...prev, [key]: value };
      });
    },
    [],
  );

  const saveProjects = useCallback((next: Project[]) => {
    setProjects(next);
    try {
      localStorage.setItem(PROJECTS_KEY, JSON.stringify(next));
    } catch {
      /* ignore */
    }
  }, []);

  return {
    ready,
    projects,
    projectId,
    setProjectId,
    saveProjects,
    ...board,
    setTasks: (n: Task[] | ((p: Task[]) => Task[])) => update("tasks", n),
    setColumns: (n: Column[] | ((p: Column[]) => Column[])) => update("columns", n),
    setCategories: (n: string[] | ((p: string[]) => string[])) => update("categories", n),
    setNotes: (n: Note[] | ((p: Note[]) => Note[])) => update("notes", n),
    setTeam: (n: TeamMember[] | ((p: TeamMember[]) => TeamMember[])) => update("team", n),
  };
}
