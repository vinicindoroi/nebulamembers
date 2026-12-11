import { useState, type DragEvent } from "react";
import {
  quadrantOf,
  type Column,
  type Quadrant,
  type Task,
  type TeamMember,
} from "@/lib/organizer";
import { TaskCard } from "./TaskCard";

const QUADRANTS: { id: Quadrant; title: string; hint: string; tone: string }[] = [
  {
    id: "q1",
    title: "Fazer agora",
    hint: "Urgente e importante: gargalos e decisões imediatas.",
    tone: "oklch(0.68 0.19 25)",
  },
  {
    id: "q2",
    title: "Agendar",
    hint: "Importante, sem urgência: estratégia, copy, modelagem.",
    tone: "oklch(0.8 0.15 75)",
  },
  {
    id: "q3",
    title: "Delegar",
    hint: "Urgente, pouco importante: delegue ou automatize.",
    tone: "var(--primary)",
  },
  {
    id: "q4",
    title: "Eliminar",
    hint: "Nem urgente nem importante: considere cortar.",
    tone: "oklch(0.7 0 0)",
  },
];

type Props = {
  tasks: Task[];
  visible: (t: Task) => boolean;
  columns: Column[];
  doneCol: string;
  today: string;
  team: TeamMember[];
  dragId: string | null;
  completing: Set<string>;
  onDragStart: (e: DragEvent, id: string) => void;
  onDragEnd: () => void;
  onDropQuadrant: (id: string, q: Quadrant) => void;
  onOpen: (t: Task) => void;
  onToggleDone: (t: Task) => void;
  onMoveTo: (t: Task, col: string) => void;
  onDelete: (t: Task) => void;
};

export function EisenhowerView(p: Props) {
  const [over, setOver] = useState<Quadrant | null>(null);
  const open = p.tasks.filter((t) => t.column !== p.doneCol);
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {QUADRANTS.map((q, i) => {
        const all = open.filter((t) => quadrantOf(t) === q.id);
        const shown = all.filter(p.visible);
        return (
          <section
            key={q.id}
            className="org-col org-quad"
            data-over={over === q.id || undefined}
            data-dragging={p.dragId ? true : undefined}
            style={{ ["--col" as string]: q.tone }}
            onDragOver={(e) => {
              if (!p.dragId) return;
              e.preventDefault();
              if (over !== q.id) setOver(q.id);
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(null);
            }}
            onDrop={(e) => {
              e.preventDefault();
              const id = p.dragId ?? e.dataTransfer.getData("text/plain");
              if (id) p.onDropQuadrant(id, q.id);
              setOver(null);
            }}
            aria-label={q.title}
          >
            <header className="org-col-head">
              <span className="org-col-dot" aria-hidden />
              <span className="text-sm font-semibold">
                Q{i + 1} · {q.title}
              </span>
              <span className="org-count">{all.length}</span>
            </header>
            <p className="-mt-1 px-1 text-xs text-muted-foreground">{q.hint}</p>
            <div className="org-col-list max-h-[22rem]">
              {shown.map((t) => (
                <TaskCard
                  key={t.id}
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
                    setOver(null);
                    p.onDragEnd();
                  }}
                />
              ))}
              {shown.length === 0 && (
                <p className="org-col-empty">
                  {all.length ? "Nenhuma tarefa com esses filtros" : "Arraste uma tarefa para cá"}
                </p>
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}
