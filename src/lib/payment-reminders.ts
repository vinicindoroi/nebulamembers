/** Payment reminders for installment-paid mentorships. Pure helpers shared by admin and student screens. */

export type PaymentReminder = {
  id: string;
  user_id: string;
  label: string;
  amount: number | null;
  due_date: string; // YYYY-MM-DD
  note: string | null;
  paid_at: string | null;
  unblocked_at?: string | null;
  created_at?: string;
};

export type ReminderStatus = "paid" | "overdue" | "today" | "soon" | "upcoming";

/** Days before the due date when the reminder starts showing on the student's panel. */
export const STUDENT_NOTICE_DAYS = 5;
/** Days ahead the admin dashboard lists open reminders. */
export const ADMIN_NOTICE_DAYS = 7;

const pad = (n: number) => String(n).padStart(2, "0");
export const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Whole days from `today` to `due` (both YYYY-MM-DD). Negative when overdue. */
export function daysUntil(due: string, today: string) {
  const a = Date.UTC(+due.slice(0, 4), +due.slice(5, 7) - 1, +due.slice(8, 10));
  const b = Date.UTC(+today.slice(0, 4), +today.slice(5, 7) - 1, +today.slice(8, 10));
  return Math.round((a - b) / 86400000);
}

export function reminderStatus(r: Pick<PaymentReminder, "due_date" | "paid_at">, today: string, soonDays = STUDENT_NOTICE_DAYS): ReminderStatus {
  if (r.paid_at) return "paid";
  const d = daysUntil(r.due_date, today);
  if (d < 0) return "overdue";
  if (d === 0) return "today";
  if (d <= soonDays) return "soon";
  return "upcoming";
}

/** Same day `months` later, clamped to the last day of the target month (31 Jan + 1 → 28/29 Feb). */
export function addMonths(date: string, months: number) {
  const y = +date.slice(0, 4), m = +date.slice(5, 7) - 1, d = +date.slice(8, 10);
  const target = new Date(Date.UTC(y, m + months, 1));
  const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  return `${target.getUTCFullYear()}-${pad(target.getUTCMonth() + 1)}-${pad(Math.min(d, last))}`;
}

/** Monthly installments "Parcela i/N" starting at `firstDue`. `startAt` lets the admin skip parcels already paid. */
export function buildInstallments(opts: { count: number; firstDue: string; amount: number | null; startAt?: number; note?: string | null }) {
  const count = Math.max(1, Math.min(60, Math.floor(opts.count)));
  const startAt = Math.max(1, Math.min(count, Math.floor(opts.startAt ?? 1)));
  const rows: Array<{ label: string; due_date: string; amount: number | null; note: string | null }> = [];
  for (let i = startAt; i <= count; i++) {
    rows.push({
      label: count === 1 ? "Pagamento" : `Parcela ${i}/${count}`,
      due_date: addMonths(opts.firstDue, i - startAt),
      amount: opts.amount,
      note: opts.note?.trim() || null,
    });
  }
  return rows;
}

/** Open reminders the student should see now: overdue, due today or within the notice window. */
export function studentVisibleReminders(list: PaymentReminder[], today: string) {
  return list
    .filter((r) => !r.paid_at && daysUntil(r.due_date, today) <= STUDENT_NOTICE_DAYS)
    .sort((a, b) => a.due_date.localeCompare(b.due_date));
}

/** Open reminders for the admin dashboard: overdue first, then due within ADMIN_NOTICE_DAYS. */
export function adminDueReminders(list: PaymentReminder[], today: string) {
  return list
    .filter((r) => !r.paid_at && daysUntil(r.due_date, today) <= ADMIN_NOTICE_DAYS)
    .sort((a, b) => a.due_date.localeCompare(b.due_date));
}

export function formatBRL(v: number | null | undefined) {
  if (v == null) return "";
  return v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export function formatDue(date: string) {
  return `${date.slice(8, 10)}/${date.slice(5, 7)}/${date.slice(0, 4)}`;
}

export function dueLabel(r: Pick<PaymentReminder, "due_date" | "paid_at">, today: string) {
  if (r.paid_at) return "Pago";
  const d = daysUntil(r.due_date, today);
  if (d < 0) return d === -1 ? "Venceu ontem" : `Venceu há ${-d} dias`;
  if (d === 0) return "Vence hoje";
  if (d === 1) return "Vence amanhã";
  return `Vence em ${d} dias`;
}

/** Pix key shown on the payment lock screen. */
export const PIX_KEY = "vinicio.bf@hotmail.com";

/** True when this unpaid installment locks the member area: from the due date on, until paid or unblocked by an admin. */
export function isBlocking(r: Pick<PaymentReminder, "due_date" | "paid_at" | "unblocked_at">, today: string) {
  return !r.paid_at && !r.unblocked_at && daysUntil(r.due_date, today) <= 0;
}

export function blockingReminders<T extends Pick<PaymentReminder, "due_date" | "paid_at" | "unblocked_at">>(list: T[], today: string) {
  return list.filter((r) => isBlocking(r, today));
}

/** All unpaid installments, including future dues and administratively unblocked members. */
export function pendingRevenue(list: Pick<PaymentReminder, "user_id" | "amount" | "paid_at" | "due_date">[], today: string) {
  let cents = 0;
  let overdueCents = 0;
  let installments = 0;
  let missingAmounts = 0;
  const members = new Set<string>();
  for (const r of list) {
    if (r.paid_at) continue;
    installments++;
    members.add(r.user_id);
    if (r.amount == null || !Number.isFinite(r.amount)) { missingAmounts++; continue; }
    const amount = Math.round(r.amount * 100);
    cents += amount;
    if (daysUntil(r.due_date, today) < 0) overdueCents += amount;
  }
  return { total: cents / 100, overdue: overdueCents / 100, installments, members: members.size, missingAmounts };
}

export function pendingRevenueByMember(list: Pick<PaymentReminder, "user_id" | "amount" | "paid_at" | "due_date">[], today: string) {
  const groups = new Map<string, typeof list>();
  for (const r of list) {
    if (r.paid_at) continue;
    const group = groups.get(r.user_id) ?? [];
    group.push(r);
    groups.set(r.user_id, group);
  }
  return Array.from(groups, ([userId, rows]) => ({ userId, ...pendingRevenue(rows, today) }))
    .sort((a, b) => b.total - a.total || a.userId.localeCompare(b.userId));
}

/** Group members share installments by label/value; dates may differ between copied schedules. */
export function groupedPendingRevenue(list: PaymentReminder[], today: string, groupOf: Record<string, string>) {
  const buckets = new Map<string, { groupId: string | null; memberIds: Set<string>; rows: Map<string, PaymentReminder> }>();
  const occurrences = new Map<string, number>();
  for (const r of list) {
    if (r.paid_at) continue;
    const groupId = groupOf[r.user_id] || null;
    const key = groupId ? `group:${groupId}` : `member:${r.user_id}`;
    const bucket = buckets.get(key) ?? { groupId, memberIds: new Set<string>(), rows: new Map<string, PaymentReminder>() };
    bucket.memberIds.add(r.user_id);
    const signature = JSON.stringify([r.label.trim().toLowerCase(), r.amount == null ? null : Math.round(r.amount * 100)]);
    const occurrenceKey = JSON.stringify([r.user_id, signature]);
    const occurrence = occurrences.get(occurrenceKey) ?? 0;
    occurrences.set(occurrenceKey, occurrence + 1);
    const installmentKey = groupId ? `${signature}:${occurrence}` : r.id;
    const existing = bucket.rows.get(installmentKey);
    if (!existing || r.due_date < existing.due_date) bucket.rows.set(installmentKey, r);
    buckets.set(key, bucket);
  }
  const details = Array.from(buckets, ([key, bucket]) => ({
    key, groupId: bucket.groupId, memberIds: Array.from(bucket.memberIds),
    ...pendingRevenue(Array.from(bucket.rows.values()), today),
  })).sort((a, b) => b.total - a.total || a.key.localeCompare(b.key));
  const rows = Array.from(buckets.values()).flatMap((bucket) => Array.from(bucket.rows.values()));
  return { summary: pendingRevenue(rows, today), details };
}
