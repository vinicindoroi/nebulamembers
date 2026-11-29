export type StripeAlert = { code: string; title: string; message: string };
export const ACCOUNT_ALERT_CODES = ["charges_disabled", "payouts_disabled", "account_restricted", "requirements_due"];
export const CONNECTION_ALERT_CODES = ["key_invalid", "charges_permission", "stripe_unavailable"];

export function accountAlerts(account: {
  charges_enabled?: boolean;
  payouts_enabled?: boolean;
  requirements?: { disabled_reason?: string | null; currently_due?: string[] };
} | null): StripeAlert[] {
  if (!account) return [];
  const alerts: StripeAlert[] = [];
  if (account.charges_enabled === false) alerts.push({ code: "charges_disabled", title: "Stripe: pagamentos desativados", message: "A Stripe informou que sua conta não pode receber pagamentos. Abra sua conta Stripe e confira as ações exigidas." });
  if (account.payouts_enabled === false) alerts.push({ code: "payouts_disabled", title: "Stripe: saques desativados", message: "A Stripe informou que os saques da sua conta estão desativados. Confira as pendências diretamente na Stripe." });
  if (account.requirements?.disabled_reason) alerts.push({ code: "account_restricted", title: "Stripe: restrição na conta", message: "A Stripe informou uma restrição na conta. Confira o motivo e as ações necessárias no painel da Stripe." });
  if (account.requirements?.currently_due?.length) alerts.push({ code: "requirements_due", title: "Stripe: informações pendentes", message: "A Stripe exige informações ou documentos da sua conta. Regularize as pendências para evitar restrições." });
  return alerts;
}

export function connectionAlert(status: number): StripeAlert | null {
  if (status === 401) return { code: "key_invalid", title: "Stripe: conexão interrompida", message: "A Stripe recusou sua chave de acesso. Isso não confirma bloqueio da conta; reconecte uma chave restrita válida em Configurações." };
  if (status === 403) return { code: "charges_permission", title: "Stripe: permissão de leitura ausente", message: "Sua chave não permite consultar pagamentos. Libere a leitura de Charges na chave restrita da Stripe." };
  if (status === 0 || status >= 500) return { code: "stripe_unavailable", title: "Stripe: consulta indisponível", message: "Não foi possível consultar a Stripe. Pode ser uma falha temporária de conexão ou do serviço; isso não confirma bloqueio da conta." };
  return null;
}