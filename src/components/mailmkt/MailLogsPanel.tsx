import React, { useState } from "react";
import { CheckCircle2, Clock, Loader2, Play, Trash2, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

interface MailLogsPanelProps {
  logs: Array<{
    id: string;
    flow_id: string | null;
    recipient_email: string;
    subject: string;
    step_label: string | null;
    resend_id: string | null;
    ok: boolean;
    status_code: number | null;
    source: string;
    error: string | null;
    sent_at: string;
  }>;
  enrollments: Array<{
    id: string;
    flow_id: string;
    recipient_email: string;
    recipient_name: string;
    status: string;
    next_run_at: string;
    steps_executed: number;
    last_error: string | null;
    created_at: string;
  }>;
  flowsById: Record<string, string>;
  onClearLogs: () => Promise<void>;
  onProcessDue: () => Promise<{ processed: number; emailsSent: number }>;
}

export function MailLogsPanel({
  logs,
  enrollments,
  flowsById,
  onClearLogs,
  onProcessDue,
}: MailLogsPanelProps) {
  const [processing, setProcessing] = useState(false);

  const handleProcess = async () => {
    setProcessing(true);
    try {
      const r = await onProcessDue();
      toast.success(`Fila verificada: ${r.processed} contato(s) processado(s), ${r.emailsSent} e-mail(s) enviado(s).`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erro ao processar fila.");
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* Left: Queue / Enrollments */}
      <div className="lg:col-span-5 rounded-xl border border-border bg-card p-4 space-y-3 h-[540px] flex flex-col">
        <div className="flex items-center justify-between pb-2.5 border-b border-border/60 shrink-0">
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-amber-400" /> Fila dos Fluxos ({enrollments.length})
            </h3>
          </div>
          <Button size="sm" variant="outline" onClick={handleProcess} disabled={processing} className="h-7 text-[11px] gap-1">
            {processing ? <Loader2 className="h-3 w-3 animate-spin" /> : <Play className="h-3 w-3" />}
            Processar Vencidos
          </Button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto space-y-2 pr-1">
          {enrollments.length === 0 ? (
            <div className="h-full flex items-center justify-center text-xs text-muted-foreground text-center px-4">
              Nenhum contato entrou nos seus fluxos ainda.
            </div>
          ) : (
            enrollments.map((enr) => (
              <div key={enr.id} className="rounded-lg border border-border/60 bg-background/40 p-2.5 space-y-1 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-foreground truncate">{enr.recipient_email}</span>
                  <Badge
                    variant="outline"
                    className={`text-[10px] ${
                      enr.status === "completed"
                        ? "border-emerald-500/40 text-emerald-400"
                        : enr.status === "waiting"
                        ? "border-amber-500/40 text-amber-400"
                        : enr.status === "failed"
                        ? "border-rose-500/40 text-rose-400"
                        : "border-primary/40 text-primary"
                    }`}
                  >
                    {enr.status}
                  </Badge>
                </div>
                <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                  <span className="truncate">{flowsById[enr.flow_id] ?? "Fluxo"}</span>
                  <span className="font-mono">{enr.steps_executed} passo(s)</span>
                </div>
                {enr.status === "waiting" && (
                  <div className="text-[10px] text-amber-300/80 font-mono">
                    Próximo disparo: {new Date(enr.next_run_at).toLocaleString("pt-BR")}
                  </div>
                )}
                {enr.last_error && (
                  <div className="text-[10px] text-rose-400 truncate" title={enr.last_error}>
                    {enr.last_error}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>

      {/* Right: Resend Dispatch Logs */}
      <div className="lg:col-span-7 rounded-xl border border-border bg-card p-4 space-y-3 h-[540px] flex flex-col">
        <div className="flex items-center justify-between pb-2.5 border-b border-border/60 shrink-0">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Histórico de Disparos Resend ({logs.length})
          </h3>
          {logs.length > 0 && (
            <Button
              size="sm"
              variant="ghost"
              onClick={onClearLogs}
              className="h-7 text-[11px] text-muted-foreground hover:text-rose-400 gap-1"
            >
              <Trash2 className="h-3 w-3" /> Limpar
            </Button>
          )}
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto space-y-1.5 pr-1 font-mono text-[11px]">
          {logs.length === 0 ? (
            <div className="h-full flex items-center justify-center text-xs font-sans text-muted-foreground">
              Nenhum e-mail enviado ainda.
            </div>
          ) : (
            logs.map((log) => (
              <div
                key={log.id}
                className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg border border-border/50 bg-background/40"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {log.ok ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                  ) : (
                    <XCircle className="h-3.5 w-3.5 text-rose-400 shrink-0" />
                  )}
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-foreground font-medium truncate">{log.recipient_email}</span>
                      <span className="text-[10px] text-muted-foreground/70">[{log.source}]</span>
                    </div>
                    <div className="text-[10px] text-muted-foreground truncate">
                      {log.step_label ? `${log.step_label} · ` : ""}
                      {log.subject}
                    </div>
                    {log.error && <div className="text-[10px] text-rose-400 truncate">{log.error}</div>}
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <div className="text-[10px] text-muted-foreground">
                    {new Date(log.sent_at).toLocaleString("pt-BR", {
                      day: "2-digit",
                      month: "2-digit",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </div>
                  {log.resend_id && (
                    <div className="text-[9px] text-emerald-400/80 truncate max-w-[110px]" title={log.resend_id}>
                      {log.resend_id}
                    </div>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
