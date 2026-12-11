import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CalendarClock, CalendarPlus, Clock, Loader2, MessageSquareText, RotateCcw, Users, Video, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { useAdmin } from "@/hooks/use-admin";
import { Calendar } from "@/components/ui/calendar";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ptBR } from "date-fns/locale";
import { syncBookingToGoogle } from "@/lib/google-calendar.functions";
import {
  fetchScheduleConfig, slotsForDay, weekKey, fmtTime, fmtDate, ymdFromLocal,
  type Booking,
} from "@/lib/mentor-schedule";
import { normalizeTasks, pendingFeedback, type CallNotes } from "@/lib/call-feedback";
import { CallFeedbackCard } from "@/components/schedule/CallFeedbackCard";
import { PastCallItem } from "@/components/schedule/PastCallItem";
import { WaitlistToggle } from "@/components/schedule/WaitlistToggle";

import { EmptyState, PageHeader } from "@/components/members/PageHeader";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { buildCallIcs, countdownLabel, nextOpenDays } from "@/lib/schedule-ui";
async function fetchMemberSchedule(userId: string) {
  const cfgPromise = fetchScheduleConfig();
  const busyPromise = cfgPromise.then((cfg) => {
    const from = new Date();
    const to = new Date(Date.now() + ((cfg.settings?.max_days_ahead ?? 30) + 1) * 86400_000);
    return supabase.rpc("mentor_busy_slots", { _from: from.toISOString(), _to: to.toISOString() });
  });

  // Tudo que não depende das configurações começa ao mesmo tempo; só os horários ocupados aguardam o prazo da agenda.
  const [cfg, acc, b, m, w, fb, nt, wl, gc] = await Promise.all([
    cfgPromise,
    supabase.rpc("can_access_mentor_schedule", {}),
    busyPromise,
    supabase.from("mentor_bookings").select("*").eq("user_id", userId).order("starts_at", { ascending: false }),
    supabase.rpc("mentor_my_booked_weeks"),
    supabase.from("mentor_call_feedback").select("booking_id, rating").eq("user_id", userId),
    supabase.from("mentor_call_notes").select("booking_id, summary, tasks, updated_at"),
    supabase.from("mentor_waitlist").select("user_id").eq("user_id", userId).maybeSingle(),
    supabase.rpc("my_group_bookings"),
  ]);
  if (acc.error || b.error || m.error) throw acc.error || b.error || m.error;

  return {
    settings: cfg.settings,
    availability: cfg.availability,
    extras: cfg.extras,
    blockedSlots: cfg.blockedSlots,
    allowed: !!acc.data,
    groupCalls: (gc.data ?? []) as { id: string; starts_at: string; ends_at: string; booked_by: string }[],
    ratings: Object.fromEntries((fb.data ?? []).map((x) => [x.booking_id, x.rating])),
    notesMap: Object.fromEntries((nt.data ?? []).map((x) => [x.booking_id, { booking_id: x.booking_id, summary: x.summary ?? "", tasks: normalizeTasks(x.tasks), updated_at: x.updated_at }])) as Record<string, CallNotes>,
    onWaitlist: !!wl.data,
    usedWeeks: new Set(((w.data ?? []) as { week_start: string }[]).map((x) => String(x.week_start).slice(0, 10))),
    busy: new Set((b.data ?? []).map((x) => new Date(x.starts_at).getTime())),
    mine: (m.data ?? []) as Booking[],
  };
}

export const Route = createFileRoute("/_app/schedule")({
  head: () => ({
    meta: [
      { title: "Agendar call — Nebula Members" },
      { name: "description", content: "Escolha o dia e horário da sua call com o mentor." },
      { property: "og:title", content: "Agendar call — Nebula Members" },
      { property: "og:description", content: "Escolha o dia e horário da sua call com o mentor." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SchedulePage,
});

function SchedulePage() {
  const { user } = useAuth();
  const { isAdmin } = useAdmin();
  const [day, setDay] = useState<Date | undefined>();
  const [slot, setSlot] = useState<Date | null>(null);
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [waitlistOverride, setWaitlistOverride] = useState<boolean | null>(null);
  const [cancelId, setCancelId] = useState<string | null>(null);
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const scheduleQuery = useQuery({
    queryKey: ["member-schedule", user?.id],
    enabled: !!user,
    queryFn: () => fetchMemberSchedule(user!.id),
    staleTime: 15_000,
    gcTime: 5 * 60_000,
    refetchInterval: 20_000,
  });
  const load = useCallback(async () => { await scheduleQuery.refetch(); }, [scheduleQuery.refetch]);

  // O cache abre a tela imediatamente ao voltar; o canal e o React Query mantêm os horários atualizados.
  useEffect(() => {
    if (!user) return;
    const ch = supabase.channel("mentor-schedule-room")
      .on("broadcast", { event: "changed" }, () => { void load(); })
      .subscribe();
    channelRef.current = ch;
    return () => {
      supabase.removeChannel(ch);
      channelRef.current = null;
    };
  }, [user?.id, load]);

  const data = scheduleQuery.data;
  const settings = data?.settings ?? null;
  const availability = data?.availability ?? [];
  const extras = data?.extras ?? [];
  const blockedSlots = data?.blockedSlots ?? [];
  const busy = data?.busy ?? new Set<number>();
  const mine = data?.mine ?? [];
  const usedWeeks = data?.usedWeeks ?? new Set<string>();
  const allowed = data?.allowed ?? true;
  const ratings = data?.ratings ?? {};
  const notesMap = data?.notesMap ?? {};
  const onWaitlist = waitlistOverride ?? data?.onWaitlist ?? false;
  const groupCalls = data?.groupCalls ?? [];

  useEffect(() => {
    if (waitlistOverride !== null && data?.onWaitlist === waitlistOverride) setWaitlistOverride(null);
  }, [data?.onWaitlist, waitlistOverride]);

  useEffect(() => {
    if (slot && busy.has(slot.getTime())) {
      toast.warning("Esse horário acabou de ser reservado por outro aluno. Escolha outro.");
      setSlot(null);
    }
  }, [busy]);

  const notifyOthers = () => channelRef.current?.send({ type: "broadcast", event: "changed", payload: {} });

  const tz = settings?.timezone ?? "America/Sao_Paulo";
  // Call cancelada pelo mentor: o aluno pode remarcar sem a antecedência mínima.
  const makeup = mine.some((b) => b.status === "cancelled" && (b as Booking & { makeup_pending?: boolean }).makeup_pending);
  const effSettings = settings && makeup ? { ...settings, min_notice_hours: 0 } : settings;
  const freeSlots = (ymd: string) =>
    effSettings ? slotsForDay(ymd, effSettings, availability, new Date(), extras, blockedSlots).filter((d) => !busy.has(d.getTime()) && !usedWeeks.has(weekKey(d, effSettings.timezone ?? "America/Sao_Paulo"))) : [];
  const daySlots = day ? freeSlots(ymdFromLocal(day)) : [];
  const upcoming = mine.filter((b) => b.status === "booked" && new Date(b.ends_at) > new Date());
  const past = mine.filter((b) => !upcoming.includes(b));
  const toRate = pendingFeedback(mine, new Set(Object.keys(ratings)));

  async function book() {
    if (!slot) return;
    setSaving(true);
    const { data: newId, error } = await supabase.rpc("book_mentor_call", { _starts_at: slot.toISOString(), _notes: notes || undefined });
    setSaving(false);
    if (error) { void load(); return toast.error(error.message); }
    toast.success("Call agendada!");
    if (newId) syncBookingToGoogle({ data: { bookingId: newId as string } }).catch(() => {});
    setSlot(null); setNotes(""); setDay(undefined);
    load(); notifyOthers();
  }
  async function cancel(id: string) {
    setCancelId(null);
    const { error } = await supabase.rpc("cancel_mentor_booking", { _id: id });
    if (error) return toast.error(error.message);
    toast.success("Call cancelada.");
    syncBookingToGoogle({ data: { bookingId: id } }).catch(() => {});
    load(); notifyOthers();
  }

  if (scheduleQuery.isError && !data) {
    return (
      <EmptyState
        icon={CalendarClock}
        title="Não foi possível carregar a agenda"
        text="Verifique sua conexão e tente de novo."
        action={<Button variant="outline" onClick={() => void load()}><RotateCcw className="h-4 w-4" /> Tentar novamente</Button>}
      />
    );
  }
  if (scheduleQuery.isPending)
    return (
      <div className="mx-auto max-w-5xl space-y-6" aria-hidden>
        <div className="h-20 w-2/3 animate-pulse rounded-2xl bg-foreground/[0.05]" />
        <div className="grid gap-4 lg:grid-cols-[auto_1fr]">
          <div className="h-96 w-full animate-pulse rounded-2xl bg-foreground/[0.05] lg:w-[26rem]" />
          <div className="h-96 animate-pulse rounded-2xl bg-foreground/[0.04]" />
        </div>
      </div>
    );

  const today = new Date(); today.setHours(0, 0, 0, 0);
  const lastDay = new Date(today.getTime() + (settings?.max_days_ahead ?? 30) * 86400_000);
  const quickDays = allowed && settings?.enabled && upcoming.length === 0
    ? nextOpenDays(today, settings?.max_days_ahead ?? 30, (d) => freeSlots(ymdFromLocal(d)).length, 7)
    : [];

  return (
    <div className="mx-auto max-w-5xl space-y-8 animate-fade-up">
      <div>
        <PageHeader
          icon={CalendarClock}
          eyebrow="Mentoria"
          title="Agendamento"
          subtitle="Escolha o dia e o horário da sua call com o mentor. Você pode ter uma call marcada por vez — assim que ela terminar, já pode agendar a próxima a partir da semana seguinte."
          className="!mb-0"
        />
        {makeup && upcoming.length === 0 && (
          <p className="mt-4 rounded-lg border border-primary/30 bg-primary/10 px-4 py-3 text-sm text-primary">
            Sua call foi cancelada pelo mentor. Você pode remarcar em qualquer horário livre a partir de amanhã.
          </p>
        )}
      </div>

      {toRate && user && (
        <CallFeedbackCard
          key={toRate.id}
          bookingId={toRate.id}
          userId={user.id}
          label={new Date(toRate.starts_at).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: tz })}
          onDone={load}
        />
      )}

      {upcoming.length > 0 && (
        <section className="space-y-3">
          <h2 className="nb-eyebrow">Sua próxima call</h2>
          {upcoming.map((b) => (
            <UpcomingCall key={b.id} booking={b} tz={tz} onCancel={() => setCancelId(b.id)} />
          ))}
        </section>
      )}

      {groupCalls.length > 0 && (
        <section className="space-y-3">
          <h2 className="nb-eyebrow">Call do seu grupo</h2>
          {groupCalls.map((b) => (
            <div key={b.id} className="sch-row">
              <div className="flex items-center gap-4">
                <DateTile date={b.starts_at} tz={tz} />
                <div>
                  <p className="font-semibold first-letter:uppercase">{fmtDate(b.starts_at, tz)}</p>
                  <p className="flex items-center gap-1.5 text-sm text-muted-foreground"><Users className="h-3.5 w-3.5" /> {fmtTime(b.starts_at, tz)} – {fmtTime(b.ends_at, tz)} · marcada por {b.booked_by}</p>
                </div>
              </div>
              <CallLinkButton bookingId={b.id} startsAt={b.starts_at} endsAt={b.ends_at} />
            </div>
          ))}
        </section>
      )}

      {!allowed ? (
        <EmptyState icon={CalendarClock} title="Agendamento exclusivo da mentoria individual" text="Seu plano atual não inclui calls com o mentor." />
      ) : !settings?.enabled ? (
        <div className="nb-empty">
          <p className="font-semibold text-foreground">Os agendamentos estão fechados no momento</p>
          <p className="mt-1 text-sm text-muted-foreground">Volte mais tarde ou entre na lista de espera para ser avisado.</p>
          {isAdmin && <span className="mt-2 block text-primary">Você é admin: abra em Admin → Agendamentos → Disponibilidade → "Abrir agendamentos".</span>}
        </div>
      ) : upcoming.length > 0 ? (
        <p className="sch-note">Você pode ter uma call marcada por vez. Para escolher outro horário, cancele a call acima.</p>
      ) : (
        <section className="sch-book grid overflow-hidden lg:grid-cols-[auto_minmax(0,1fr)]">
          {quickDays.length > 0 && (
            <div className="sch-quick lg:col-span-2">
              <span className="shrink-0 text-xs font-semibold text-muted-foreground">Próximos dias livres</span>
              <div className="no-scrollbar flex gap-2 overflow-x-auto">
                {quickDays.map(({ date, count }) => {
                  const selected = day ? ymdFromLocal(day) === ymdFromLocal(date) : false;
                  return (
                    <button key={date.getTime()} type="button" className="sch-day" aria-pressed={selected} onClick={() => { setDay(date); setSlot(null); }}>
                      <span className="text-[11px] font-semibold uppercase tracking-wider opacity-70">{date.toLocaleDateString("pt-BR", { weekday: "short" }).replace(".", "")}</span>
                      <span className="text-lg font-bold leading-none">{date.getDate()}</span>
                      <span className="text-[11px] opacity-70">{count} {count === 1 ? "horário" : "horários"}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          <div className="border-b border-border p-5 sm:p-7 lg:border-b-0 lg:border-r">
            <StepLabel n={1} label="Escolha o dia" done={!!day} />
            <div className="mt-5 flex justify-center">
              <Calendar
                mode="single"
                locale={ptBR}
                selected={day}
                onSelect={(d) => { setDay(d); setSlot(null); }}
                startMonth={today}
                endMonth={lastDay}
                disabled={(d) => d < today || d > lastDay || freeSlots(ymdFromLocal(d)).length === 0}
                modifiers={{ mine: (d) => upcoming.some((b) => ymdFromLocal(new Date(b.starts_at)) === ymdFromLocal(d)) }}
                modifiersClassNames={{ mine: "[&_button]:ring-2 [&_button]:ring-primary" }}
                className="bg-transparent p-0 pointer-events-auto [--cell-size:2.75rem] sm:[--cell-size:3.5rem] xl:[--cell-size:4rem] [&_.rdp-caption_label]:text-base [&_.rdp-caption_label]:capitalize [&_.rdp-day]:text-base"
              />
            </div>
            <div className="mt-5 flex flex-wrap justify-center gap-4 text-xs text-muted-foreground">
              <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-foreground" /> Disponível</span>
              <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-muted-foreground/30" /> Indisponível</span>
              <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-primary" /> Selecionado</span>
            </div>
          </div>

          <div className="flex min-w-0 flex-col p-5 sm:p-7">
            <StepLabel n={2} label="Escolha o horário" done={!!slot} />
            <div className="mt-5 flex-1 space-y-5">
              {!day ? (
                <div className="flex h-full min-h-48 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border p-8 text-center">
                  <CalendarClock className="h-8 w-8 text-muted-foreground" />
                  <p className="text-sm text-muted-foreground">Selecione um dia no calendário para ver os horários livres.</p>
                </div>
              ) : (
                <>
                  <div className="flex items-baseline justify-between gap-3">
                    <h3 className="text-lg font-semibold first-letter:uppercase">{day.toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long" })}</h3>
                    {daySlots.length > 0 && <span className="shrink-0 text-xs text-muted-foreground">{daySlots.length} {daySlots.length === 1 ? "horário" : "horários"}</span>}
                  </div>
                  {daySlots.length === 0 ? (
                    <p className="rounded-lg bg-muted p-4 text-sm text-muted-foreground">Sem horários livres neste dia.</p>
                  ) : (
                    periodGroups(daySlots, tz).map(([label, items]) => (
                      <div key={label} className="space-y-2">
                        <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">{label}</p>
                        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 xl:grid-cols-5">
                          {items.map((d) => (
                            <button key={d.getTime()} type="button" className="sch-slot" aria-pressed={slot?.getTime() === d.getTime()} onClick={() => setSlot(d)}>
                              {fmtTime(d, tz)}
                            </button>
                          ))}
                        </div>
                      </div>
                    ))
                  )}
                </>
              )}

              {slot && (
                <div className="sch-confirm space-y-3">
                  <StepLabel n={3} label="Confirme" done={false} />
                  <p className="text-sm">
                    <span className="font-semibold first-letter:uppercase">{fmtDate(slot, tz)}</span> · {fmtTime(slot, tz)} – {fmtTime(new Date(slot.getTime() + settings.slot_minutes * 60000), tz)}
                  </p>
                  <Textarea placeholder="Sobre o que você quer falar? (opcional)" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={1000} />
                  <Button onClick={book} disabled={saving} className="h-11 w-full">
                    {saving && <Loader2 className="h-4 w-4 animate-spin" />} Confirmar agendamento
                  </Button>
                </div>
              )}
            </div>
            <div className="mt-6 space-y-1 border-t border-border pt-4">
              {settings.instructions && <p className="whitespace-pre-line text-xs text-muted-foreground">{settings.instructions}</p>}
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><Clock className="h-3 w-3" /> Horários no fuso de Brasília · {settings.slot_minutes} min por call</p>
            </div>
          </div>
        </section>
      )}

      {allowed && settings?.enabled && upcoming.length === 0 && user && (
        <WaitlistToggle userId={user.id} joined={onWaitlist} onChange={(joined) => { setWaitlistOverride(joined); void load(); }} />
      )}

      <ConfirmDialog
        open={!!cancelId}
        title="Cancelar esta call?"
        description="O horário volta a ficar livre para outros alunos."
        confirmLabel="Cancelar call"
        cancelLabel="Manter"
        onConfirm={() => { if (cancelId) void cancel(cancelId); }}
        onCancel={() => setCancelId(null)}
      />

      {past.length > 0 && (
        <section className="space-y-2">
          <h2 className="nb-eyebrow">Histórico · {past.length} {past.length === 1 ? "call" : "calls"}</h2>
          {past.map((b) => (
            <PastCallItem key={b.id} startsAt={b.starts_at} status={b.status} tz={tz} notes={notesMap[b.id]} rating={ratings[b.id]} />
          ))}
        </section>
      )}
    </div>
  );
}

function DateTile({ date, tz }: { date: string | Date; tz: string }) {
  const d = new Date(date);
  const part = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("pt-BR", { timeZone: tz, ...o }).format(d);
  return (
    <span className="sch-date" aria-hidden>
      <span className="sch-date-month">{part({ month: "short" }).replace(".", "")}</span>
      <span className="sch-date-day">{part({ day: "2-digit" })}</span>
    </span>
  );
}

function UpcomingCall({ booking, tz, onCancel }: { booking: Booking; tz: string; onCancel: () => void }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const iv = setInterval(() => setNow(new Date()), 30_000); return () => clearInterval(iv); }, []);
  const live = now >= new Date(booking.starts_at) && now <= new Date(booking.ends_at);
  const addToCalendar = () => {
    const ics = buildCallIcs({
      id: booking.id,
      start: booking.starts_at,
      end: booking.ends_at,
      title: "Call de mentoria — Nebula",
      description: `O link da call aparece na aba Agendamento 5 minutos antes.${booking.notes ? `\n\nPauta: ${booking.notes}` : ""}`,
    });
    const url = URL.createObjectURL(new Blob([ics], { type: "text/calendar;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "call-mentoria.ics";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  };
  return (
    <div className="sch-next" data-live={live || undefined}>
      <div className="flex min-w-0 items-center gap-4">
        <DateTile date={booking.starts_at} tz={tz} />
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2">
            <span className="inline-block text-lg font-semibold first-letter:uppercase">{fmtDate(booking.starts_at, tz)}</span>
            <span className="sch-countdown">{live ? "Acontecendo agora" : countdownLabel(booking.starts_at, now)}</span>
          </p>
          <p className="text-sm text-muted-foreground">{fmtTime(booking.starts_at, tz)} – {fmtTime(booking.ends_at, tz)} · horário de Brasília</p>
          {booking.notes && (
            <p className="mt-1.5 flex items-start gap-1.5 text-sm text-muted-foreground">
              <MessageSquareText className="mt-0.5 h-3.5 w-3.5 shrink-0" /> <span className="line-clamp-2">{booking.notes}</span>
            </p>
          )}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <CallLinkButton bookingId={booking.id} startsAt={booking.starts_at} endsAt={booking.ends_at} />
        <Button size="sm" variant="outline" onClick={addToCalendar}><CalendarPlus className="h-4 w-4" /> Adicionar à agenda</Button>
        <Button size="sm" variant="ghost" onClick={onCancel} className="text-muted-foreground hover:text-red-400"><X className="h-4 w-4" /> Cancelar</Button>
      </div>
    </div>
  );
}

function StepLabel({ n, label, done }: { n: number; label: string; done: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="sch-step" data-done={done || undefined}>{n}</span>
      <span className="text-sm font-semibold">{label}</span>
    </div>
  );
}

function periodGroups(slots: Date[], tz: string): [string, Date[]][] {
  const groups: Record<string, Date[]> = { Manhã: [], Tarde: [], Noite: [] };
  for (const d of slots) {
    const h = Number(new Intl.DateTimeFormat("en-US", { hour: "numeric", hourCycle: "h23", timeZone: tz }).format(d));
    groups[h < 12 ? "Manhã" : h < 18 ? "Tarde" : "Noite"].push(d);
  }
  return Object.entries(groups).filter(([, v]) => v.length > 0);
}

/** Shows the call link only from 5 min before start until the end (enforced server-side). */
function CallLinkButton({ bookingId, startsAt, endsAt }: { bookingId: string; startsAt: string; endsAt: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());
  const opens = new Date(startsAt).getTime() - 5 * 60000;
  const open = now >= opens && now <= new Date(endsAt).getTime();
  useEffect(() => { const iv = setInterval(() => setNow(Date.now()), 30000); return () => clearInterval(iv); }, []);
  useEffect(() => {
    if (!open) { setUrl(null); return; }
    supabase.rpc("my_call_link", { _booking_id: bookingId }).then(({ data }) => setUrl((data as string | null) ?? null));
  }, [open, bookingId, now]);
  if (url) return <Button asChild size="sm"><a href={url} target="_blank" rel="noreferrer"><Video className="h-4 w-4" /> Entrar na call</a></Button>;
  return (
    <span className="self-center text-xs text-muted-foreground">
      {open ? "Aguardando link do mentor" : "Link liberado 5 min antes"}
    </span>
  );
}
