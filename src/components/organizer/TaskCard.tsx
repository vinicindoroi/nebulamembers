import { memo, type DragEvent } from "react";
import {
  Check,
  CheckSquare,
  Link2,
  MoreHorizontal,
  Pencil,
  Trash2,
  ArrowRightLeft,
  CalendarDays,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  dueStatus,
  formatDue,
  initials,
  PRIORITY_LABEL,
  type Column,
  type ColumnColor,
  type Task,
  type TeamMember,
} from "@/lib/organizer";

export const COLUMN_TONE: Record<ColumnColor, string> = {
  red: "oklch(0.68 0.19 25)",
  amber: "oklch(0.8 0.15 75)",
  emerald: "oklch(0.76 0.15 163)",
  cyan: "oklch(0.8 0.12 205)",
  blue: "oklch(0.7 0.14 250)",
  purple: "oklch(0.7 0.15 295)",
  pink: "oklch(0.74 0.16 350)",
};
export const COLUMN_COLOR_NAME: Record<ColumnColor, string> = {
  red: "Vermelho",
  amber: "Âmbar",
  emerald: "Verde",
  cyan: "Ciano",
  blue: "Azul",
  purple: "Roxo",
  pink: "Rosa",
};

export function Avatar({
  label,
  size = 22,
  title,
}: {
  label: string;
  size?: number;
  title?: string;
}) {
  return (
    <span
      className="org-avatar"
      style={{ width: size, height: size, fontSize: size * 0.42 }}
      title={title ?? label}
      aria-label={title ?? label}
    >
      {initials(label)}
    </span>
  );
}

type Props = {
  task: Task;
  columns: Column[];
  doneCol: string;
  today: string;
  team: TeamMember[];
  dragging: boolean;
  completing: boolean;
  onOpen: (t: Task) => void;
  onToggleDone: (t: Task) => void;
  onMoveTo: (t: Task, col: string) => void;
  onDelete: (t: Task) => void;
  onDragStart: (e: DragEvent, id: string) => void;
  onDragEnd: () => void;
};

export const TaskCard = memo(function TaskCard({
  task,
  columns,
  doneCol,
  today,
  team,
  dragging,
  completing,
  onOpen,
  onToggleDone,
  onMoveTo,
  onDelete,
  onDragStart,
  onDragEnd,
}: Props) {
  const done = task.column === doneCol;
  const subtasks = task.subtasks ?? [];
  const subDone = subtasks.filter((s) => s.completed).length;
  const status = dueStatus(task.date, today, done);
  const member = task.assignee ? team.find((m) => m.id === task.assignee) : undefined;
  const links = task.links?.length ?? 0;

  return (
    <article
      data-task-id={task.id}
      draggable
      onDragStart={(e) => onDragStart(e, task.id)}
      onDragEnd={onDragEnd}
      onClick={() => onOpen(task)}
      onKeyDown={(e) => {
        if (e.key === "Enter" && e.target === e.currentTarget) onOpen(task);
      }}
      tabIndex={0}
      aria-label={`${task.title}${done ? " (concluída)" : ""}`}
      data-priority={task.priority}
      data-done={done || undefined}
      data-dragging={dragging || undefined}
      data-completing={completing || undefined}
      className="org-card group"
    >
      <div className="flex items-start gap-2.5">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleDone(task);
          }}
          className="org-check"
          aria-pressed={done}
          aria-label={done ? "Reabrir tarefa" : "Concluir tarefa"}
          title={done ? "Reabrir tarefa" : "Concluir tarefa"}
        >
          <Check className="h-3 w-3" strokeWidth={3} />
        </button>
        <div className="min-w-0 flex-1">
          <div className="mb-1 flex items-center gap-1.5 text-[11px] text-muted-foreground">
            <span className="truncate font-medium">{task.category}</span>
            {!done && (
              <span className="org-prio" data-priority={task.priority}>
                {PRIORITY_LABEL[task.priority] ?? task.priority}
              </span>
            )}
          </div>
          <h4 className="org-card-title">{task.title}</h4>
          {task.description && (
            <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
              {task.description}
            </p>
          )}
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              onClick={(e) => e.stopPropagation()}
              className="org-card-menu"
              aria-label={`Ações da tarefa ${task.title}`}
            >
              <MoreHorizontal className="h-4 w-4" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48" onClick={(e) => e.stopPropagation()}>
            <DropdownMenuItem onSelect={() => onOpen(task)}>
              <Pencil className="mr-2 h-3.5 w-3.5" /> Abrir e editar
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuLabel className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
              <ArrowRightLeft className="h-3 w-3" /> Mover para
            </DropdownMenuLabel>
            {columns.map((c) => (
              <DropdownMenuItem
                key={c.id}
                disabled={c.id === task.column}
                onSelect={() => onMoveTo(task, c.id)}
              >
                <span
                  className="mr-2 h-2 w-2 rounded-full"
                  style={{ background: COLUMN_TONE[c.color] ?? COLUMN_TONE.cyan }}
                />
                {c.title}
              </DropdownMenuItem>
            ))}
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onSelect={() => onDelete(task)}
              className="text-red-400 focus:text-red-300"
            >
              <Trash2 className="mr-2 h-3.5 w-3.5" /> Excluir
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {(status || subtasks.length > 0 || links > 0 || member) && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5 pl-[1.9rem]">
          {status && (
            <span className="org-chip" data-due={status}>
              <CalendarDays className="h-3 w-3" /> {formatDue(task.date, status)}
            </span>
          )}
          {subtasks.length > 0 && (
            <span
              className="org-chip"
              data-complete={subDone === subtasks.length || undefined}
              title="Subtarefas"
            >
              <CheckSquare className="h-3 w-3" /> {subDone}/{subtasks.length}
            </span>
          )}
          {links > 0 && (
            <span className="org-chip" title="Links">
              <Link2 className="h-3 w-3" /> {links}
            </span>
          )}
          {member && (
            <span className="ml-auto">
              <Avatar label={member.email} size={20} />
            </span>
          )}
        </div>
      )}
      {subtasks.length > 0 && !done && (
        <div className="org-progress mt-2.5 ml-[1.9rem]" aria-hidden>
          <span style={{ width: `${Math.round((subDone / subtasks.length) * 100)}%` }} />
        </div>
      )}
    </article>
  );
});
