import { z } from "zod";

export const META_PERIODS = ["today", 7, 30, 90] as const;
export type MetaPeriod = (typeof META_PERIODS)[number];
export const metaPeriodSchema = z.union([z.literal("today"), z.literal(7), z.literal(30), z.literal(90)]);
export const accountSchema = z.object({ id: z.string().regex(/^act_\d+$/), name: z.string(), currency: z.string(), timezone_name: z.string(), account_status: z.number().optional() });
export type MetaAccount = z.infer<typeof accountSchema>;
const actionSchema = z.object({ action_type: z.string(), value: z.string() });
export const campaignSchema = z.object({ id: z.string(), name: z.string(), objective: z.string().optional(), effective_status: z.string() });
export const insightSchema = z.object({ campaign_id: z.string(), spend: z.string().optional(), impressions: z.string().optional(), inline_link_clicks: z.string().optional(), actions: z.array(actionSchema).optional(), action_values: z.array(actionSchema).optional() });

export function metaDateRange(period: MetaPeriod, timezone: string, now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  const value = (type: string) => parts.find((p) => p.type === type)?.value;
  const until = `${value("year")}-${value("month")}-${value("day")}`;
  const day = new Date(`${until}T12:00:00Z`);
  day.setUTCDate(day.getUTCDate() - (period === "today" ? 0 : period - 1));
  return { since: day.toISOString().slice(0, 10), until };
}

export function campaignMetrics(campaign: z.infer<typeof campaignSchema>, insight?: z.infer<typeof insightSchema>, complete = true) {
  const number = (value?: string) => value === undefined ? 0 : Number(value) || 0;
  const spend = number(insight?.spend);
  const impressions = number(insight?.impressions);
  const linkClicks = number(insight?.inline_link_clicks);
  // These purchase counters overlap: choose one, never sum aliases.
  const purchase = ["offsite_conversion.fb_pixel_purchase", "omni_purchase", "purchase"]
    .map((type) => insight?.actions?.find((action) => action.action_type === type)).find(Boolean);
  const purchaseValue = purchase ? insight?.action_values?.find((action) => action.action_type === purchase.action_type) : undefined;
  return {
    id: campaign.id, name: campaign.name, objective: campaign.objective ?? null,
    metricsAvailable: !!insight || complete,
    status: campaign.effective_status, spend, impressions, linkClicks,
    ctr: impressions ? linkClicks / impressions * 100 : 0,
    purchases: purchase ? number(purchase.value) : null,
    roas: purchaseValue && spend > 0 ? number(purchaseValue.value) / spend : null,
  };
}

export type MetaCampaign = ReturnType<typeof campaignMetrics>;
export interface MetaReport {
  account: MetaAccount;
  range: { since: string; until: string };
  campaigns: MetaCampaign[];
  partial: boolean;
  fetchedAt: string;
  warning: string | null;
  retryAt: string | null;
}

export const metaReportSchema = z.object({
  account: accountSchema,
  range: z.object({ since: z.string(), until: z.string() }),
  campaigns: z.array(z.object({ id: z.string(), name: z.string(), objective: z.string().nullable(), status: z.string(), metricsAvailable: z.boolean(), spend: z.number(), impressions: z.number(), linkClicks: z.number(), ctr: z.number(), purchases: z.number().nullable(), roas: z.number().nullable() })),
  partial: z.boolean(), fetchedAt: z.string(), warning: z.string().nullable(), retryAt: z.string().nullable(),
});

export function oauthStateValid(row: { user_id: string; expires_at: string } | null, userId: string, now = Date.now()) {
  return !!row && row.user_id === userId && Date.parse(row.expires_at) > now;
}

/** What the member pastes to connect their own Meta app. */
export const ownAppInputSchema = z.object({
  appId: z.string().trim().regex(/^\d{5,20}$/, "O ID do app tem só números. Copie de Configurações do app → Básico."),
  appSecret: z.string().trim().regex(/^[a-f0-9]{32}$/i, "A chave secreta tem 32 letras e números. Clique em Mostrar e copie inteira."),
  token: z.string().trim().regex(/^[A-Za-z0-9_-]{40,1024}$/, "O token parece incompleto. Copie o texto inteiro gerado pela Meta."),
}).strict();

export interface OwnAppTokenInfo {
  app_id?: string | undefined; application?: string | undefined; type?: string | undefined; is_valid?: boolean | undefined;
  expires_at?: number | undefined; data_access_expires_at?: number | undefined; scopes?: string[] | undefined;
  error?: { code?: number | undefined; message?: string | undefined } | undefined;
}
export type OwnAppTokenCheck =
  | { ok: false; error: string }
  | { ok: true; expiresAt: string | null; extend: boolean; canManage: boolean };

const OTHER_APP = "Esse token foi gerado em outro app. Ao gerar o token, escolha o mesmo app do ID informado.";

/** Decides whether a pasted token can be saved: valid, issued by the informed app and able to read ads. */
export function evaluateOwnAppToken(info: OwnAppTokenInfo, appId: string, now = Date.now()): OwnAppTokenCheck {
  // Meta answers a token from another app with is_valid=false plus an error, so check the app first.
  if (info.app_id && info.app_id !== appId) return { ok: false, error: OTHER_APP };
  if (!info.is_valid && !info.app_id && /\bapp(lication)?\b/i.test(info.error?.message ?? "")) return { ok: false, error: OTHER_APP };
  const expiresMs = info.expires_at ? info.expires_at * 1000 : null;
  if (!info.is_valid || (expiresMs !== null && expiresMs <= now)) return { ok: false, error: "Esse token não é válido ou já expirou. Gere um novo e cole de novo." };
  if (info.type !== "SYSTEM_USER" && info.type !== "USER") return { ok: false, error: "Esse não é um token de usuário. Gere o token no usuário do sistema (passo 6), não um token de página ou do app." };
  // Personal tokens also lose data access after ~90 days without the person using the app.
  if (info.data_access_expires_at && info.data_access_expires_at * 1000 <= now) return { ok: false, error: "Esse token perdeu o acesso aos dados da Meta. Gere um novo e cole de novo." };
  const scopes = info.scopes ?? [];
  if (!scopes.includes("ads_read")) return { ok: false, error: "Falta a permissão ads_read no token. Gere outro marcando ads_read e ads_management." };
  return {
    ok: true,
    expiresAt: expiresMs === null ? null : new Date(expiresMs).toISOString(),
    // Only personal tokens can be traded for the 60-day version; system-user tokens keep their own validity.
    extend: info.type === "USER" && expiresMs !== null,
    canManage: scopes.includes("ads_management"),
  };
}

/** Days until a connection stops working, or null when it never expires. Used for the renewal warning. */
export function daysUntilExpiry(expiresAt: string | null, now = Date.now()) {
  if (!expiresAt) return null;
  return Math.floor((Date.parse(expiresAt) - now) / 86_400_000);
}
