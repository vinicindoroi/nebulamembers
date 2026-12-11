import { useRef, useState, type DragEvent, type FormEvent } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  MoreHorizontal,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  COLUMN_COLORS,
  type Column,
  type ColumnColor,
  type Task,
  type TeamMember,
} from "@/lib/organizer";
import { COLUMN_COLOR_NAME, COLUMN_TONE, TaskCard } from "./TaskCard";

export type DropTarget = { col: string; beforeId: string | null } | null;

type Props = {
  columns: Column[];
  tasks: Task[];
  visible: (t: Task) => boolean;
  filtered: boolean;
  doneCol: string;
  today: string;
  team: TeamMember[];
  dragId: string | null;
  completing: Set<string>;
  onDragStart: (e: DragEvent, id: string) => void;
  onDragEnd: () => void;
  onDropTask: (id: string, col: string, beforeId: string | null) => void;
  onOpen: (t: Task) => void;
  onToggleDone: (t: Task) => void;
  onMoveTo: (t: Task, col: string) => void;
  onDelete: (t: Task) => void;
  onQuickAdd: (col: string, title: string) => void;
  onRenameColumn: (id: string, title: string) => void;
  onRecolorColumn: (id: string, color: ColumnColor) => void;
  onShiftColumn: (id: string, dir: -1 | 1) => void;
  onDeleteColumn: (id: string) => void;
  onAddColumn: (title: string) => void;
};

export function KanbanBoard(p: Props) {
  const [target, setTarget] = useState<DropTarget>(null);

  const overColumn = (e: DragEvent<HTMLElement>, col: string) => {
    if (!p.dragId) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    const cards = Array.from(e.currentTarget.querySelectorAll<HTMLElement>("[data-task-id]"));
    let beforeId: string | null = null;
    for (const el of cards) {
      const r = el.getBoundingClientRect();
      if (e.clientY < r.top + r.height / 2) {
        beforeId = el.dataset.taskId ?? null;
        break;
      }
    }
    if (beforeId === p.dragId) beforeId = null;
    if (target?.col !== col || target.beforeId !== beforeId) setTarget({ col, beforeId });
  };

  const drop = (e: DragEvent, col: string) => {
    e.preventDefault();
    const id = p.dragId ?? e.dataTransfer.getData("text/plain");
    if (id) p.onDropTask(id, col, target?.col === col ? target.beforeId : null);
    setTarget(null);
  };

  return (
    <div className="org-board no-scrollbar" style={{ ["--cols" as string]: p.columns.length + 1 }}>
      {p.columns.map((col, idx) => {
        const colTasks = p.tasks.filter((t) => t.column === col.id);
        const shown = colTasks.filter(p.visible);
        const isTarget = target?.col === col.id;
        return (
          <section
            key={col.id}
            className="org-col"
            data-over={isTarget || undefined}
            data-dragging={p.dragId ? true : undefined}
            style={{ ["--col" as string]: COLUMN_TONE[col.color] ?? COLUMN_TONE.cyan }}
            onDragOver={(e) => overColumn(e, col.id)}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setTarget(null);
            }}
            onDrop={(e) => drop(e, col.id)}
            aria-label={`Coluna ${col.title}`}
          >
            <ColumnHeader
              col={col}
              count={colTasks.length}
              shownCount={p.filtered ? shown.length : null}
              isFirst={idx === 0}
              isLast={idx === p.columns.length - 1}
              canDelete={p.columns.length > 1}
              onRename={(t) => p.onRenameColumn(col.id, t)}
              onRecolor={(c) => p.onRecolorColumn(col.id, c)}
              onShift={(d) => p.onShiftColumn(col.id, d)}
              onDelete={() => p.onDeleteColumn(col.id)}
            />
            <div className="org-col-list">
              {shown.map((t) => (
                <div key={t.id} className="contents">
                  {isTarget && target?.beforeId === t.id && <div className="org-drop-line" />}
                  <TaskCard
                    task={t}
                    columns={p.columns}
                    doneCol={p.doneCol}
                    today={p.today}
                    team={p.team}
                    dragging={p.dragId === t.id}
                    completing={p.completing.has(t.id)}
                    onOpen={p.onOpen}
                    onToggleDone={p.onToggleDone}
                    onMoveTo={p.onMoveTo}
                    onDelete={p.onDelete}
                    onDragStart={p.onDragStart}
                    onDragEnd={() => {
                      setTarget(null);
                      p.onDragEnd();
                    }}
                  />
                </div>
              ))}
              {isTarget && target?.beforeId === null && <div className="org-drop-line" />}
              {shown.length === 0 && !isTarget && (
                <p className="org-col-empty">
                  {p.filtered && colTasks.length
                    ? "Nenhuma tarefa com esses filtros"
                    : "Arraste tarefas para cá"}
                </p>
              )}
            </div>
            <QuickAdd onAdd={(title) => p.onQuickAdd(col.id, title)} />
          </section>
        );
      })}
      <NewColumn onAdd={p.onAddColumn} />
    </div>
  );
}

function ColumnHeader({
  col,
  count,
  shownCount,
  isFirst,
  isLast,
  canDelete,
  onRename,
  onRecolor,
  onShift,
  onDelete,
}: {
  col: Column;
  count: number;
  shownCount: number | null;
  isFirst: boolean;
  isLast: boolean;
  canDelete: boolean;
  onRename: (t: string) => void;
  onRecolor: (c: ColumnColor) => void;
  onShift: (d: -1 | 1) => void;
  onDelete: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(col.title);
  const save = () => {
    const t = title.trim();
    if (t && t !== col.title) onRename(t);
    else setTitle(col.title);
    setEditing(false);
  };
  return (
    <header className="org-col-head">
      <span className="org-col-dot" aria-hidden />
      {editing ? (
        <input
          autoFocus
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={save}
          onKeyDown={(e) => {
            if (e.key === "Enter") save();
            if (e.key === "Escape") {
              setTitle(col.title);
              setEditing(false);
            }
          }}
          className="org-col-input"
          aria-label="Nome da coluna"
          maxLength={40}
        />
      ) : (
        <button
          type="button"
          onDoubleClick={() => {
            setTitle(col.title);
            setEditing(true);
          }}
          className="min-w-0 truncate text-left text-sm font-semibold"
          title="Clique duas vezes para renomear"
        >
          {col.title}
        </button>
      )}
      <span className="org-count">
        {shownCount != null && shownCount !== count ? `${shownCount}/${count}` : count}
      </span>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className="org-icon-btn ml-auto"
            aria-label={`Opções da coluna ${col.title}`}
          >
            <MoreHorizontal className="h-4 w-4" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-52">
          <DropdownMenuItem
            onSelect={() => {
              setTitle(col.title);
              setEditing(true);
            }}
          >
            <Pencil className="mr-2 h-3.5 w-3.5" /> Renomear
          </DropdownMenuItem>
          <div className="flex flex-wrap gap-1.5 px-2 py-2" role="group" aria-label="Cor da coluna">
            {COLUMN_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => onRecolor(c)}
                className="org-swatch"
                data-active={c === col.color || undefined}
                style={{ ["--sw" as string]: COLUMN_TONE[c] }}
                aria-label={COLUMN_COLOR_NAME[c]}
                title={COLUMN_COLOR_NAME[c]}
              />
            ))}
          </div>
          <DropdownMenuSeparator />
          <DropdownMenuItem disabled={isFirst} onSelect={() => onShift(-1)}>
            <ArrowLeft className="mr-2 h-3.5 w-3.5" /> Mover para a esquerda
          </DropdownMenuItem>
          <DropdownMenuItem disabled={isLast} onSelect={() => onShift(1)}>
            <ArrowRight className="mr-2 h-3.5 w-3.5" /> Mover para a direita
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            disabled={!canDelete}
            onSelect={onDelete}
            className="text-red-400 focus:text-red-300"
          >
            <Trash2 className="mr-2 h-3.5 w-3.5" /> Excluir coluna
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </header>
  );
}

function QuickAdd({ onAdd }: { onAdd: (title: string) => void }) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const ref = useRef<HTMLInputElement>(null);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const t = title.trim();
    if (!t) return;
    onAdd(t);
    setTitle("");
    ref.current?.focus();
  };
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="org-quick-btn">
        <Plus className="h-3.5 w-3.5" /> Adicionar tarefa
      </button>
    );
  }
  return (
    <form onSubmit={submit} className="org-quick-form">
      <input
        ref={ref}
        autoFocus
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            setTitle("");
            setOpen(false);
          }
        }}
        onBlur={() => {
          if (!title.trim()) setOpen(false);
        }}
        placeholder="Título da tarefa e Enter"
        aria-label="Título da nova tarefa"
        maxLength={140}
      />
      <button type="submit" className="org-icon-btn" aria-label="Adicionar">
        <Check className="h-4 w-4" />
      </button>
      <button
        type="button"
        className="org-icon-btn"
        aria-label="Cancelar"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => {
          setTitle("");
          setOpen(false);
        }}
      >
        <X className="h-4 w-4" />
      </button>
    </form>
  );
}

function NewColumn({ onAdd }: { onAdd: (title: string) => void }) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const t = title.trim();
    if (!t) return;
    onAdd(t);
    setTitle("");
    setOpen(false);
  };
  return (
    <div className="org-col org-col-new">
      {open ? (
        <form onSubmit={submit} className="org-quick-form">
          <input
            autoFocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") setOpen(false);
            }}
            onBlur={() => {
              if (!title.trim()) setOpen(false);
            }}
            placeholder="Nome da coluna"
            aria-label="Nome da nova coluna"
            maxLength={40}
          />
          <button type="submit" className="org-icon-btn" aria-label="Criar coluna">
            <Check className="h-4 w-4" />
          </button>
        </form>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="org-quick-btn h-full min-h-24 justify-center"
        >
          <Plus className="h-4 w-4" /> Nova coluna
        </button>
      )}
    </div>
  );
}
