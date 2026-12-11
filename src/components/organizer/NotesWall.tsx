import { useState, type FormEvent } from "react";
import { StickyNote, Trash2 } from "lucide-react";
import { SectionHead } from "@/components/dashboard/DashUI";
import { NOTE_COLORS, type Note, type NoteColor } from "@/lib/organizer";

const NOTE_TONE: Record<NoteColor, string> = {
  purple: "var(--primary)",
  blue: "oklch(0.7 0.14 250)",
  pink: "oklch(0.74 0.16 350)",
  amber: "oklch(0.8 0.15 75)",
};
const NOTE_NAME: Record<NoteColor, string> = {
  purple: "Marca",
  blue: "Azul",
  pink: "Rosa",
  amber: "Âmbar",
};
const PREVIEW = 8;

export function NotesWall({
  notes,
  onAdd,
  onChange,
  onDelete,
}: {
  notes: Note[];
  onAdd: (content: string, color: NoteColor) => void;
  onChange: (id: string, content: string) => void;
  onDelete: (n: Note) => void;
}) {
  const [text, setText] = useState("");
  const [color, setColor] = useState<NoteColor>("purple");
  const [all, setAll] = useState(false);
  const shown = all ? notes : notes.slice(0, PREVIEW);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    onAdd(text.trim(), color);
    setText("");
  };

  return (
    <section className="nb-panel space-y-4 p-5">
      <SectionHead
        icon={StickyNote}
        eyebrow="Rascunhos"
        title="Mural de notas"
        subtitle="Ideias, copies e lembretes rápidos. Clique no texto para editar."
        actions={
          <form onSubmit={submit} className="flex w-full min-w-0 items-center gap-2 sm:w-auto">
            <div className="flex shrink-0 gap-1" role="radiogroup" aria-label="Cor da nota">
              {NOTE_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  role="radio"
                  aria-checked={color === c}
                  onClick={() => setColor(c)}
                  className="org-swatch"
                  data-active={color === c || undefined}
                  style={{ ["--sw" as string]: NOTE_TONE[c] }}
                  aria-label={NOTE_NAME[c]}
                  title={NOTE_NAME[c]}
                />
              ))}
            </div>
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Anotar uma ideia…"
              className="org-input min-w-0 flex-1 sm:w-64"
              aria-label="Nova nota"
              maxLength={600}
            />
            <button type="submit" className="org-primary-btn shrink-0" disabled={!text.trim()}>
              Anotar
            </button>
          </form>
        }
      />

      {notes.length === 0 ? (
        <p className="org-col-empty py-8">
          Nenhuma nota ainda. Escreva uma ideia acima e aperte Enter.
        </p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {shown.map((n) => (
            <article
              key={n.id}
              className="org-note group"
              style={{ ["--note" as string]: NOTE_TONE[n.color] ?? NOTE_TONE.purple }}
            >
              <textarea
                value={n.content}
                onChange={(e) => onChange(n.id, e.target.value)}
                rows={4}
                aria-label="Texto da nota"
                className="org-note-text"
              />
              <footer className="flex items-center justify-between text-[11px] text-muted-foreground">
                <span>{n.date.split("-").reverse().join("/")}</span>
                <button
                  type="button"
                  onClick={() => onDelete(n)}
                  className="org-icon-btn opacity-60 group-hover:opacity-100"
                  aria-label="Excluir nota"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </footer>
            </article>
          ))}
        </div>
      )}
      {notes.length > PREVIEW && (
        <div className="flex justify-center">
          <button type="button" onClick={() => setAll(!all)} className="org-quick-btn w-auto px-4">
            {all ? "Mostrar menos" : `Ver todas as ${notes.length} notas`}
          </button>
        </div>
      )}
    </section>
  );
}
