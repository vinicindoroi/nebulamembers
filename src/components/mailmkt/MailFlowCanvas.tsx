import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
} from "react";
import {
  ReactFlow,
  ReactFlowProvider,
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  Handle,
  Position,
  addEdge,
  useEdgesState,
  useNodesState,
  useReactFlow,
  type Connection,
  type Edge,
  type Node,
  type NodeProps,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import {
  ArrowLeft,
  Beaker,
  Check,
  Clock3,
  Code2,
  FileText,
  GitBranch,
  GripVertical,
  LayoutGrid,
  Loader2,
  Mail,
  Maximize2,
  Paintbrush,
  Play,
  Plus,
  Send,
  Sparkles,
  Split,
  Trash2,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { EmailBodyStudio } from "./EmailBodyStudio";
import { MailEmailPreview } from "./MailEmailPreview";
import { MailVariablePanel, type FlowCustomVariable } from "./MailVariablePanel";
import {
  CONDITION_OPERATOR_LABELS,
  DELAY_UNIT_LABELS,
  TRIGGER_LABELS,
  formatDelaySummary,
  looksLikeHtmlDocument,
  unescapeHtmlIfEscaped,
  type ConditionNodeData,
  type ConditionOperator,
  type DelayNodeData,
  type DelayUnit,
  type EmailNodeData,
  type MailFlowEdge,
  type MailFlowNode,
  type MailFlowRecord,
  type MailNodeKind,
  type MailTriggerType,
  type TriggerNodeData,
} from "@/lib/mailmkt/core";

type CanvasNode = Node<Record<string, unknown>, MailNodeKind>;

const NODE_LABELS: Record<MailNodeKind, string> = {
  trigger: "Evento recebido",
  delay: "Esperar",
  email: "Enviar e-mail",
  split: "Teste A/B",
  condition: "Condição",
};

const NODE_DESCRIPTIONS: Record<MailNodeKind, string> = {
  trigger: "Início da jornada",
  delay: "Defina o tempo",
  email: "Mensagem ao contato",
  split: "Divisão 50% / 50%",
  condition: "Regra Sim / Não",
};

const NODE_ICONS: Record<MailNodeKind, typeof Zap> = {
  trigger: Zap,
  delay: Clock3,
  email: Mail,
  split: Split,
  condition: GitBranch,
};

const PALETTE_KINDS: Array<Exclude<MailNodeKind, "trigger">> = ["delay", "email", "split", "condition"];

const RemoveNodeContext = createContext<(id: string) => void>(() => {});

function WorkflowNode({ id, type, data, selected }: NodeProps<CanvasNode>) {
  const kind = (type as MailNodeKind) || "email";
  const Icon = NODE_ICONS[kind] ?? Mail;
  const removeNode = useContext(RemoveNodeContext);

  const summary =
    kind === "email"
      ? String((data as EmailNodeData).subject || "Assunto não definido")
      : kind === "delay"
      ? `Aguardar ${formatDelaySummary(Number((data as DelayNodeData).amount || 1), ((data as DelayNodeData).unit as DelayUnit) || "hours")}`
      : kind === "condition"
      ? `{{${String((data as ConditionNodeData).variable || "valor")}}} ${
          CONDITION_OPERATOR_LABELS[(data as ConditionNodeData).operator] ?? ""
        } ${String((data as ConditionNodeData).value || "")}`.trim()
      : kind === "trigger"
      ? String((data as TriggerNodeData).triggerEvent || "lead.created")
      : NODE_DESCRIPTIONS[kind];

  const customLabel = String(data.label || "").trim();
  const displayTitle = customLabel || NODE_LABELS[kind];
  const displayDetail = customLabel ? `${NODE_LABELS[kind]} · ${summary}` : summary;

  return (
    <div className={`nebula-canvas-node nebula-canvas-node-${kind} ${selected ? "is-selected" : ""}`}>
      <span className="nebula-node-index">#{String(data.displayNumber || "")}</span>
      {kind !== "trigger" && <Handle type="target" position={Position.Top} className="nebula-canvas-handle" />}

      <div className="nebula-node-head">
        <span className="nebula-node-icon">
          <Icon size={16} />
        </span>
        <span className="nebula-node-copy">
          <strong title={displayTitle}>{displayTitle}</strong>
          <small title={displayDetail}>{displayDetail}</small>
        </span>
        {kind !== "trigger" && (
          <button
            type="button"
            className="nebula-node-delete nodrag nopan"
            aria-label={`Excluir bloco ${displayTitle}`}
            title="Excluir bloco"
            onClick={(e) => {
              e.stopPropagation();
              removeNode(id);
            }}
          >
            <Trash2 size={14} />
          </button>
        )}
        <GripVertical size={14} className="nebula-node-grip" />
      </div>

      {kind === "split" ? (
        <>
          <div className="nebula-branch-labels">
            <span className="text-primary">Variante A</span>
            <span className="text-primary/80">Variante B</span>
          </div>
          <Handle
            type="source"
            id="a"
            position={Position.Bottom}
            style={{ left: "25%" }}
            className="nebula-canvas-handle"
          />
          <Handle
            type="source"
            id="b"
            position={Position.Bottom}
            style={{ left: "75%" }}
            className="nebula-canvas-handle"
          />
        </>
      ) : kind === "condition" ? (
        <>
          <div className="nebula-branch-labels">
            <span className="text-primary">SIM</span>
            <span className="text-destructive">NÃO</span>
          </div>
          <Handle
            type="source"
            id="true"
            position={Position.Bottom}
            style={{ left: "25%" }}
            className="nebula-canvas-handle"
          />
          <Handle
            type="source"
            id="false"
            position={Position.Bottom}
            style={{ left: "75%" }}
            className="nebula-canvas-handle nebula-canvas-handle-false"
          />
        </>
      ) : (
        <Handle type="source" id="out" position={Position.Bottom} className="nebula-canvas-handle" />
      )}
    </div>
  );
}

const nodeTypes = {
  trigger: WorkflowNode,
  delay: WorkflowNode,
  email: WorkflowNode,
  split: WorkflowNode,
  condition: WorkflowNode,
};

interface MailFlowCanvasProps {
  flow: MailFlowRecord;
  onBack: () => void;
  onSave: (patch: {
    id: string;
    name: string;
    description: string;
    trigger_type: MailTriggerType;
    trigger_event: string;
    active: boolean;
    nodes: MailFlowNode[];
    edges: MailFlowEdge[];
  }) => Promise<void>;
  onSendTestEmail?: (params: {
    to: string;
    subject: string;
    body: string;
    bodyMode: "visual" | "html";
    preheader?: string;
    ctaLabel?: string;
    ctaUrl?: string;
    fromName?: string;
    fromEmail?: string;
    replyTo?: string;
    flowId?: string;
  }) => Promise<void>;
  onOpenFlowTest?: () => void;
  onOpenPrompt?: () => void;
  isSaving?: boolean;
}

function InnerMailFlowCanvas({
  flow,
  onBack,
  onSave,
  onSendTestEmail,
  onOpenFlowTest,
  onOpenPrompt,
  isSaving,
}: MailFlowCanvasProps) {
  const [name, setName] = useState(flow.name);
  const [description, setDescription] = useState(flow.description || "");
  const [active, setActive] = useState(flow.active);
  const [nodes, setNodes, onNodesChange] = useNodesState<CanvasNode>(
    (flow.nodes ?? []) as unknown as CanvasNode[],
  );
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(
    ((flow.edges ?? []) as unknown as Edge[]).map((e) => ({
      ...e,
      animated: true,
      style: {
        stroke: e.sourceHandle === "false" ? "var(--destructive)" : "var(--primary)",
        strokeWidth: 2,
      },
    })),
  );
  const [selectedId, setSelectedId] = useState<string>(flow.nodes?.[0]?.id ?? "");
  const [selectedEdgeId, setSelectedEdgeId] = useState<string>("");
  const [dirty, setDirty] = useState(false);
  const [edgeNotice, setEdgeNotice] = useState("");
  const [bodyStudioOpen, setBodyStudioOpen] = useState(false);
  const [directTestTo, setDirectTestTo] = useState("");
  const [sendingDirectTest, setSendingDirectTest] = useState(false);
  const [previewContactName, setPreviewContactName] = useState("Maria Silva");
  const [previewSampleJson, setPreviewSampleJson] = useState(() =>
    JSON.stringify(
      {
        produto: "Produto Premium",
        valor: "197,00",
        checkout_url: "https://seusite.com/checkout",
        cupom: "VOLTA10",
      },
      null,
      2,
    ),
  );

  const subjectRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const insertTargetRef = useRef<"subject" | "body">("body");
  const { screenToFlowPosition, fitView } = useReactFlow();

  // Sync on flow switch
  useEffect(() => {
    setName(flow.name);
    setDescription(flow.description || "");
    setActive(flow.active);
    setNodes((flow.nodes ?? []) as unknown as CanvasNode[]);
    setEdges(
      ((flow.edges ?? []) as unknown as Edge[]).map((e) => ({
        ...e,
        animated: true,
        style: {
          stroke: e.sourceHandle === "false" ? "var(--destructive)" : "var(--primary)",
          strokeWidth: 2,
        },
      })),
    );
    setSelectedId(flow.nodes?.[1]?.id ?? flow.nodes?.[0]?.id ?? "");
    setSelectedEdgeId("");
    setDirty(false);
    setEdgeNotice("");
    setBodyStudioOpen(false);
    requestAnimationFrame(() => void fitView({ padding: 0.25, maxZoom: 1.15 }));
  }, [flow.id, setNodes, setEdges, fitView]);

  const numberedNodes = useMemo(
    () =>
      nodes.map((node, index) => ({
        ...node,
        deletable: node.type !== "trigger",
        data: { ...node.data, displayNumber: index + 1 },
      })),
    [nodes],
  );

  const selectedNode = useMemo(
    () => nodes.find((n) => n.id === selectedId) ?? null,
    [nodes, selectedId],
  );
  const selectedEdge = useMemo(
    () => edges.find((e) => e.id === selectedEdgeId) ?? null,
    [edges, selectedEdgeId],
  );

  const customVariables = useMemo<FlowCustomVariable[]>(() => {
    const trig = nodes.find((n) => n.type === "trigger");
    const raw = (trig?.data as Record<string, unknown> | undefined)?.customVariables;
    return Array.isArray(raw) ? (raw as FlowCustomVariable[]) : [];
  }, [nodes]);

  const setFlowCustomVariables = (updater: (prev: FlowCustomVariable[]) => FlowCustomVariable[]) => {
    setNodes((nds) => {
      const trig = nds.find((n) => n.type === "trigger") ?? nds[0];
      if (!trig) return nds;
      const current = Array.isArray((trig.data as Record<string, unknown>).customVariables)
        ? ((trig.data as Record<string, unknown>).customVariables as FlowCustomVariable[])
        : [];
      const next = updater(current);
      return nds.map((n) =>
        n.id === trig.id ? { ...n, data: { ...n.data, customVariables: next } } : n,
      );
    });
    setDirty(true);
  };

  const addCustomVariable = (item: FlowCustomVariable) => {
    setFlowCustomVariables((prev) =>
      prev.some((v) => v.name === item.name) ? prev : [...prev, item],
    );
    if (item.example) {
      setPreviewSampleJson((prev) => {
        try {
          const parsed = JSON.parse(prev) as Record<string, unknown>;
          return JSON.stringify({ ...parsed, [item.name]: item.example }, null, 2);
        } catch {
          return prev;
        }
      });
    }
    toast.success(`Variável ${item.name} adicionada ao fluxo!`);
  };

  const removeCustomVariable = (varName: string) => {
    setFlowCustomVariables((prev) => prev.filter((v) => v.name !== varName));
  };

  const previewVars = useMemo<Record<string, unknown>>(() => {
    let parsed: Record<string, unknown> = {};
    try {
      const raw = JSON.parse(previewSampleJson);
      if (raw && typeof raw === "object" && !Array.isArray(raw)) parsed = raw as Record<string, unknown>;
    } catch {
      parsed = {};
    }
    return {
      nome: previewContactName || "Maria Silva",
      email: "cliente@exemplo.com",
      ...parsed,
    };
  }, [previewContactName, previewSampleJson]);

  const updateSelectedData = (patch: Record<string, unknown>) => {
    if (!selectedId) return;
    setNodes((nds) =>
      nds.map((n) => (n.id === selectedId ? { ...n, data: { ...n.data, ...patch } } : n)),
    );
    setDirty(true);
  };

  const insertVariableAtCursor = (token: string) => {
    if (!selectedNode || selectedNode.type !== "email") return;
    const field = insertTargetRef.current;
    const el = field === "subject" ? subjectRef.current : bodyRef.current;
    const currentVal = String((selectedNode.data as Record<string, unknown>)[field] ?? "");
    const start = el?.selectionStart ?? currentVal.length;
    const end = el?.selectionEnd ?? start;
    const nextVal = currentVal.slice(0, start) + token + currentVal.slice(end);
    updateSelectedData({ [field]: nextVal });
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(start + token.length, start + token.length);
    });
  };

  const createDefaultData = (kind: Exclude<MailNodeKind, "trigger">): Record<string, unknown> => {
    if (kind === "delay") {
      return { label: "", amount: 30, unit: "minutes" as DelayUnit };
    }
    if (kind === "email") {
      return {
        label: "",
        subject: "Olá, {{nome|tudo bem}}!",
        preheader: "",
        bodyMode: "visual",
        body: "Oi {{nome|tudo bem}}!\n\nEscreva sua mensagem aqui.",
        ctaLabel: "",
        ctaUrl: "",
      };
    }
    if (kind === "split") {
      return { label: "" };
    }
    return { label: "", variable: "valor", operator: "gt" as ConditionOperator, value: "100" };
  };

  const addNode = (kind: Exclude<MailNodeKind, "trigger">, position?: { x: number; y: number }) => {
    const id = `n-${kind}-${Date.now().toString(36)}`;
    const anchor = selectedNode ?? nodes[nodes.length - 1];
    const pos = position ?? {
      x: anchor ? anchor.position.x : 220,
      y: anchor ? anchor.position.y + 165 : 180,
    };

    const newNode: CanvasNode = {
      id,
      type: kind,
      position: pos,
      data: createDefaultData(kind),
    };
    setNodes((prev) => [...prev, newNode]);

    // If clicked directly (no drop position) and anchor has free output, auto-connect smoothly
    if (!position && anchor && anchor.type !== "split" && anchor.type !== "condition") {
      if (!edges.some((e) => e.source === anchor.id)) {
        setEdges((prev) => [
          ...prev,
          {
            id: `e-${anchor.id}-${id}`,
            source: anchor.id,
            target: id,
            sourceHandle: "out",
            animated: true,
            style: { stroke: "var(--primary)", strokeWidth: 2 },
          },
        ]);
      }
    }

    setSelectedEdgeId("");
    setSelectedId(id);
    setEdgeNotice("");
    setDirty(true);
  };

  const removeNode = (id: string) => {
    if (id === "trigger" || nodes.find((n) => n.id === id)?.type === "trigger") return;
    setNodes((prev) => prev.filter((n) => n.id !== id));
    setEdges((prev) => prev.filter((e) => e.source !== id && e.target !== id));
    setSelectedEdgeId("");
    if (selectedId === id) {
      setSelectedId(nodes.find((n) => n.type === "trigger")?.id ?? "");
    }
    setEdgeNotice("");
    setDirty(true);
  };

  const removeEdge = (id: string) => {
    setEdges((prev) => prev.filter((e) => e.id !== id));
    setSelectedEdgeId("");
    setEdgeNotice("");
    setDirty(true);
  };

  useEffect(() => {
    if (!selectedEdgeId) return;
    const onDeleteKey = (event: KeyboardEvent) => {
      if (event.key !== "Delete" && event.key !== "Backspace") return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable='true']")) return;
      event.preventDefault();
      event.stopPropagation();
      removeEdge(selectedEdgeId);
    };
    window.addEventListener("keydown", onDeleteKey, true);
    return () => window.removeEventListener("keydown", onDeleteKey, true);
  }, [selectedEdgeId]);

  const onConnect = useCallback(
    (connection: Connection) => {
      const source = nodes.find((n) => n.id === connection.source);
      const target = nodes.find((n) => n.id === connection.target);
      if (!source || !target || source.id === target.id || target.type === "trigger") return;

      if (edges.some((e) => e.target === target.id)) {
        setEdgeNotice("Cada bloco aceita uma entrada. Remova a conexão anterior primeiro.");
        return;
      }
      if (source.type !== "split" && source.type !== "condition" && edges.some((e) => e.source === source.id)) {
        setEdgeNotice("Este bloco já tem uma saída. Use Teste A/B ou Condição para dividir.");
        return;
      }
      if (
        (source.type === "split" || source.type === "condition") &&
        edges.some((e) => e.source === source.id && e.sourceHandle === connection.sourceHandle)
      ) {
        setEdgeNotice("Esta saída já está conectada. Exclua a linha antes de refazer.");
        return;
      }

      setEdgeNotice("");
      const label =
        connection.sourceHandle === "true"
          ? "Sim"
          : connection.sourceHandle === "false"
          ? "Não"
          : connection.sourceHandle === "a"
          ? "Variante A"
          : connection.sourceHandle === "b"
          ? "Variante B"
          : undefined;

      setEdges((prev) =>
        addEdge(
          {
            ...connection,
            id: `e-${Date.now().toString(36)}`,
            animated: true,
            label,
            style: {
              stroke: connection.sourceHandle === "false" ? "var(--destructive)" : "var(--primary)",
              strokeWidth: 2,
            },
          },
          prev,
        ),
      );
      setDirty(true);
    },
    [nodes, edges, setEdges],
  );

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    const kind = event.dataTransfer.getData("application/x-nebula-node") as Exclude<MailNodeKind, "trigger">;
    if (!PALETTE_KINDS.includes(kind)) return;
    addNode(kind, screenToFlowPosition({ x: event.clientX, y: event.clientY }));
  };

  const autoLayout = () => {
    const ordered: CanvasNode[] = [];
    const visited = new Set<string>();
    const trigger = nodes.find((n) => n.type === "trigger") ?? nodes[0];
    const queue: Array<{ id: string; depth: number; lane: number }> = trigger
      ? [{ id: trigger.id, depth: 0, lane: 0 }]
      : [];
    const posMap = new Map<string, { x: number; y: number }>();

    while (queue.length > 0) {
      const curr = queue.shift()!;
      if (visited.has(curr.id)) continue;
      visited.add(curr.id);
      const node = nodes.find((n) => n.id === curr.id);
      if (!node) continue;
      ordered.push(node);
      posMap.set(curr.id, { x: 240 + curr.lane * 280, y: 40 + curr.depth * 165 });

      const outs = edges.filter((e) => e.source === curr.id);
      outs.forEach((e, idx) => {
        const offset = outs.length > 1 ? (idx === 0 ? -0.6 : 0.6) : 0;
        queue.push({ id: e.target, depth: curr.depth + 1, lane: curr.lane + offset });
      });
    }

    let orphanY = 40 + ordered.length * 165;
    nodes.forEach((n) => {
      if (!posMap.has(n.id)) {
        posMap.set(n.id, { x: 540, y: orphanY });
        orphanY += 155;
      }
    });

    setNodes((prev) => prev.map((n) => ({ ...n, position: posMap.get(n.id) ?? n.position })));
    setDirty(true);
    requestAnimationFrame(() => void fitView({ padding: 0.25, duration: 250, maxZoom: 1.15 }));
  };

  const handleSave = async () => {
    const triggerNode = nodes.find((n) => n.type === "trigger");
    const td = (triggerNode?.data ?? {}) as Partial<TriggerNodeData>;
    await onSave({
      id: flow.id,
      name: name.trim() || "Fluxo sem nome",
      description,
      trigger_type: (td.triggerType as MailTriggerType) || flow.trigger_type,
      trigger_event: td.triggerEvent || flow.trigger_event || "lead.created",
      active,
      nodes: nodes.map(({ deletable: _d, ...n }) => ({
        id: n.id,
        type: n.type as MailNodeKind,
        position: { x: n.position.x, y: n.position.y },
        data: { ...n.data },
      })) as unknown as MailFlowNode[],
      edges: edges.map((e) => ({
        id: e.id,
        source: e.source,
        target: e.target,
        sourceHandle: e.sourceHandle ?? null,
        targetHandle: e.targetHandle ?? null,
        label: typeof e.label === "string" ? e.label : undefined,
      })),
    });
    setDirty(false);
  };

  // Auto-save debounce like Nebula MailMKT
  const saveRef = useRef(handleSave);
  saveRef.current = handleSave;
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;
  useEffect(() => {
    if (!dirty) return;
    const t = setTimeout(() => void saveRef.current().catch(() => {}), 1400);
    return () => clearTimeout(t);
  }, [dirty, nodes, edges, name, description, active]);
  useEffect(() => () => {
    if (dirtyRef.current) void saveRef.current().catch(() => {});
  }, [flow.id]);

  return (
    <div className="nebula-canvas-editor">
      {/* Top Toolbar */}
      <div className="nebula-canvas-toolbar">
        <button type="button" className="nebula-canvas-back" onClick={onBack}>
          <ArrowLeft size={16} /> Automações
        </button>

        <div className="nebula-canvas-name">
          <label htmlFor="nebula-flow-name">NOME DO FLUXO</label>
          <input
            id="nebula-flow-name"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setDirty(true);
            }}
            placeholder="Ex.: Recuperação de carrinho"
          />
        </div>

        <label className="nebula-canvas-active">
          <Switch
            checked={active}
            onCheckedChange={(v) => {
              setActive(v);
              setDirty(true);
            }}
          />
          <span>{active ? "Ativo" : "Rascunho"}</span>
        </label>

        <div className="flex flex-wrap items-center gap-2">
          {onOpenPrompt && (
            <Button type="button" variant="outline" size="sm" onClick={onOpenPrompt} className="h-9 text-xs gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-primary" /> Prompt IA
            </Button>
          )}
          {onOpenFlowTest && (
            <Button type="button" variant="outline" size="sm" onClick={onOpenFlowTest} className="h-9 text-xs gap-1.5">
              <Play className="h-3.5 w-3.5 text-primary" /> Testar fluxo
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            onClick={handleSave}
            disabled={isSaving}
            className="h-9 text-xs gap-1.5 bg-primary text-primary-foreground"
          >
            {isSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
            {isSaving ? "Salvando..." : dirty ? "Salvar alterações" : "Salvo"}
          </Button>
        </div>
      </div>

      {edgeNotice && <div className="nebula-canvas-notice">{edgeNotice}</div>}

      {/* 3-Column Layout */}
      <div className="nebula-canvas-layout">
        {/* Left Palette */}
        <aside className="nebula-canvas-palette">
          <div className="nebula-palette-head">
            <strong>Blocos</strong>
            <small>Arraste ou toque para adicionar</small>
          </div>

          {PALETTE_KINDS.map((kind) => {
            const Icon = NODE_ICONS[kind];
            return (
              <button
                key={kind}
                type="button"
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData("application/x-nebula-node", kind);
                  e.dataTransfer.effectAllowed = "copy";
                }}
                onClick={() => addNode(kind)}
                className="nebula-palette-item"
              >
                <span className={`nebula-palette-icon nebula-palette-icon-${kind}`}>
                  <Icon size={16} />
                </span>
                <span>
                  <strong>{NODE_LABELS[kind]}</strong>
                  <small>{NODE_DESCRIPTIONS[kind]}</small>
                </span>
                <Plus size={14} className="ml-auto shrink-0 text-muted-foreground" />
              </button>
            );
          })}

          <div className="nebula-palette-tip">
            <strong>Como montar</strong>
            <p>Arraste os blocos e conecte os pontos. O A/B envia cada contato por uma única variante.</p>
          </div>
        </aside>

        {/* Center Canvas */}
        <div
          className="nebula-canvas-stage"
          onDrop={onDrop}
          onDragOver={(e) => {
            e.preventDefault();
            e.dataTransfer.dropEffect = "copy";
          }}
        >
          <RemoveNodeContext.Provider value={removeNode}>
            <ReactFlow
              nodes={numberedNodes}
              edges={edges}
              nodeTypes={nodeTypes}
              onNodesChange={(changes) => {
                onNodesChange(changes);
                if (changes.some((c) => c.type === "position" && c.dragging === false)) setDirty(true);
              }}
              onEdgesChange={(changes) => {
                onEdgesChange(changes);
                if (changes.some((c) => c.type === "remove")) setDirty(true);
              }}
              onNodesDelete={(removed) => {
                if (removed.some((n) => n.id === selectedId)) {
                  setSelectedId(nodes.find((n) => n.type === "trigger")?.id ?? "");
                }
                setSelectedEdgeId("");
                setDirty(true);
              }}
              onEdgesDelete={() => {
                setSelectedEdgeId("");
                setDirty(true);
              }}
              onConnect={onConnect}
              onNodeClick={(_e, node) => {
                setSelectedEdgeId("");
                setSelectedId(node.id);
              }}
              onEdgeClick={(_e, edge) => {
                setSelectedId("");
                setSelectedEdgeId(edge.id);
              }}
              onPaneClick={() => {
                setSelectedId("");
                setSelectedEdgeId("");
              }}
              fitView
              fitViewOptions={{ padding: 0.25, maxZoom: 1.15 }}
              colorMode="dark"
              defaultEdgeOptions={{
                animated: true,
                interactionWidth: 32,
                style: { stroke: "var(--primary)", strokeWidth: 2 },
              }}
              proOptions={{ hideAttribution: true }}
              deleteKeyCode={["Backspace", "Delete"]}
            >
              <Background variant={BackgroundVariant.Dots} gap={20} size={1} color="var(--mail-grid)" />
              <Controls />
              <MiniMap
                pannable
                zoomable
                nodeColor={(node) =>
                  ({
                    trigger: "#7ad3d8",
                    delay: "#eab308",
                    email: "#38bdf8",
                    split: "#a78bfa",
                    condition: "#f472b6",
                  })[node.type || "email"] || "#7ad3d8"
                }
              />
            </ReactFlow>
          </RemoveNodeContext.Provider>

          <div className="nebula-canvas-floating">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={autoLayout}
              title="Organizar blocos"
              className="h-8 px-3 text-xs gap-1.5 bg-card/95 backdrop-blur border-border shadow-md whitespace-nowrap"
            >
              <LayoutGrid size={13} /> Organizar
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void fitView({ padding: 0.25, duration: 250, maxZoom: 1.15 })}
              className="h-8 px-3 text-xs gap-1.5 bg-card/95 backdrop-blur border-border shadow-md whitespace-nowrap"
            >
              Centralizar
            </Button>
          </div>
        </div>

        {/* Right Inspector */}
        <aside className="nebula-canvas-inspector">
          {selectedEdge ? (
            <>
              <div className="nebula-inspector-heading">
                <div>
                  <small>CONEXÃO</small>
                  <h2>Ligação entre blocos</h2>
                </div>
                <button
                  type="button"
                  onClick={() => removeEdge(selectedEdge.id)}
                  title="Excluir conexão"
                  aria-label="Excluir conexão"
                >
                  <Trash2 size={16} />
                </button>
              </div>
              <p className="nebula-inspector-muted">
                Esta linha liga dois blocos do fluxo. Exclua a conexão para refazer o caminho.
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => removeEdge(selectedEdge.id)}
                className="w-full gap-1.5 text-destructive border-destructive/30 hover:bg-destructive/10"
              >
                <Trash2 size={14} /> Excluir conexão
              </Button>
              <p className="nebula-inspector-muted mt-3">
                Com a linha selecionada, pressione Delete ou Backspace. Depois, arraste entre os pontos dos blocos e salve.
              </p>
            </>
          ) : !selectedNode ? (
            <>
              <div className="nebula-inspector-heading">
                <div>
                  <small>CONFIGURAÇÃO</small>
                  <h2>Selecione um bloco</h2>
                </div>
              </div>
              <p className="nebula-inspector-muted">Clique em um bloco ou conexão no mapa ao lado para editar.</p>
            </>
          ) : (
            <>
              <div className="nebula-inspector-heading">
                <div>
                  <small>CONFIGURAÇÃO</small>
                  <h2>{NODE_LABELS[(selectedNode.type as MailNodeKind) || "email"]}</h2>
                </div>
                {selectedNode.type !== "trigger" && (
                  <button
                    type="button"
                    onClick={() => removeNode(selectedNode.id)}
                    title="Excluir bloco"
                    aria-label="Excluir bloco"
                  >
                    <Trash2 size={16} />
                  </button>
                )}
              </div>

              <label className="nebula-insp-field">
                <span>Nome do bloco</span>
                <input
                  maxLength={60}
                  value={String(selectedNode.data.label || "")}
                  onChange={(e) => updateSelectedData({ label: e.target.value })}
                  placeholder={`Ex.: ${
                    selectedNode.type === "email"
                      ? "Boas-vindas"
                      : selectedNode.type === "delay"
                      ? "Esperar antes do lembrete"
                      : selectedNode.type === "split"
                      ? "Dividir ofertas"
                      : selectedNode.type === "condition"
                      ? "Filtrar VIPs"
                      : "Início da jornada"
                  }`}
                />
              </label>
              <p className="nebula-inspector-hint">
                Identificação interna do canvas; não altera o assunto nem a execução.
              </p>

              {/* TRIGGER */}
              {selectedNode.type === "trigger" && (() => {
                const td = selectedNode.data as TriggerNodeData;
                return (
                  <div className="space-y-3">
                    <label className="nebula-insp-field">
                      <span>Tipo de entrada</span>
                      <select
                        value={td.triggerType || "webhook"}
                        onChange={(e) => updateSelectedData({ triggerType: e.target.value })}
                      >
                        {(Object.keys(TRIGGER_LABELS) as MailTriggerType[]).map((k) => (
                          <option key={k} value={k}>
                            {TRIGGER_LABELS[k]}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="nebula-insp-field">
                      <span>Evento que inicia</span>
                      <input
                        value={td.triggerEvent || ""}
                        onChange={(e) => updateSelectedData({ triggerEvent: e.target.value })}
                        placeholder="Ex.: purchase_approved, cart_abandoned"
                        className="font-mono"
                      />
                    </label>

                    <label className="nebula-insp-field">
                      <span>Descrição do fluxo</span>
                      <textarea
                        rows={2}
                        value={description}
                        onChange={(e) => {
                          setDescription(e.target.value);
                          setDirty(true);
                        }}
                        placeholder="Para que serve este fluxo..."
                      />
                    </label>

                    <div className="nebula-insp-sep" />
                    <strong className="block text-xs font-semibold text-foreground">Condição opcional</strong>
                    <p className="nebula-inspector-muted">
                      Compare um campo recebido no evento, como <code className="text-primary">valor</code> ou{" "}
                      <code className="text-primary">plano</code>.
                    </p>

                    <label className="nebula-insp-field">
                      <span>Campo</span>
                      <input
                        value={td.conditionField || ""}
                        onChange={(e) => updateSelectedData({ conditionField: e.target.value })}
                        placeholder="Ex.: valor"
                      />
                    </label>

                    <div className="grid grid-cols-2 gap-2">
                      <label className="nebula-insp-field">
                        <span>Operador</span>
                        <select
                          value={td.conditionOperator || "equals"}
                          onChange={(e) => updateSelectedData({ conditionOperator: e.target.value })}
                        >
                          {(Object.keys(CONDITION_OPERATOR_LABELS) as ConditionOperator[]).map((op) => (
                            <option key={op} value={op}>
                              {CONDITION_OPERATOR_LABELS[op]}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="nebula-insp-field">
                        <span>Valor</span>
                        <input
                          value={td.conditionValue || ""}
                          onChange={(e) => updateSelectedData({ conditionValue: e.target.value })}
                          placeholder="Ex.: 100"
                        />
                      </label>
                    </div>

                    <MailVariablePanel
                      customVariables={customVariables}
                      nodes={nodes as unknown as MailFlowNode[]}
                      previewVars={previewVars}
                      onAddVariable={addCustomVariable}
                      onRemoveVariable={removeCustomVariable}
                    />
                  </div>
                );
              })()}

              {/* DELAY */}
              {selectedNode.type === "delay" && (() => {
                const dd = selectedNode.data as DelayNodeData;
                return (
                  <div className="space-y-3">
                    <div className="grid grid-cols-2 gap-2.5">
                      <label className="nebula-insp-field">
                        <span>Tempo de espera</span>
                        <input
                          type="number"
                          min={1}
                          value={dd.amount ?? 1}
                          onChange={(e) => {
                            const amount = Math.max(1, Number(e.target.value) || 1);
                            updateSelectedData({ amount });
                          }}
                        />
                      </label>
                      <label className="nebula-insp-field">
                        <span>Unidade</span>
                        <select
                          value={dd.unit || "minutes"}
                          onChange={(e) => updateSelectedData({ unit: e.target.value as DelayUnit })}
                        >
                          {(Object.keys(DELAY_UNIT_LABELS) as DelayUnit[]).map((u) => (
                            <option key={u} value={u}>
                              {DELAY_UNIT_LABELS[u]}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                    <p className="nebula-inspector-muted">
                      A próxima etapa inicia quando essa espera terminar, mesmo com o navegador fechado.
                    </p>
                  </div>
                );
              })()}

              {/* SPLIT A/B */}
              {selectedNode.type === "split" && (
                <div className="space-y-3">
                  <div className="rounded-lg border border-primary/30 bg-primary/10 p-3 flex items-start gap-2.5">
                    <Beaker size={18} className="text-primary shrink-0 mt-0.5" />
                    <div>
                      <strong className="block text-xs font-semibold text-foreground">Divisão 50% / 50%</strong>
                      <p className="text-[11px] text-muted-foreground mt-1 leading-relaxed">
                        Cada execução segue aleatoriamente pela Variante A ou Variante B. Conecte as duas saídas abaixo a e-mails ou caminhos diferentes.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* CONDITION */}
              {selectedNode.type === "condition" && (() => {
                const cd = selectedNode.data as ConditionNodeData;
                return (
                  <div className="space-y-3">
                    <label className="nebula-insp-field">
                      <span>Variável do contato / evento</span>
                      <input
                        value={cd.variable || ""}
                        onChange={(e) => updateSelectedData({ variable: e.target.value })}
                        placeholder="Ex.: valor, cupom, plano"
                        className="font-mono"
                      />
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <label className="nebula-insp-field">
                        <span>Operador</span>
                        <select
                          value={cd.operator || "equals"}
                          onChange={(e) => updateSelectedData({ operator: e.target.value })}
                        >
                          {(Object.keys(CONDITION_OPERATOR_LABELS) as ConditionOperator[]).map((op) => (
                            <option key={op} value={op}>
                              {CONDITION_OPERATOR_LABELS[op]}
                            </option>
                          ))}
                        </select>
                      </label>
                      {cd.operator !== "exists" && (
                        <label className="nebula-insp-field">
                          <span>Valor esperado</span>
                          <input
                            value={cd.value || ""}
                            onChange={(e) => updateSelectedData({ value: e.target.value })}
                            className="font-mono"
                          />
                        </label>
                      )}
                    </div>
                    <p className="nebula-inspector-muted">
                      Conecte a bolinha ciano (<strong>SIM</strong>) ao caminho verdadeiro e a vermelha (<strong>NÃO</strong>) ao alternativo.
                    </p>
                  </div>
                );
              })()}

              {/* EMAIL */}
              {selectedNode.type === "email" && (() => {
                const ed = selectedNode.data as EmailNodeData;
                return (
                  <div className="space-y-3">
                    <label className="nebula-insp-field">
                      <span>Assunto</span>
                      <input
                        ref={subjectRef}
                        onFocus={() => {
                          insertTargetRef.current = "subject";
                        }}
                        value={ed.subject || ""}
                        onChange={(e) => updateSelectedData({ subject: e.target.value })}
                        placeholder="Seu carrinho está esperando"
                      />
                    </label>

                    <div className="space-y-1.5">
                      <span className="block text-[11px] font-semibold text-muted-foreground">Formato do corpo</span>
                      <div className="grid grid-cols-2 gap-1 p-1 rounded-lg border border-border bg-background/60">
                        <button
                          type="button"
                          onClick={() => updateSelectedData({ bodyMode: "visual" })}
                          className={`text-xs py-1.5 rounded-md flex items-center justify-center gap-1.5 font-medium transition-colors ${
                            ed.bodyMode !== "html"
                              ? "bg-primary/15 text-primary"
                              : "text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          <FileText size={13} /> Texto
                        </button>
                        <button
                          type="button"
                          onClick={() => updateSelectedData({ bodyMode: "html" })}
                          className={`text-xs py-1.5 rounded-md flex items-center justify-center gap-1.5 font-medium transition-colors ${
                            ed.bodyMode === "html"
                              ? "bg-primary/15 text-primary"
                              : "text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          <Code2 size={13} /> HTML
                        </button>
                      </div>
                    </div>

                    <Button
                      type="button"
                      variant="outline"
                      className="w-full justify-between border-primary/40 bg-primary/10 text-primary hover:bg-primary/15 h-9 text-xs font-semibold"
                      onClick={() => setBodyStudioOpen(true)}
                    >
                      <span className="flex items-center gap-2">
                        <Paintbrush size={14} /> Abrir construtor visual / importar HTML
                      </span>
                      <Maximize2 size={13} />
                    </Button>

                    <label className="nebula-insp-field">
                      <span>{ed.bodyMode === "html" ? "HTML do e-mail" : "Corpo do e-mail"}</span>
                      <textarea
                        ref={bodyRef}
                        onFocus={() => {
                          insertTargetRef.current = "body";
                        }}
                        rows={8}
                        value={ed.body || ""}
                        onChange={(e) => {
                          const raw = e.target.value;
                          const maybeUnescaped = unescapeHtmlIfEscaped(raw);
                          if (looksLikeHtmlDocument(maybeUnescaped)) {
                            updateSelectedData({ body: maybeUnescaped, bodyMode: "html" });
                          } else {
                            updateSelectedData({ body: raw });
                          }
                        }}
                        className={ed.bodyMode === "html" ? "font-mono text-[11px]" : ""}
                        placeholder={
                          ed.bodyMode === "html"
                            ? "<h1>Olá, {{nome|cliente}}!</h1>\n<p>Escreva seu HTML ou abra o construtor visual...</p>"
                            : "Olá {{nome|tudo bem}}!\n\nEscreva sua mensagem aqui."
                        }
                      />
                    </label>

                    {ed.bodyMode !== "html" && (
                      <div className="grid grid-cols-2 gap-2">
                        <label className="nebula-insp-field">
                          <span>Botão CTA (opcional)</span>
                          <input
                            value={ed.ctaLabel || ""}
                            onChange={(e) => updateSelectedData({ ctaLabel: e.target.value })}
                            placeholder="Finalizar compra"
                          />
                        </label>
                        <label className="nebula-insp-field">
                          <span>Link do botão</span>
                          <input
                            value={ed.ctaUrl || ""}
                            onChange={(e) => updateSelectedData({ ctaUrl: e.target.value })}
                            placeholder="{{checkout_url}}"
                            className="font-mono"
                          />
                        </label>
                      </div>
                    )}

                    <MailVariablePanel
                      customVariables={customVariables}
                      nodes={nodes as unknown as MailFlowNode[]}
                      previewVars={previewVars}
                      onAddVariable={addCustomVariable}
                      onRemoveVariable={removeCustomVariable}
                      onInsertToken={insertVariableAtCursor}
                    />

                    <details className="rounded-lg border border-border/60 bg-background/40 p-2.5">
                      <summary className="cursor-pointer text-[11px] font-semibold text-foreground/90 select-none">
                        Dados para prévia e teste
                      </summary>
                      <div className="space-y-2 pt-2.5">
                        <label className="nebula-insp-field">
                          <span>Nome do contato de teste</span>
                          <input
                            value={previewContactName}
                            onChange={(e) => setPreviewContactName(e.target.value)}
                          />
                        </label>
                        <label className="nebula-insp-field">
                          <span>Dados do evento (JSON)</span>
                          <textarea
                            rows={6}
                            value={previewSampleJson}
                            onChange={(e) => setPreviewSampleJson(e.target.value)}
                            className="font-mono text-[10px]"
                          />
                        </label>
                      </div>
                    </details>

                    <MailEmailPreview
                      subject={ed.subject || ""}
                      body={ed.body || ""}
                      bodyMode={ed.bodyMode === "html" || looksLikeHtmlDocument(ed.body || "") ? "html" : "visual"}
                      preheader={ed.preheader}
                      ctaLabel={ed.ctaLabel}
                      ctaUrl={ed.ctaUrl}
                      previewVars={previewVars}
                    />

                    <details className="rounded-lg border border-border/60 bg-background/40 p-2.5">
                      <summary className="cursor-pointer text-[11px] font-semibold text-muted-foreground select-none">
                        Opções avançadas & teste direto
                      </summary>
                      <div className="space-y-2 pt-2.5">
                        <label className="nebula-insp-field">
                          <span>Preheader</span>
                          <input
                            value={ed.preheader || ""}
                            onChange={(e) => updateSelectedData({ preheader: e.target.value })}
                            placeholder="Subtítulo na caixa de entrada"
                          />
                        </label>
                        <div className="grid grid-cols-2 gap-2">
                          <label className="nebula-insp-field">
                            <span>Nome remetente</span>
                            <input
                              value={ed.fromName || ""}
                              onChange={(e) => updateSelectedData({ fromName: e.target.value })}
                              placeholder="Equipe Nebula"
                            />
                          </label>
                          <label className="nebula-insp-field">
                            <span>E-mail remetente</span>
                            <input
                              value={ed.fromEmail || ""}
                              onChange={(e) => updateSelectedData({ fromEmail: e.target.value })}
                              placeholder="contato@dominio.com"
                              className="font-mono"
                            />
                          </label>
                        </div>

                        {onSendTestEmail && (
                          <div className="flex items-center gap-1.5 pt-1">
                            <input
                              type="email"
                              value={directTestTo}
                              onChange={(e) => setDirectTestTo(e.target.value)}
                              placeholder="seu@email.com para teste"
                              className="flex-1 h-8 rounded-md border border-border bg-background px-2 text-xs"
                            />
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={sendingDirectTest || !directTestTo.trim() || !ed.subject || !ed.body}
                              onClick={async () => {
                                setSendingDirectTest(true);
                                try {
                                  await onSendTestEmail({
                                    to: directTestTo.trim(),
                                    subject: ed.subject || "Teste MailMKT",
                                    body: ed.body || "Teste",
                                    bodyMode: ed.bodyMode === "html" ? "html" : "visual",
                                    preheader: ed.preheader,
                                    ctaLabel: ed.ctaLabel,
                                    ctaUrl: ed.ctaUrl,
                                    fromName: ed.fromName,
                                    fromEmail: ed.fromEmail,
                                    replyTo: ed.replyTo,
                                    flowId: flow.id,
                                  });
                                  toast.success("E-mail de teste aceito pelo Resend!");
                                } catch (err) {
                                  toast.error(err instanceof Error ? err.message : "Erro ao enviar teste.");
                                } finally {
                                  setSendingDirectTest(false);
                                }
                              }}
                              className="h-8 text-xs gap-1 shrink-0"
                            >
                              {sendingDirectTest ? <Loader2 size={12} className="animate-spin" /> : <Send size={12} />}
                              Enviar teste
                            </Button>
                          </div>
                        )}
                      </div>
                    </details>
                  </div>
                );
              })()}
            </>
          )}
        </aside>
      </div>

      {bodyStudioOpen && selectedNode?.type === "email" && (
        <EmailBodyStudio
          data={selectedNode.data as EmailNodeData}
          nodes={nodes as unknown as MailFlowNode[]}
          definedVariables={customVariables}
          previewVars={previewVars}
          onApply={(patch, added) => {
            updateSelectedData(patch);
            for (const item of added) addCustomVariable(item);
            toast.success("E-mail atualizado no bloco!");
          }}
          onClose={() => setBodyStudioOpen(false)}
        />
      )}
    </div>
  );
}

export function MailFlowCanvas(props: MailFlowCanvasProps) {
  return (
    <ReactFlowProvider>
      <InnerMailFlowCanvas {...props} />
    </ReactFlowProvider>
  );
}
