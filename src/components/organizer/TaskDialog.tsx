import { useEffect, useState, type FormEvent } from "react";
import { ExternalLink, Link2, Plus, Trash2, X } from "lucide-react";
import { Modal } from "@/components/admin/Modal";
import { Button } from "@/components/ui/button";
import {
  newId,
  PRIORITY_LABEL,
  type Column,
  type Subtask,
  type Task,
  type TaskLink,
  type TaskPriority,
  type TeamMember,
} from "@/lib/organizer";
import { COLUMN_TONE } from "./TaskCard";

export type TaskDraft = Omit<Task, "id"> & { id?: string };

export function emptyDraft(column: string, today: string): TaskDraft {
  return {
    title: "",
    description: "",
    priority: "media",
    column,
    category: "Geral",
    date: today,
    subtasks: [],
    links: [],
    urgente: false,
    importante: true,
    assignee: undefined,
  };
}

function safeUrl(raw: string): string | null {
  const v = raw.trim();
  if (!v) return null;
  try {
    const u = new URL(/^https?:\/\//i.test(v) ? v : `https://${v}`);
    return u.protocol === "http:" || u.protocol === "https:" ? u.toString() : null;
  } catch {
    return null;
  }
}

type Props = {
  open: boolean;
  draft: TaskDraft | null;
  columns: Column[];
  categories: string[];
  team: TeamMember[];
  onClose: () => void;
  onSave: (d: TaskDraft) => void;
  onDelete?: (id: string) => void;
};

export function TaskDialog({
  open,
  draft,
  columns,
  categories,
  team,
  onClose,
  onSave,
  onDelete,
}: Props) {
  const [d, setD] = useState<TaskDraft | null>(draft);
  const [sub, setSub] = useState("");
  const [linkUrl, setLinkUrl] = useState("");
  const [linkTitle, setLinkTitle] = useState("");

  useEffect(() => {
    setD(draft);
    setSub("");
    setLinkUrl("");
    setLinkTitle("");
  }, [draft]);
  if (!d) return null;

  const set = <K extends keyof TaskDraft>(k: K, v: TaskDraft[K]) =>
    setD((prev) => (prev ? { ...prev, [k]: v } : prev));
  const subtasks = d.subtasks ?? [];
  const links = d.links ?? [];

  const addSub = () => {
    const t = sub.trim();
    if (!t) return;
    set("subtasks", [...subtasks, { id: newId("sub"), text: t, completed: false }]);
    setSub("");
  };
  const addLink = () => {
    const url = safeUrl(linkUrl);
    if (!url) return;
    const l: TaskLink = {
      id: newId("link"),
      url,
      title: linkTitle.trim() || new URL(url).hostname,
    };
    set("links", [...links, l]);
    setLinkUrl("");
    setLinkTitle("");
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!d.title.trim()) return;
    onSave({
      ...d,
      title: d.title.trim(),
      description: d.description.trim(),
      category: d.category.trim() || "Geral",
    });
  };

  const editing = !!d.id;
  return (
    <Modal
      open={open}
      onClose={onClose}
      kicker={editing ? "Editar tarefa" : "Nova tarefa"}
      title={editing ? d.title || "Tarefa" : "O que precisa ser feito?"}
      size="lg"
    >
      <form onSubmit={submit} className="org-form space-y-5">
        <label className="block space-y-1.5">
          <span className="org-label">Título</span>
          <input
            autoFocus
            value={d.title}
            onChange={(e) => set("title", e.target.value)}
            placeholder="Ex: Subir 3 criativos novos"
            maxLength={140}
            required
          />
        </label>
        <label className="block space-y-1.5">
          <span className="org-label">Descrição</span>
          <textarea
            value={d.description}
            onChange={(e) => set("description", e.target.value)}
            rows={3}
            placeholder="Contexto, passos ou critério de pronto"
          />
        </label>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <span className="org-label">Coluna</span>
            <div className="flex flex-wrap gap-1.5">
              {columns.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className="org-choice"
                  aria-pressed={d.column === c.id}
                  onClick={() => set("column", c.id)}
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ background: COLUMN_TONE[c.color] ?? COLUMN_TONE.cyan }}
                  />{" "}
                  {c.title}
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-1.5">
            <span className="org-label">Prioridade</span>
            <div className="flex gap-1.5">
              {(["alta", "media", "baixa"] as TaskPriority[]).map((pr) => (
                <button
                  key={pr}
                  type="button"
                  className="org-choice"
                  data-priority={pr}
                  aria-pressed={d.priority === pr}
                  onClick={() => set("priority", pr)}
                >
                  <span className="org-prio-dot" data-priority={pr} /> {PRIORITY_LABEL[pr]}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <label className="block space-y-1.5">
            <span className="org-label">Categoria</span>
            <input
              list="org-categories"
              value={d.category}
              onChange={(e) => set("category", e.target.value)}
              placeholder="Geral"
              maxLength={30}
            />
            <datalist id="org-categories">
              {categories.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </label>
          <label className="block space-y-1.5">
            <span className="org-label">Prazo</span>
            <input type="date" value={d.date} onChange={(e) => set("date", e.target.value)} />
          </label>
          <label className="block space-y-1.5">
            <span className="org-label">Responsável</span>
            <select
              value={d.assignee ?? ""}
              onChange={(e) => set("assignee", e.target.value || undefined)}
            >
              <option value="">Você</option>
              {team.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.email}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="space-y-1.5">
          <span className="org-label">Matriz de Eisenhower</span>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              className="org-choice"
              aria-pressed={!!d.urgente}
              onClick={() => set("urgente", !d.urgente)}
            >
              Urgente
            </button>
            <button
              type="button"
              className="org-choice"
              aria-pressed={d.importante !== false}
              onClick={() => set("importante", d.importante === false)}
            >
              Importante
            </button>
          </div>
        </div>

        <div className="space-y-2">
          <span className="org-label">
            Subtarefas{" "}
            {subtasks.length > 0 && (
              <span className="text-muted-foreground">
                · {subtasks.filter((s) => s.completed).length}/{subtasks.length}
              </span>
            )}
          </span>
          {subtasks.length > 0 && (
            <ul className="space-y-1">
              {subtasks.map((s: Subtask) => (
                <li key={s.id} className="org-row">
                  <input
                    type="checkbox"
                    checked={s.completed}
                    onChange={() =>
                      set(
                        "subtasks",
                        subtasks.map((x) =>
                          x.id === s.id ? { ...x, completed: !x.completed } : x,
                        ),
                      )
                    }
                    aria-label={s.text}
                  />
                  <input
                    className="org-row-input"
                    value={s.text}
                    onChange={(e) =>
                      set(
                        "subtasks",
                        subtasks.map((x) => (x.id === s.id ? { ...x, text: e.target.value } : x)),
                      )
                    }
                    aria-label="Texto da subtarefa"
                    data-done={s.completed || undefined}
                  />
                  <button
                    type="button"
                    className="org-icon-btn"
                    aria-label="Remover subtarefa"
                    onClick={() =>
                      set(
                        "subtasks",
                        subtasks.filter((x) => x.id !== s.id),
                      )
                    }
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="flex gap-2">
            <input
              value={sub}
              onChange={(e) => setSub(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addSub();
                }
              }}
              placeholder="Nova subtarefa e Enter"
              maxLength={140}
            />
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={addSub}
              aria-label="Adicionar subtarefa"
            >
              <Plus className="h-4 w-4" />
            </Button>
          </div>
        </div>

        <div className="space-y-2">
          <span className="org-label">Links</span>
          {links.length > 0 && (
            <ul className="space-y-1">
              {links.map((l) => (
                <li key={l.id} className="org-row">
                  <Link2 className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                  <a
                    href={l.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-w-0 flex-1 truncate text-sm hover:text-primary"
                  >
                    {l.title}
                  </a>
                  <ExternalLink className="h-3 w-3 shrink-0 text-muted-foreground" />
                  <button
                    type="button"
                    className="org-icon-btn"
                    aria-label="Remover link"
                    onClick={() =>
                      set(
                        "links",
                        links.filter((x) => x.id !== l.id),
                      )
                    }
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="grid gap-2 sm:grid-cols-[1fr_10rem_auto]">
            <input
              value={linkUrl}
              onChange={(e) => setLinkUrl(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addLink();
                }
              }}
              placeholder="https://..."
              inputMode="url"
            />
            <input
              value={linkTitle}
              onChange={(e) => setLinkTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addLink();
                }
              }}
              placeholder="Nome (opcional)"
              maxLength={60}
            />
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={addLink}
              disabled={!safeUrl(linkUrl)}
              aria-label="Adicionar link"
            >
              <Plus className="h-4 w-4" />
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
          {editing && onDelete && (
            <Button
              type="button"
              variant="ghost"
              className="text-red-400 hover:text-red-300"
              onClick={() => onDelete(d.id!)}
            >
              <Trash2 className="mr-1.5 h-4 w-4" /> Excluir
            </Button>
          )}
          <div className="ml-auto flex gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={!d.title.trim()}>
              {editing ? "Salvar alterações" : "Criar tarefa"}
            </Button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
