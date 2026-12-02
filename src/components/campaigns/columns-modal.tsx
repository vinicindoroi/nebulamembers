import { useState, useMemo, useEffect } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { GripVertical, X, Save, Trash2, Bookmark } from "lucide-react";
import { DndContext, closestCenter, PointerSensor, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { arrayMove, SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { COLUMN_CATALOG, COLUMN_GROUPS, BUILTIN_PRESETS } from "@/lib/campaigns/columns";
import { listColumnPresets, saveColumnPreset, deleteColumnPreset } from "@/lib/meta-campaigns.functions";

export function ColumnsModal(props: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  value: string[];
  onSave: (cols: string[]) => void;
}) {
  const { open, onOpenChange, value, onSave } = props;
  const [selected, setSelected] = useState<string[]>(value);
  const [query, setQuery] = useState("");
  const [presetName, setPresetName] = useState("");
  const qc = useQueryClient();
  const listFn = useServerFn(listColumnPresets);
  const saveFn = useServerFn(saveColumnPreset);
  const delFn = useServerFn(deleteColumnPreset);
  const { data: presets = [] } = useQuery({ queryKey: ["column-presets"], queryFn: () => listFn(), enabled: open });

  useEffect(() => { if (open) setSelected(value); }, [open, value]);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const match = (k: string) => {
      const c = COLUMN_CATALOG.find((x) => x.key === k);
      return c && (!q || c.label.toLowerCase().includes(q) || (c.shortLabel ?? "").toLowerCase().includes(q));
    };
    return COLUMN_GROUPS.map((g) => ({ label: g.label, keys: g.keys.filter(match) })).filter((g) => g.keys.length);
  }, [query]);

  const toggle = (key: string) => setSelected((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  const toggleGroup = (keys: string[]) => {
    const all = keys.every((k) => selected.includes(k));
    setSelected((prev) => (all ? prev.filter((k) => !keys.includes(k)) : [...prev, ...keys.filter((k) => !prev.includes(k))]));
  };

  const onDragEnd = (e: DragEndEvent) => {
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    const o = selected.indexOf(String(active.id));
    const n = selected.indexOf(String(over.id));
    if (o < 0 || n < 0) return;
    setSelected(arrayMove(selected, o, n));
  };

  const savePreset = async () => {
    const name = presetName.trim();
    if (!name || !selected.length) return;
    try {
      await saveFn({ data: { name, columns: selected } });
      setPresetName("");
      qc.invalidateQueries({ queryKey: ["column-presets"] });
      toast.success(`Predefinição "${name}" salva`);
    } catch (e) { toast.error(e instanceof Error ? e.message : "Falhou"); }
  };
  const removePreset = async (name: string) => {
    await delFn({ data: { name } });
    qc.invalidateQueries({ queryKey: ["column-presets"] });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-5xl">
        <DialogHeader>
          <DialogTitle>Personalize as colunas</DialogTitle>
          <DialogDescription>Escolha as métricas, arraste para ordenar e salve como predefinição.</DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap items-center gap-2">
          <Bookmark className="h-4 w-4 text-muted-foreground" />
          {BUILTIN_PRESETS.map((p) => (
            <Button key={p.name} size="sm" variant="outline" className="h-7 rounded-full" onClick={() => setSelected(p.columns)}>{p.name}</Button>
          ))}
          {presets.map((p) => (
            <span key={p.name} className="inline-flex items-center rounded-full border border-primary/50 bg-primary/10 text-xs">
              <button className="px-3 py-1" onClick={() => setSelected(p.columns)}>{p.name}</button>
              <button className="pr-2 text-muted-foreground hover:text-destructive" onClick={() => removePreset(p.name)} aria-label="Apagar predefinição"><Trash2 className="h-3 w-3" /></button>
            </span>
          ))}
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <Input placeholder="Buscar métrica..." value={query} onChange={(e) => setQuery(e.target.value)} className="mb-2" />
            <div className="h-[55vh] space-y-3 overflow-y-auto rounded-md border border-border p-2">
              {groups.map((g) => {
                const all = g.keys.every((k) => selected.includes(k));
                return (
                  <div key={g.label}>
                    <div className="sticky top-0 z-10 flex items-center justify-between bg-background px-2 py-1">
                      <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{g.label}</span>
                      <button className="text-xs text-primary hover:underline" onClick={() => toggleGroup(g.keys)}>{all ? "Desmarcar" : "Marcar"} todas</button>
                    </div>
                    {g.keys.map((k) => {
                      const c = COLUMN_CATALOG.find((x) => x.key === k)!;
                      return (
                        <label key={k} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm hover:bg-accent">
                          <Checkbox checked={selected.includes(k)} onCheckedChange={() => toggle(k)} />
                          {c.shortLabel ? <span><b className="font-medium">[{c.shortLabel}]</b> {c.label}</span> : c.label}
                        </label>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
          <div>
            <div className="mb-2 flex h-10 items-center justify-between text-xs text-muted-foreground">
              <span>{selected.length} colunas · arraste para reordenar</span>
              <button className="hover:text-destructive" onClick={() => setSelected([])}>Limpar</button>
            </div>
            <div className="h-[55vh] overflow-y-auto rounded-md border border-border p-2">
              <div className="mb-1 rounded bg-muted px-3 py-2 text-sm font-medium">Nome (fixo)</div>
              <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
                <SortableContext items={selected} strategy={verticalListSortingStrategy}>
                  {selected.length === 0 && <div className="p-3 text-sm text-muted-foreground">Nenhuma coluna selecionada.</div>}
                  {selected.map((key) => {
                    const c = COLUMN_CATALOG.find((x) => x.key === key);
                    if (!c) return null;
                    return <SortableRow key={key} id={key} label={c.label} onRemove={() => toggle(key)} />;
                  })}
                </SortableContext>
              </DndContext>
            </div>
          </div>
        </div>

        <DialogFooter className="flex-col gap-2 sm:flex-row sm:justify-between">
          <div className="flex gap-2">
            <Input placeholder="Nome da predefinição" value={presetName} onChange={(e) => setPresetName(e.target.value)} className="h-9 w-56" />
            <Button variant="outline" onClick={savePreset} disabled={!presetName.trim() || !selected.length}><Save className="mr-1 h-4 w-4" />Salvar predefinição</Button>
          </div>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancelar</Button>
            <Button onClick={() => { onSave(selected); onOpenChange(false); }}>Aplicar</Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function SortableRow({ id, label, onRemove }: { id: string; label: string; onRemove: () => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.6 : 1 }}
      className="mb-1 flex items-center gap-2 rounded border border-border bg-card px-2 py-1.5"
    >
      <button className="cursor-grab text-muted-foreground" {...attributes} {...listeners} aria-label="Arrastar">
        <GripVertical className="h-4 w-4" />
      </button>
      <span className="flex-1 text-sm">{label}</span>
      <button onClick={onRemove} className="text-muted-foreground hover:text-destructive" aria-label="Remover">
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
