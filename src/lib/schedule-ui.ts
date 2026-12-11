/** Ajudantes puros da tela de agendamento do aluno (contagem regressiva, .ics e atalhos de dia). */

/** "agora", "em 25 min", "em 3 h", "amanhã", "em 4 dias". */
export function countdownLabel(startsAt: Date | string, now: Date = new Date()): string {
  const ms = new Date(startsAt).getTime() - now.getTime();
  if (ms <= 0) return "agora";
  const min = Math.ceil(ms / 60_000);
  if (min < 60) return `em ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `em ${h} h`;
  const days = Math.round(h / 24);
  return days === 1 ? "amanhã" : `em ${days} dias`;
}

function icsDate(d: Date): string {
  return d
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}Z$/, "Z");
}

function icsText(s: string): string {
  return s
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

/** Evento de calendário (.ics) da call, para o aluno importar no Google/Apple/Outlook. */
export function buildCallIcs(opts: {
  id: string;
  start: Date | string;
  end: Date | string;
  title: string;
  description?: string;
  now?: Date;
}): string {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Nebula Members//Agenda//PT-BR",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:${opts.id}@nebula-members`,
    `DTSTAMP:${icsDate(opts.now ?? new Date())}`,
    `DTSTART:${icsDate(new Date(opts.start))}`,
    `DTEND:${icsDate(new Date(opts.end))}`,
    `SUMMARY:${icsText(opts.title)}`,
    ...(opts.description ? [`DESCRIPTION:${icsText(opts.description)}`] : []),
    "BEGIN:VALARM",
    "TRIGGER:-PT15M",
    "ACTION:DISPLAY",
    `DESCRIPTION:${icsText(opts.title)}`,
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return lines.join("\r\n") + "\r\n";
}

/** Próximos dias (a partir de `from`) que têm horário livre, até `limit` dias dentro de `maxDays`. */
export function nextOpenDays(
  from: Date,
  maxDays: number,
  hasSlots: (d: Date) => number,
  limit = 6,
): { date: Date; count: number }[] {
  const out: { date: Date; count: number }[] = [];
  const start = new Date(from);
  start.setHours(0, 0, 0, 0);
  for (let i = 0; i <= maxDays && out.length < limit; i++) {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    const count = hasSlots(d);
    if (count > 0) out.push({ date: d, count });
  }
  return out;
}
