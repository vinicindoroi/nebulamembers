import { useState } from "react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import type { DateRange } from "react-day-picker";
import { CalendarDays } from "lucide-react";
import { Calendar } from "@/components/ui/calendar";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { localDateString, type CampaignPeriod } from "@/lib/campaign-period";
import { validateRange } from "@/lib/stripe-sales";

export function CampaignPeriodPicker({ period, from, to, onPeriod, onCustom }: {
  period: CampaignPeriod; from: string; to: string;
  onPeriod: (period: CampaignPeriod) => void;
  onCustom: (from: string, to: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<DateRange>();
  const error = draft?.from && draft.to ? validateRange(draft.from.getTime() / 1000, draft.to.getTime() / 1000, Date.now() / 1000) : null;
  return <>
    <Select value={period} onValueChange={(value: CampaignPeriod) => {
      if (value === "custom") {
        setDraft({ from: new Date(`${from}T00:00:00`), to: new Date(`${to}T00:00:00`) });
        // Let the select restore focus before opening the date popover.
        setTimeout(() => setOpen(true), 100);
      } else onPeriod(value);
    }}>
      <SelectTrigger aria-label="Período das campanhas" className="w-[calc(50%-4px)] sm:w-40"><SelectValue /></SelectTrigger>
      <SelectContent>
        <SelectItem value="today">Hoje</SelectItem><SelectItem value="yesterday">Ontem</SelectItem>
        <SelectItem value="7d">7 dias</SelectItem><SelectItem value="30d">30 dias</SelectItem>
        <SelectItem value="custom">Personalizado</SelectItem>
      </SelectContent>
    </Select>
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild><Button variant="outline" className={period === "custom" ? "h-9 font-normal" : "h-9 w-9 p-0"} aria-label="Escolher datas" onClick={() => setDraft({ from: new Date(`${from}T00:00:00`), to: new Date(`${to}T00:00:00`) })}>
        <CalendarDays className="h-4 w-4" />{period === "custom" && <span>{format(new Date(`${from}T00:00:00`), "dd/MM/yyyy")} – {format(new Date(`${to}T00:00:00`), "dd/MM/yyyy")}</span>}
      </Button></PopoverTrigger>
      <PopoverContent align="start" className="w-auto max-w-[calc(100vw-2rem)] p-0 pointer-events-auto">
        <Calendar mode="range" locale={ptBR} selected={draft} onSelect={setDraft} defaultMonth={draft?.from} disabled={{ after: new Date() }} captionLayout="dropdown" className="pointer-events-auto" />
        <div className="space-y-2 border-t border-border p-3">
          {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
          <Button className="w-full" disabled={!draft?.from || !draft.to || !!error} onClick={() => {
            if (!draft?.from || !draft.to || error) return;
            onCustom(localDateString(draft.from), localDateString(draft.to)); setOpen(false);
          }}>Aplicar período</Button>
        </div>
      </PopoverContent>
    </Popover>
  </>;
}