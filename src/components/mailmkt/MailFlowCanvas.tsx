import { createPortal } from "react-dom";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ReactFlow,
  Background,
  BackgroundVariant,
  Handle,
  Position,
  addEdge,
  useEdgesState,
  useNodesState,
  type Connection,
  type Edge,
  type Node,
  type NodeProps,
  ReactFlowProvider,
  useReactFlow,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import {
  Clock,
  Eye,
  GitBranch,
  LayoutGrid,
  Mail,
  Play,
  Plus,
  Save,
  Send,
  Trash2,
  Zap,
  Loader2,
  Code2,
  FileText,
  Maximize2,
  Minimize2,
  PanelRightClose,
  PanelRightOpen,
  ZoomIn,
  ZoomOut,
  Scan,
  Paintbrush,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { CanvasDock } from "@/components/funnels/CanvasDock";
import { EmailBodyStudio } from "./EmailBodyStudio";
import { MailEmailPreview } from "./MailEmailPreview";
import { MailVariablePanel, type FlowCustomVariable } from "./MailVariablePanel";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import {
  CONDITION_OPERATOR_LABELS,
  DELAY_UNIT_LABELS,
  TRIGGER_LABELS,
  formatDelaySummary,
  interpolateTemplate,
  renderEmailHtml,
  type ConditionNodeData,
  type ConditionOperator,
  type DelayNodeData,
  type DelayUnit,
  type EmailNodeData,
  type MailFlowEdge,
  type MailFlowNode,
  type MailFlowRecord,
  type MailTriggerType,
  type TriggerNodeData,
} from "@/lib/mailmkt/core";

function TriggerNode({ data, selected }: NodeProps) {
  const d = data as TriggerNodeData;
  return (
    <div
      className={`w-[250px] mail-flow-node rounded-lg border bg-card px-4 py-3.5 transition-colors ${
        selected ? "border-primary ring-2 ring-primary/30" : "border-primary/40 hover:border-primary/70"
      }`}
    >
      <div className="flex items-center gap-2 mb-1">
        <div className="h-6 w-6 rounded-md bg-primary/15 border border-primary/30 flex items-center justify-center text-primary">
          <Zap className="h-3.5 w-3.5" />
        </div>
        <span className="text-[10px] font-semibold uppercase tracking-wider text-primary">Gatilho</span>
      </div>
      <div className="text-sm font-semibold text-foreground truncate">{d.label || "Entrada do Fluxo"}</div>
      <div className="text-[10px] text-muted-foreground mt-0.5 font-mono truncate">
        {d.triggerEvent || "lead.created"}
      </div>
      <Handle
        type="source"
        position={Position.Bottom}
        className="!w-3 !h-3 !bg-primary !border-2 !border-background"
      />
    </div>
  );
}

function EmailNode({ data, selected }: NodeProps) {
  const d = data as EmailNodeData;
  return (
    <div
      className={`w-[260px] mail-flow-node rounded-lg border bg-card px-4 py-3.5 transition-colors ${
        selected ? "border-primary ring-2 ring-primary/30" : "border-border hover:border-primary/60"
      }`}
    >
      <Handle
        type="target"
        position={Position.Top}
        className="!w-3 !h-3 !bg-primary !border-2 !border-background"
      />
      <div className="flex items-center justify-between gap-2 mb-1">
        <div className="flex items-center gap-2">
          <div className="h-6 w-6 rounded-md bg-primary/15 border border-primary/30 flex items-center justify-center text-primary">
            <Mail className="h-3.5 w-3.5" />
          </div>
          <span className="text-[10px] font-semibold uppercase tracking-wider text-primary">Enviar E-mail</span>
        </div>
        <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-muted/60 text-muted-foreground uppercase">
          {d.bodyMode === "html" ? "HTML" : "Visual"}
        </span>
      </div>
      <div className="text-sm font-semibold text-foreground truncate">{d.label || "E-mail"}</div>
      <div className="text-[11px] text-muted-foreground mt-2 truncate">
        {d.subject || "(sem assunto)"}
      </div>
      <div className="mail-node-excerpt text-[10px] text-muted-foreground/70 mt-2 border-t border-border/60 pt-2 truncate">{(d.body || "Mensagem vazia").replace(/<[^>]*>/g, " ")}</div>
      <Handle
        type="source"
        position={Position.Bottom}
        className="!w-3 !h-3 !bg-primary !border-2 !border-background"
      />
    </div>
  );
}

function DelayNode({ data, selected }: NodeProps) {
  const d = data as DelayNodeData;
  return (
    <div
      className={`w-[230px] mail-flow-node rounded-lg border bg-card px-4 py-3.5 transition-colors ${
        selected ? "border-warning ring-2 ring-warning/30" : "border-warning/35 hover:border-warning/70"
      }`}
    >
      <Handle
        type="target"
        position={Position.Top}
        className="!w-3 !h-3 !bg-warning !border-2 !border-background"
      />
      <div className="flex items-center gap-2 mb-1">
        <div className="h-6 w-6 rounded-md bg-warning/15 border border-warning/30 flex items-center justify-center text-warning">
          <Clock className="h-3.5 w-3.5" />
        </div>
        <span className="text-[10px] font-semibold uppercase tracking-wider text-warning">Espera</span>
      </div>
      <div className="text-sm font-semibold text-foreground">
        Aguardar {formatDelaySummary(d.amount, d.unit)}
      </div>
      <Handle
        type="source"
        position={Position.Bottom}
        className="!w-3 !h-3 !bg-warning !border-2 !border-background"
      />
    </div>
  );
}

function ConditionNode({ data, selected }: NodeProps) {
  const d = data as ConditionNodeData;
  return (
    <div
      className={`w-[260px] mail-flow-node rounded-lg border bg-card px-4 py-3.5 transition-colors ${
        selected ? "border-primary ring-2 ring-primary/30" : "border-primary/40 hover:border-primary/70"
      }`}
    >
      <Handle
        type="target"
        position={Position.Top}
        className="!w-3 !h-3 !bg-primary !border-2 !border-background"
      />
      <div className="flex items-center gap-2 mb-1">
        <div className="h-6 w-6 rounded-md bg-primary/15 border border-primary/30 flex items-center justify-center text-primary">
          <GitBranch className="h-3.5 w-3.5" />
        </div>
        <span className="text-[10px] font-semibold uppercase tracking-wider text-primary">Condição</span>
      </div>
      <div className="text-sm font-semibold text-foreground truncate">{d.label || "Verificar variável"}</div>
      <div className="text-[10px] font-mono text-muted-foreground mt-0.5 truncate">
        {`{{${d.variable || "valor"}}}`} {CONDITION_OPERATOR_LABELS[d.operator] ?? d.operator} {d.value || ""}
      </div>
      <div className="flex items-center justify-between text-[9px] font-semibold mt-2 pt-1 border-t border-border/50">
        <span className="text-primary">SIM</span>
        <span className="text-destructive">NÃO</span>
      </div>
      <Handle
        type="source"
        id="true"
        position={Position.Bottom}
        style={{ left: "28%" }}
        className="!w-3 !h-3 !bg-primary !border-2 !border-background"
      />
      <Handle
        type="source"
        id="false"
        position={Position.Bottom}
        style={{ left: "72%" }}
        className="!w-3 !h-3 !bg-destructive !border-2 !border-background"
      />
    </div>
  );
}

function WorkflowMark() { return <Zap className="h-3.5 w-3.5 text-primary" />; }

const nodeTypes = {
  trigger: TriggerNode,
  email: EmailNode,
  delay: DelayNode,
  condition: ConditionNode,
};

interface MailFlowCanvasProps {
  flow: MailFlowRecord;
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
  onSendTestEmail: (params: {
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
  onRunFlowTest: (params: { flowId: string; email: string; name: string }) => Promise<void>;
  isSaving?: boolean;
}

const QUICK_VARS = ["{{nome|cliente}}", "{{produto}}", "{{valor}}", "{{checkout_url}}", "{{cupom}}"];

function InnerMailFlowCanvas({
  flow,
  onSave,
  onSendTestEmail,
  onRunFlowTest,
  isSaving,
}: MailFlowCanvasProps) {
  const [name, setName] = useState(flow.name);
  const [description, setDescription] = useState(flow.description || "");
  const [active, setActive] = useState(flow.active);
  const [nodes, setNodes, onNodesChange] = useNodesState<Node>((flow.nodes ?? []) as unknown as Node[]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>((flow.edges ?? []) as unknown as Edge[]);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(flow.nodes?.[1]?.id ?? flow.nodes?.[0]?.id ?? null);
  const [showPreview, setShowPreview] = useState(false);
  const [testRecipient, setTestRecipient] = useState("");
  const [sendingTest, setSendingTest] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [expanded, setExpanded] = useState(false);
  const [bodyStudioOpen, setBodyStudioOpen] = useState(false);
  const [zoom, setZoom] = useState(1);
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
  const { fitView, zoomIn, zoomOut } = useReactFlow();

  // Sync when switching selected flow
  useEffect(() => {
    setName(flow.name);
    setDescription(flow.description || "");
    setActive(flow.active);
    setNodes((flow.nodes ?? []) as unknown as Node[]);
    setEdges((flow.edges ?? []) as unknown as Edge[]);
    setSelectedNodeId(flow.nodes?.[1]?.id ?? flow.nodes?.[0]?.id ?? null);
    setDirty(false);
    setShowPreview(false);
    setBodyStudioOpen(false);
    requestAnimationFrame(() => void fitView({ padding: 0.22, maxZoom: 1 }));
  }, [flow.id, setNodes, setEdges]);

  const selectedNode = useMemo(
    () => nodes.find((n) => n.id === selectedNodeId) ?? null,
    [nodes, selectedNodeId],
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

  const onConnect = useCallback(
    (connection: Connection) => {
      const label =
        connection.sourceHandle === "true"
          ? "Sim"
          : connection.sourceHandle === "false"
          ? "Não"
          : undefined;
      setEdges((eds) =>
        addEdge(
          {
            ...connection,
            id: `e-${Date.now().toString(36)}`,
            animated: true,
            label,
            style: { stroke: connection.sourceHandle === "false" ? "var(--destructive)" : "var(--primary)", strokeWidth: 2 },
          },
          eds,
        ),
      );
      setDirty(true);
    },
    [setEdges],
  );

  const updateSelectedData = (patch: Record<string, unknown>) => {
    if (!selectedNodeId) return;
    setNodes((nds) =>
      nds.map((n) => (n.id === selectedNodeId ? { ...n, data: { ...n.data, ...patch } } : n)),
    );
    setDirty(true);
  };

  const addBlock = (kind: "email" | "delay" | "condition") => {
    const id = `n-${kind}-${Date.now().toString(36)}`;
    // Find lowest node or selected node to attach below
    const anchor = selectedNode ?? nodes[nodes.length - 1];
    const x = anchor ? anchor.position.x : 240;
    const y = anchor ? anchor.position.y + 185 : 160;

    const data: Record<string, unknown> =
      kind === "email"
        ? {
            label: `E-mail ${nodes.filter((n) => n.type === "email").length + 1}`,
            subject: "Olá, {{nome|tudo bem}}!",
            preheader: "",
            bodyMode: "visual",
            body: "Oi {{nome|tudo bem}}!\n\nEscreva sua mensagem aqui.",
            ctaLabel: "",
            ctaUrl: "",
          }
        : kind === "delay"
        ? {
            label: "Aguardar",
            amount: 1,
            unit: "days" as DelayUnit,
          }
        : {
            label: "Condição",
            variable: "valor",
            operator: "gt" as ConditionOperator,
            value: "100",
          };

    const newNode: Node = { id, type: kind, position: { x, y }, data };
    setNodes((nds) => [...nds, newNode]);

    // Auto-connect from anchor if anchor is not already connected (and not condition without handle)
    if (anchor && anchor.type !== "condition") {
      const hasOutgoing = edges.some((e) => e.source === anchor.id);
      if (!hasOutgoing) {
        setEdges((eds) => [
          ...eds,
          {
            id: `e-${anchor.id}-${id}`,
            source: anchor.id,
            target: id,
            animated: true,
            style: { stroke: "var(--primary)", strokeWidth: 2 },
          },
        ]);
      }
    }

    setSelectedNodeId(id);
    setDirty(true);
  };

  const deleteSelectedNode = () => {
    if (!selectedNode || selectedNode.type === "trigger") return;
    const idToRemove = selectedNode.id;
    setNodes((nds) => nds.filter((n) => n.id !== idToRemove));
    setEdges((eds) => eds.filter((e) => e.source !== idToRemove && e.target !== idToRemove));
    setSelectedNodeId(nodes[0]?.id ?? null);
    setDirty(true);
  };

  const autoLayout = () => {
    // Simple topological vertical layout
    const ordered: Node[] = [];
    const visited = new Set<string>();
    const trigger = nodes.find((n) => n.type === "trigger") ?? nodes[0];
    const queue: Array<{ id: string; depth: number; lane: number }> = trigger ? [{ id: trigger.id, depth: 0, lane: 0 }] : [];
    const posMap = new Map<string, { x: number; y: number }>();

    while (queue.length > 0) {
      const curr = queue.shift();
      if (!curr) continue;
      if (visited.has(curr.id)) continue;
      visited.add(curr.id);
      const node = nodes.find((n) => n.id === curr.id);
      if (!node) continue;
      ordered.push(node);
      posMap.set(curr.id, { x: 240 + curr.lane * 290, y: 40 + curr.depth * 185 });

      const outs = edges.filter((e) => e.source === curr.id);
      outs.forEach((e, idx) => {
        const laneOffset = outs.length > 1 ? (idx === 0 ? -0.6 : 0.6) : 0;
        queue.push({ id: e.target, depth: curr.depth + 1, lane: curr.lane + laneOffset });
      });
    }

    let orphanY = 40 + ordered.length * 185;
    nodes.forEach((n) => {
      if (!posMap.has(n.id)) {
        posMap.set(n.id, { x: 560, y: orphanY });
        orphanY += 185;
      }
    });

    setNodes((nds) => nds.map((n) => ({ ...n, position: posMap.get(n.id) ?? n.position })));
    setDirty(true);
  };

  const handleSave = async () => {
    const triggerNode = nodes.find((n) => n.type === "trigger");
    const triggerData = (triggerNode?.data ?? {}) as Partial<TriggerNodeData>;
    await onSave({
      id: flow.id,
      name: name.trim() || "Fluxo sem nome",
      description,
      trigger_type: (triggerData.triggerType as MailTriggerType) || flow.trigger_type,
      trigger_event: triggerData.triggerEvent || flow.trigger_event || "lead.created",
      active,
      nodes: nodes as unknown as MailFlowNode[],
      edges: edges as unknown as MailFlowEdge[],
    });
    setDirty(false);
  };

  // Salvamento automático: nada se perde ao sair e voltar
  const saveRef = React.useRef(handleSave);
  saveRef.current = handleSave;
  const dirtyRef = React.useRef(dirty);
  dirtyRef.current = dirty;
  useEffect(() => {
    if (!dirty) return;
    const t = setTimeout(() => void saveRef.current().catch(() => {}), 1000);
    return () => clearTimeout(t);
  }, [dirty, nodes, edges, name, description]);
  useEffect(() => () => { if (dirtyRef.current) void saveRef.current().catch(() => {}); }, [flow.id]);

  const emailPreview = useMemo(() => {
    if (!selectedNode || selectedNode.type !== "email") return null;
    const d = selectedNode.data as EmailNodeData;
    const demoVars = {
      nome: "Maria Silva",
      produto: "Produto Premium",
      valor: "197,00",
      checkout_url: "https://seusite.com/checkout",
      cupom: "VOLTA10",
    };
    return {
      subject: interpolateTemplate(d.subject || "", demoVars),
      ...renderEmailHtml({
        body: d.body || "",
        bodyMode: d.bodyMode,
        preheader: d.preheader,
        ctaLabel: d.ctaLabel,
        ctaUrl: d.ctaUrl,
        vars: demoVars,
      }),
    };
  }, [selectedNode]);

  const editor = (
    <div className={`mail-flow-editor ${expanded ? "is-expanded" : ""}`}>
      {/* Top Action Bar */}
      <div className="mail-flow-toolbar border-b border-border bg-card px-3 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 min-w-0 flex-1">
          <Input
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setDirty(true);
            }}
            placeholder="Nome do fluxo"
            className="h-8 text-sm font-semibold max-w-[260px] bg-background/50"
          />
          <label className="flex items-center gap-2 text-xs px-2.5 py-1 rounded-lg border border-border bg-background/40 cursor-pointer">
            <Switch
              checked={active}
              onCheckedChange={(v) => {
                setActive(v);
                setDirty(true);
              }}
            />
            <span className={active ? "text-primary font-medium" : "text-muted-foreground"}>
              {active ? "Ativo" : "Pausado"}
            </span>
          </label>
          {dirty && (
            <Badge variant="outline" className="text-[10px] border-warning/40 text-warning">
              Salvando…
            </Badge>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" className="h-8 text-xs gap-1.5" onClick={() => addBlock("email")}>
            <Plus className="h-3.5 w-3.5 text-primary" /> E-mail
          </Button>
          <Button variant="outline" size="sm" className="h-8 text-xs gap-1.5" onClick={() => addBlock("delay")}>
            <Clock className="h-3.5 w-3.5 text-warning" /> Espera
          </Button>
          <Button variant="outline" size="sm" className="h-8 text-xs gap-1.5" onClick={() => addBlock("condition")}>
            <GitBranch className="h-3.5 w-3.5 text-primary" /> Condição
          </Button>
          <Button
            size="sm"
            onClick={handleSave}
            disabled={isSaving}
            className="h-8 text-xs gap-1.5 bg-primary text-primary-foreground"
          >
            {isSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            Salvar Fluxo
          </Button>
          <Button variant="ghost" size="icon" className="h-8 w-8" title={inspectorOpen ? "Recolher edição" : "Abrir edição"} aria-label={inspectorOpen ? "Recolher edição" : "Abrir edição"} onClick={() => setInspectorOpen((v) => !v)}>
            {inspectorOpen ? <PanelRightClose className="h-4 w-4" /> : <PanelRightOpen className="h-4 w-4" />}
          </Button>
          <Button variant="ghost" size="icon" className="h-8 w-8" title={expanded ? "Sair da tela cheia" : "Tela cheia"} aria-label={expanded ? "Sair da tela cheia" : "Tela cheia"} onClick={() => setExpanded((v) => !v)}>
            {expanded ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </Button>
        </div>
      </div>

      {/* Main Split: Visual Flow Canvas + Inspector */}
      <div className={`mail-flow-split ${inspectorOpen ? "" : "inspector-hidden"}`}>
        {/* Canvas */}
        <div className="mail-flow-surface relative overflow-hidden" aria-label="Canvas do fluxo">
          <div className="absolute top-4 left-4 z-10 flex items-center gap-2 pointer-events-none text-xs text-muted-foreground"><WorkflowMark /> <span className="font-semibold text-primary">NEBULA</span><span className="border-l border-border pl-2">{nodes.length} etapas</span></div>
          <ReactFlow
            nodes={nodes}
            edges={edges}
            onNodesChange={(changes) => {
              onNodesChange(changes);
              if (changes.some((c) => c.type === "position" && c.dragging === false)) setDirty(true);
            }}
            onEdgesChange={(changes) => {
              onEdgesChange(changes);
              if (changes.some((c) => c.type === "remove")) setDirty(true);
            }}
            onConnect={onConnect}
            onNodeClick={(_e, node) => { setSelectedNodeId(node.id); setShowPreview(false); setInspectorOpen(true); }}
            onMove={(_event, viewport) => setZoom(viewport.zoom)}
            nodeTypes={nodeTypes}
            fitView
            fitViewOptions={{ padding: 0.22, maxZoom: 1 }}
            minZoom={0.25}
            maxZoom={1.75}
            colorMode="dark"
            defaultEdgeOptions={{ type: "smoothstep", style: { stroke: "var(--primary)", strokeWidth: 2 } }}
            proOptions={{ hideAttribution: true }}
            deleteKeyCode={["Backspace", "Delete"]}
          >
            <Background variant={BackgroundVariant.Dots} gap={24} size={1} color="var(--mail-grid)" />

          </ReactFlow>

          <div className="mail-canvas-navigation absolute bottom-4 right-4 z-10 flex items-center gap-3">
            <span className="text-[10px] font-mono text-muted-foreground tabular-nums">{Math.round(zoom * 100)}%</span>
            <CanvasDock label="Navegação do fluxo" className="mail-canvas-dock">
              <Button variant="ghost" size="icon" title="Diminuir zoom" aria-label="Diminuir zoom" onClick={() => void zoomOut()}><ZoomOut className="h-4 w-4" /></Button>
              <Button variant="ghost" size="icon" title="Ajustar à tela" aria-label="Ajustar à tela" onClick={() => void fitView({ padding: 0.22, maxZoom: 1, duration: 200 })}><Scan className="h-4 w-4" /></Button>
              <Button variant="ghost" size="icon" title="Aumentar zoom" aria-label="Aumentar zoom" onClick={() => void zoomIn()}><ZoomIn className="h-4 w-4" /></Button>
              <Button variant="ghost" size="icon" title="Organizar blocos" aria-label="Organizar blocos" onClick={() => { autoLayout(); requestAnimationFrame(() => void fitView({ padding: 0.22, maxZoom: 1, duration: 200 })); }}><LayoutGrid className="h-4 w-4" /></Button>
            </CanvasDock>
          </div>
          {/* Quick test flow bar floating bottom left */}
          <div className="mail-flow-test absolute bottom-4 left-4 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
            <div className="pointer-events-auto flex items-center gap-1.5 bg-card/90 backdrop-blur-md border border-border rounded-lg px-2.5 py-1.5 shadow-lg">
              <Input
                value={testRecipient}
                onChange={(e) => setTestRecipient(e.target.value)}
                placeholder="email@teste.com para testar fluxo..."
                className="h-7 w-52 text-[11px] bg-background/60"
              />
              <Button
                size="sm"
                variant="outline"
                disabled={sendingTest || !testRecipient.trim()}
                className="h-7 text-[11px] gap-1"
                onClick={async () => {
                  setSendingTest(true);
                  try {
                    if (dirty) await handleSave();
                    await onRunFlowTest({ flowId: flow.id, email: testRecipient.trim(), name: "Teste MailMKT" });
                    toast.success("Fluxo disparado para o e-mail de teste!");
                  } catch (e) {
                    toast.error(e instanceof Error ? e.message : "Erro ao testar fluxo.");
                  } finally {
                    setSendingTest(false);
                  }
                }}
              >
                {sendingTest ? <Loader2 className="h-3 w-3 animate-spin" /> : <Play className="h-3 w-3 text-primary" />}
                Testar Fluxo
              </Button>
            </div>
          </div>
        </div>

        {/* Inspector Panel */}
        <div className="mail-flow-inspector bg-card p-4 overflow-y-auto space-y-4" hidden={!inspectorOpen}>
          {!selectedNode ? (
            <div className="h-full flex flex-col items-center justify-center text-center text-muted-foreground">
              <Mail className="h-8 w-8 mb-2 opacity-40" />
              <p className="text-xs">Clique em qualquer bloco no mapa ao lado para editar suas configurações.</p>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between pb-2.5 border-b border-border/60">
                <div className="flex items-center gap-2">
                  <Badge variant="secondary" className="text-[10px] uppercase">
                    {selectedNode.type === "trigger"
                      ? "Gatilho"
                      : selectedNode.type === "email"
                      ? "E-mail"
                      : selectedNode.type === "delay"
                      ? "Espera"
                      : "Condição"}
                  </Badge>
                  <span className="text-xs font-semibold text-foreground truncate max-w-[170px]">{String(selectedNode.data["label"] || "Etapa")}</span>
                </div>
                {selectedNode.type !== "trigger" && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={deleteSelectedNode}
                    className="h-7 text-xs text-destructive hover:text-destructive hover:bg-destructive/10 gap-1"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Remover
                  </Button>
                )}
              </div>

              {selectedNode.type === "trigger" && (() => {
                const d = selectedNode.data as TriggerNodeData;
                return (
                  <div className="space-y-3">
                    <div className="space-y-1">
                      <Label className="text-xs text-muted-foreground">Nome do Gatilho</Label>
                      <Input
                        value={d.label || ""}
                        onChange={(e) => updateSelectedData({ label: e.target.value })}
                        className="h-8 text-xs bg-background/50"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs text-muted-foreground">Tipo de Entrada</Label>
                      <select
                        value={d.triggerType || "webhook"}
                        onChange={(e) => updateSelectedData({ triggerType: e.target.value })}
                        className="w-full h-8 rounded-md border border-border bg-background/50 px-2 text-xs"
                      >
                        {(Object.keys(TRIGGER_LABELS) as MailTriggerType[]).map((k) => (
                          <option key={k} value={k}>
                            {TRIGGER_LABELS[k]}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs text-muted-foreground">Identificador do Evento (Event Slug)</Label>
                      <Input
                        value={d.triggerEvent || ""}
                        onChange={(e) => updateSelectedData({ triggerEvent: e.target.value })}
                        placeholder="Ex: cart.abandoned, purchase.approved"
                        className="h-8 text-xs font-mono bg-background/50"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs text-muted-foreground">Descrição do fluxo</Label>
                      <Textarea
                        value={description}
                        onChange={(e) => {
                          setDescription(e.target.value);
                          setDirty(true);
                        }}
                        rows={3}
                        placeholder="Para que serve este fluxo..."
                        className="text-xs bg-background/50"
                      />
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

              {selectedNode.type === "delay" && (() => {
                const d = selectedNode.data as DelayNodeData;
                return (
                  <div className="space-y-3">
                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="space-y-1">
                        <Label className="text-xs text-muted-foreground">Quantidade</Label>
                        <Input
                          type="number"
                          min={1}
                          value={d.amount ?? 1}
                          onChange={(e) => {
                            const amount = Math.max(1, Number(e.target.value) || 1);
                            updateSelectedData({
                              amount,
                              label: `Aguardar ${formatDelaySummary(amount, d.unit || "hours")}`,
                            });
                          }}
                          className="h-8 text-xs font-mono bg-background/50"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs text-muted-foreground">Unidade</Label>
                        <select
                          value={d.unit || "hours"}
                          onChange={(e) => {
                            const unit = e.target.value as DelayUnit;
                            updateSelectedData({
                              unit,
                              label: `Aguardar ${formatDelaySummary(d.amount || 1, unit)}`,
                            });
                          }}
                          className="w-full h-8 rounded-md border border-border bg-background/50 px-2 text-xs"
                        >
                          {(Object.keys(DELAY_UNIT_LABELS) as DelayUnit[]).map((u) => (
                            <option key={u} value={u}>
                              {DELAY_UNIT_LABELS[u]}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <p className="text-[11px] text-muted-foreground leading-relaxed">
                      Quando um contato chegar aqui, ele fica aguardando em fila no servidor e avança automaticamente assim que o tempo vencer.
                    </p>
                  </div>
                );
              })()}

              {selectedNode.type === "condition" && (() => {
                const d = selectedNode.data as ConditionNodeData;
                return (
                  <div className="space-y-3">
                    <div className="space-y-1">
                      <Label className="text-xs text-muted-foreground">Nome da Regra</Label>
                      <Input
                        value={d.label || ""}
                        onChange={(e) => updateSelectedData({ label: e.target.value })}
                        className="h-8 text-xs bg-background/50"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs text-muted-foreground">Variável do Contato / Webhook</Label>
                      <Input
                        value={d.variable || ""}
                        onChange={(e) => updateSelectedData({ variable: e.target.value })}
                        placeholder="Ex: valor, cupom, plano, tag"
                        className="h-8 text-xs font-mono bg-background/50"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <Label className="text-xs text-muted-foreground">Operador</Label>
                        <select
                          value={d.operator || "equals"}
                          onChange={(e) => updateSelectedData({ operator: e.target.value })}
                          className="w-full h-8 rounded-md border border-border bg-background/50 px-2 text-xs"
                        >
                          {(Object.keys(CONDITION_OPERATOR_LABELS) as ConditionOperator[]).map((op) => (
                            <option key={op} value={op}>
                              {CONDITION_OPERATOR_LABELS[op]}
                            </option>
                          ))}
                        </select>
                      </div>
                      {d.operator !== "exists" && (
                        <div className="space-y-1">
                          <Label className="text-xs text-muted-foreground">Valor esperado</Label>
                          <Input
                            value={d.value || ""}
                            onChange={(e) => updateSelectedData({ value: e.target.value })}
                            className="h-8 text-xs font-mono bg-background/50"
                          />
                        </div>
                      )}
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      Conecte a bolinha verde (<strong>SIM</strong>) ao caminho verdadeiro e a bolinha vermelha (<strong>NÃO</strong>) ao caminho alternativo.
                    </p>
                  </div>
                );
              })()}

              {selectedNode.type === "email" && (() => {
                const d = selectedNode.data as EmailNodeData;
                return (
                  <div className="space-y-3.5">
                    <div className="space-y-1">
                      <Label className="text-xs text-muted-foreground">Nome do bloco</Label>
                      <Input
                        value={d.label || ""}
                        onChange={(e) => updateSelectedData({ label: e.target.value })}
                        placeholder="Ex: Boas-vindas"
                        className="h-8 text-xs bg-background/50"
                      />
                    </div>

                    <div className="space-y-1">
                      <Label className="text-xs text-muted-foreground">Assunto do e-mail</Label>
                      <Input
                        ref={subjectRef}
                        onFocus={() => {
                          insertTargetRef.current = "subject";
                        }}
                        value={d.subject || ""}
                        onChange={(e) => updateSelectedData({ subject: e.target.value })}
                        placeholder="Seu carrinho está esperando"
                        className="h-8 text-xs bg-background/50"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-xs text-muted-foreground">Formato do corpo</Label>
                      <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg border border-border bg-background/40">
                        <button
                          type="button"
                          onClick={() => updateSelectedData({ bodyMode: "visual" })}
                          className={`text-xs py-1.5 rounded-md flex items-center justify-center gap-1.5 transition-colors ${
                            d.bodyMode !== "html"
                              ? "bg-primary/15 text-primary font-semibold"
                              : "text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          <FileText className="h-3.5 w-3.5" /> Texto
                        </button>
                        <button
                          type="button"
                          onClick={() => updateSelectedData({ bodyMode: "html" })}
                          className={`text-xs py-1.5 rounded-md flex items-center justify-center gap-1.5 transition-colors ${
                            d.bodyMode === "html"
                              ? "bg-primary/15 text-primary font-semibold"
                              : "text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          <Code2 className="h-3.5 w-3.5" /> HTML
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
                        <Paintbrush className="h-4 w-4" />
                        Abrir construtor visual / importar HTML
                      </span>
                      <Maximize2 className="h-3.5 w-3.5" />
                    </Button>

                    <div className="space-y-1">
                      <Label className="text-xs text-muted-foreground">
                        {d.bodyMode === "html" ? "Código HTML do e-mail" : "Corpo do e-mail"}
                      </Label>
                      <Textarea
                        ref={bodyRef}
                        onFocus={() => {
                          insertTargetRef.current = "body";
                        }}
                        aria-label={d.bodyMode === "html" ? "Código HTML do e-mail" : "Corpo do e-mail"}
                        value={d.body || ""}
                        onChange={(e) => updateSelectedData({ body: e.target.value })}
                        rows={d.bodyMode === "html" ? 8 : 6}
                        placeholder={
                          d.bodyMode === "html"
                            ? "<h1>Olá, {{nome|cliente}}!</h1>\n<p>Escreva seu HTML ou use o construtor visual acima.</p>"
                            : "Olá {{nome|tudo bem}}!\n\nEscreva sua mensagem aqui."
                        }
                        className={`text-xs bg-background/50 ${d.bodyMode === "html" ? "font-mono leading-relaxed" : ""}`}
                      />
                    </div>

                    {d.bodyMode !== "html" && (
                      <div className="grid grid-cols-2 gap-2">
                        <div className="space-y-1">
                          <Label className="text-xs text-muted-foreground">Botão CTA (opcional)</Label>
                          <Input
                            value={d.ctaLabel || ""}
                            onChange={(e) => updateSelectedData({ ctaLabel: e.target.value })}
                            placeholder="Ex: Finalizar compra"
                            className="h-8 text-xs bg-background/50"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-xs text-muted-foreground">Link do Botão</Label>
                          <Input
                            value={d.ctaUrl || ""}
                            onChange={(e) => updateSelectedData({ ctaUrl: e.target.value })}
                            placeholder="{{checkout_url|https://...}}"
                            className="h-8 text-xs font-mono bg-background/50"
                          />
                        </div>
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

                    <details className="rounded-lg border border-border/60 bg-background/30 p-2.5">
                      <summary className="cursor-pointer text-[11px] font-semibold text-foreground/90 select-none">
                        Dados de exemplo para prévia (JSON)
                      </summary>
                      <div className="space-y-2 pt-2.5">
                        <div className="space-y-1">
                          <Label className="text-[11px] text-muted-foreground">Nome do contato</Label>
                          <Input
                            value={previewContactName}
                            onChange={(e) => setPreviewContactName(e.target.value)}
                            className="h-7 text-xs bg-background/60"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[11px] text-muted-foreground">Variáveis em JSON</Label>
                          <Textarea
                            value={previewSampleJson}
                            onChange={(e) => setPreviewSampleJson(e.target.value)}
                            rows={6}
                            className="text-[11px] font-mono bg-background/60"
                          />
                        </div>
                        <p className="text-[10px] text-muted-foreground">
                          Usado apenas para simular as variáveis na prévia ao vivo abaixo.
                        </p>
                      </div>
                    </details>

                    <MailEmailPreview
                      subject={d.subject || ""}
                      body={d.body || ""}
                      bodyMode={d.bodyMode === "html" ? "html" : "visual"}
                      preheader={d.preheader}
                      ctaLabel={d.ctaLabel}
                      ctaUrl={d.ctaUrl}
                      previewVars={previewVars}
                    />

                    <details className="rounded-lg border border-border/60 bg-background/30 p-2.5">
                      <summary className="cursor-pointer text-[11px] font-semibold text-muted-foreground select-none">
                        Opções avançadas de remetente
                      </summary>
                      <div className="space-y-2.5 pt-2.5">
                        <div className="space-y-1">
                          <Label className="text-[11px] text-muted-foreground">Preheader</Label>
                          <Input
                            value={d.preheader || ""}
                            onChange={(e) => updateSelectedData({ preheader: e.target.value })}
                            placeholder="Subtítulo na caixa de entrada"
                            className="h-8 text-xs bg-background/60"
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div className="space-y-1">
                            <Label className="text-[11px] text-muted-foreground">Nome remetente</Label>
                            <Input
                              value={d.fromName || ""}
                              onChange={(e) => updateSelectedData({ fromName: e.target.value })}
                              placeholder="Ex: Equipe Nebula"
                              className="h-8 text-xs bg-background/60"
                            />
                          </div>
                          <div className="space-y-1">
                            <Label className="text-[11px] text-muted-foreground">E-mail remetente</Label>
                            <Input
                              value={d.fromEmail || ""}
                              onChange={(e) => updateSelectedData({ fromEmail: e.target.value })}
                              placeholder="contato@dominio.com"
                              className="h-8 text-xs font-mono bg-background/60"
                            />
                          </div>
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[11px] text-muted-foreground">Reply-To</Label>
                          <Input
                            value={d.replyTo || ""}
                            onChange={(e) => updateSelectedData({ replyTo: e.target.value })}
                            placeholder="suporte@dominio.com"
                            className="h-8 text-xs font-mono bg-background/60"
                          />
                        </div>
                      </div>
                    </details>
                  </div>
                );
              })()}
            </>
          )}
        </div>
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
  return expanded ? createPortal(editor, document.body) : editor;
}

export function MailFlowCanvas(props: MailFlowCanvasProps) {
  return (
    <ReactFlowProvider>
      <InnerMailFlowCanvas {...props} />
    </ReactFlowProvider>
  );
}
