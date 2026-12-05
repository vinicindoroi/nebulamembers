import { useMemo, useState } from "react";
import { Copy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { buildFlowImplementationPrompt, type MailFlowRecord } from "@/lib/mailmkt/core";

export function MailPromptPanel({ flows, selectedFlowId, onSelectFlow }: { flows: MailFlowRecord[]; selectedFlowId: string | null; onSelectFlow: (id: string) => void }) {
  const flow = flows.find((f) => f.id === selectedFlowId) ?? flows[0] ?? null;
  const [notes, setNotes] = useState("");
  const prompt = useMemo(() => (flow ? buildFlowImplementationPrompt(flow, notes) : ""), [flow, notes]);
  if (!flow) return <p className="text-sm text-muted-foreground">Crie um fluxo primeiro.</p>;
  return (
    <div className="space-y-4 max-w-4xl">
      <div>
        <h2 className="text-base font-semibold">Prompt de implementação</h2>
        <p className="text-xs text-muted-foreground">Copie e cole na IA do seu projeto. Ela implementa os e-mails, atrasos e condições no seu próprio código — sem custo aqui.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Select value={flow.id} onValueChange={onSelectFlow}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>{flows.map((f) => <SelectItem key={f.id} value={f.id}>{f.name}</SelectItem>)}</SelectContent>
        </Select>
        <Button onClick={() => { navigator.clipboard.writeText(prompt); toast.success("Prompt copiado!"); }}>
          <Copy className="h-4 w-4 mr-1.5" /> Copiar prompt
        </Button>
      </div>
      <Textarea placeholder="Observação opcional (ex: dispare quando o pagamento for aprovado no checkout)" value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
      <pre className="max-h-[60vh] overflow-auto rounded-xl border border-border bg-background/60 p-4 text-xs whitespace-pre-wrap">{prompt}</pre>
    </div>
  );
}
