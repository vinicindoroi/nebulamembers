import { useState, type FormEvent } from "react";
import { Check, ChevronDown, FolderKanban, Plus, Trash2, UserPlus, Users, X } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Modal } from "@/components/admin/Modal";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import type { Project, TeamMember } from "@/lib/organizer";
import { Avatar } from "./TaskCard";

export function ProjectSwitcher({
  projects,
  activeId,
  onSelect,
  onCreate,
  onDelete,
}: {
  projects: Project[];
  activeId: string;
  onSelect: (id: string) => void;
  onCreate: (name: string) => void;
  onDelete: (id: string) => void;
}) {
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const active = projects.find((p) => p.id === activeId);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onCreate(name.trim());
    setName("");
    setCreating(false);
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button type="button" className="org-ghost-btn max-w-[15rem]">
            <FolderKanban className="h-4 w-4 shrink-0 text-primary" />
            <span className="truncate">{active?.name ?? "Projeto"}</span>
            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          <DropdownMenuLabel className="text-[11px] font-medium text-muted-foreground">
            Projetos
          </DropdownMenuLabel>
          {projects.map((p) => (
            <DropdownMenuItem key={p.id} onSelect={() => onSelect(p.id)}>
              <span className="min-w-0 flex-1 truncate">{p.name}</span>
              {p.id === activeId && <Check className="ml-2 h-3.5 w-3.5 text-primary" />}
            </DropdownMenuItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => setCreating(true)}>
            <Plus className="mr-2 h-3.5 w-3.5" /> Novo projeto
          </DropdownMenuItem>
          {projects.length > 1 && (
            <DropdownMenuItem
              onSelect={() => setConfirmDelete(true)}
              className="text-red-400 focus:text-red-300"
            >
              <Trash2 className="mr-2 h-3.5 w-3.5" /> Excluir “{active?.name}”
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <Modal
        open={creating}
        onClose={() => setCreating(false)}
        kicker="Organização"
        title="Novo projeto"
        size="sm"
        description="Cada projeto tem seu próprio quadro, notas, equipe e finanças."
      >
        <form onSubmit={submit} className="org-form space-y-4">
          <input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ex: Lançamento de janeiro"
            maxLength={40}
            aria-label="Nome do projeto"
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setCreating(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={!name.trim()}>
              Criar projeto
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={confirmDelete}
        onCancel={() => setConfirmDelete(false)}
        title={`Excluir o projeto “${active?.name ?? ""}”?`}
        description="O projeto some da lista. As tarefas dele continuam salvas neste navegador, mas não ficam mais acessíveis."
        confirmLabel="Excluir projeto"
        onConfirm={() => {
          onDelete(activeId);
          setConfirmDelete(false);
        }}
      />
    </>
  );
}

export function TeamButton({ team, onOpen }: { team: TeamMember[]; onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen} className="org-ghost-btn">
      {team.length > 0 ? (
        <span className="flex -space-x-1.5">
          {team.slice(0, 3).map((m) => (
            <Avatar key={m.id} label={m.email} size={20} />
          ))}
        </span>
      ) : (
        <Users className="h-4 w-4 text-muted-foreground" />
      )}
      Equipe
    </button>
  );
}

export function TeamDialog({
  open,
  onClose,
  team,
  onAdd,
  onRemove,
}: {
  open: boolean;
  onClose: () => void;
  team: TeamMember[];
  onAdd: (label: string) => void;
  onRemove: (id: string) => void;
}) {
  const [label, setLabel] = useState("");
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const v = label.trim();
    if (!v) return;
    onAdd(v);
    setLabel("");
  };
  return (
    <Modal
      open={open}
      onClose={onClose}
      kicker="Organização"
      title="Equipe do projeto"
      size="md"
      description="Cadastre quem participa para atribuir tarefas e filtrar o quadro. Ninguém recebe convite ou acesso: a lista fica só neste navegador."
    >
      <form onSubmit={submit} className="org-form mb-5 flex gap-2">
        <input
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="Nome ou e-mail"
          maxLength={60}
          aria-label="Nome ou e-mail do membro"
        />
        <Button type="submit" disabled={!label.trim()}>
          <UserPlus className="mr-1.5 h-4 w-4" /> Adicionar
        </Button>
      </form>
      <ul className="space-y-1.5">
        <li className="org-row">
          <Avatar label="Você" size={28} />
          <span className="flex-1 text-sm">Você</span>
          <span className="text-xs text-muted-foreground">Dono</span>
        </li>
        {team.map((m) => (
          <li key={m.id} className="org-row">
            <Avatar label={m.email} size={28} />
            <span className="min-w-0 flex-1 truncate text-sm">{m.email}</span>
            <button
              type="button"
              onClick={() => onRemove(m.id)}
              className="org-icon-btn"
              aria-label={`Remover ${m.email}`}
            >
              <X className="h-4 w-4" />
            </button>
          </li>
        ))}
      </ul>
    </Modal>
  );
}
