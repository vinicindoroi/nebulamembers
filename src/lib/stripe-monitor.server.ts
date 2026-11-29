import { supabaseAdmin as db } from "@/integrations/supabase/client.server";
import { decryptStripeKey } from "./stripe-crypto.server";
import { createStripeReader, StripeError } from "./stripe-api.server";
import { accountAlerts, connectionAlert, ACCOUNT_ALERT_CODES, CONNECTION_ALERT_CODES, type StripeAlert } from "./stripe-alerts";

export async function monitorStripe(userId: string, ciphertext: string) {
  const key = await decryptStripeKey(ciphertext);
  const { stripeGet } = createStripeReader();
  const observed: string[] = [];
  const alerts: StripeAlert[] = [];
  const checks = await Promise.allSettled([
    stripeGet(key, "/charges", [["limit", "1"]]),
    stripeGet(key, "/account"),
  ]);
  const charges = checks[0];
  const account = checks[1];
  if (charges?.status === "fulfilled") observed.push(...CONNECTION_ALERT_CODES);
  else if (charges?.status === "rejected") {
    const status = charges.reason instanceof StripeError ? charges.reason.status : 0;
    const alert = connectionAlert(status);
    if (alert) { observed.push(...CONNECTION_ALERT_CODES); alerts.push(alert); }
  }
  if (account?.status === "fulfilled") {
    observed.push(...ACCOUNT_ALERT_CODES, "account_permission");
    alerts.push(...accountAlerts(account.value));
  } else if (account?.status === "rejected" && account.reason instanceof StripeError && account.reason.status === 403) {
    observed.push("account_permission");
    alerts.push({ code: "account_permission", title: "Stripe: monitoramento de bloqueios limitado", message: "Sua chave não permite consultar Account. Ative a leitura dessa seção na Stripe para detectar restrições de pagamentos e saques." });
  }
  // Do not apply observations from a key replaced/disconnected during the request.
  const now = new Date().toISOString();
  const { data: current, error: updateError } = await db.from("student_stripe_connections")
    .update({ monitor_checked_at: now }).eq("user_id", userId).eq("key_ciphertext", ciphertext).select("user_id");
  if (updateError) throw new Error("Não foi possível guardar a verificação Stripe.");
  if (!current?.length) return;
  const activeCodes = alerts.map((a) => a.code);
  const resolved = observed.filter((code) => !activeCodes.includes(code));
  if (resolved.length) {
    const { error } = await db.from("student_stripe_alerts").update({ active: false, resolved_at: now })
      .eq("user_id", userId).eq("active", true).in("code", resolved);
    if (error) throw new Error("Não foi possível atualizar os alertas Stripe.");
  }
  for (const alert of alerts) {
    const { data: existing, error: readError } = await db.from("student_stripe_alerts").select("id")
      .eq("user_id", userId).eq("code", alert.code).eq("active", true).maybeSingle();
    if (readError) throw new Error("Não foi possível consultar os alertas Stripe.");
    const { error } = existing
      ? await db.from("student_stripe_alerts").update({ last_seen_at: now }).eq("id", existing.id)
      : await db.from("student_stripe_alerts").insert({ user_id: userId, ...alert });
    if (error && error.code !== "23505") throw new Error("Não foi possível guardar o alerta Stripe.");
  }
}