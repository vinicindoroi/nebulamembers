// Plain-Portuguese reading of a Meta Status issue for members (traffic managers / advertisers).
// Pure and deterministic: no AI translation. Meta's own English text stays available unchanged,
// so nothing here can invent a cause; the summary only restates phrases we recognise.

import type { MetaStatusIssue } from "./meta-status";

/** How likely the issue touches someone who runs Meta ads. */
export type MetaRelevance = "ads" | "maybe" | "low";

type Entry = { name: string; impact: string; tip?: string; relevance: MetaRelevance };

const TIP_REPORTING = "Evite pausar, escalar ou cortar campanhas com base nos números de agora. Espere normalizar.";
const TIP_EDITING = "Se der erro ao publicar, espere alguns minutos e tente de novo, sem duplicar a campanha.";
const TIP_DELIVERY = "Acompanhe gasto e entrega, mas não mexa em orçamento por causa de uma queda repentina.";

export const META_PRODUCTS: Record<string, string> = {
  "ads-manager": "Gerenciador de Anúncios",
  "marketing-api": "API de Marketing",
  "fbs": "Meta Business Suite",
  "ig-boost": "Impulsionar no Instagram",
  "ctx": "Anúncios de mensagem",
  "catalog": "Catálogo de produtos",
  "fb-ig-shops": "Lojas do Facebook e Instagram",
  "facebook-login": "Login com Facebook",
  "graph-api": "Graph API",
  "admin-center": "Central de administração",
  "whatsapp-business-api": "WhatsApp Business (API)",
  "messenger": "Messenger (API)",
  "ig-messenger": "Mensagens do Instagram (API)",
  "audience-network": "Audience Network",
  "ads-transparency": "Biblioteca de Anúncios",
  "data-transparency": "Transparência de dados",
  "device-manager": "Dispositivos Meta Horizon",
};

const CATALOG: Record<string, Entry> = {
  "ads-manager/ads creation and editing": { name: "Criar e editar anúncios", impact: "Publicar, duplicar ou editar campanhas pode dar erro ou demorar.", tip: TIP_EDITING, relevance: "ads" },
  "ads-manager/ads delivery": { name: "Entrega dos anúncios", impact: "Seus anúncios podem gastar menos, parar ou entregar de forma irregular.", tip: TIP_DELIVERY, relevance: "ads" },
  "ads-manager/ads reporting": { name: "Relatórios de anúncios", impact: "Gasto, resultados e métricas podem aparecer atrasados ou errados no Gerenciador.", tip: TIP_REPORTING, relevance: "ads" },
  "marketing-api/ads creation and editing api": { name: "Criar e editar pela API", impact: "Ferramentas que mexem nas campanhas pela API, como as Regras Automáticas daqui, podem falhar.", tip: TIP_EDITING, relevance: "ads" },
  "marketing-api/ads insights api": { name: "Métricas pela API", impact: "Números puxados por ferramentas, como a aba Campanhas e o ROAS daqui, podem vir atrasados ou incompletos.", tip: TIP_REPORTING, relevance: "ads" },
  "fbs/ads creation and management": { name: "Anúncios pelo Business Suite", impact: "Criar ou gerenciar anúncios pelo Business Suite pode dar erro. O Gerenciador de Anúncios é outro serviço.", relevance: "maybe" },
  "fbs/inbox": { name: "Caixa de entrada", impact: "Mensagens do Facebook e Instagram podem atrasar ou não aparecer no Business Suite.", relevance: "maybe" },
  "fbs/sharing and content management": { name: "Publicar posts", impact: "Agendar ou publicar posts pelo Business Suite pode falhar.", relevance: "low" },
  "ig-boost/ads creation": { name: "Criar impulsionamento", impact: "Impulsionar posts direto pelo Instagram pode dar erro.", relevance: "maybe" },
  "ig-boost/ads delivery": { name: "Entrega do impulsionamento", impact: "Posts impulsionados pelo Instagram podem entregar menos.", relevance: "maybe" },
  "ig-boost/ads management and reporting": { name: "Resultados do impulsionamento", impact: "Resultados dos posts impulsionados podem aparecer atrasados.", relevance: "maybe" },
  "ctx/click to whatsapp": { name: "Anúncios para WhatsApp", impact: "Anúncios que abrem conversa no WhatsApp podem não abrir ou não contar os resultados.", tip: TIP_REPORTING, relevance: "ads" },
  "ctx/click to messenger": { name: "Anúncios para Messenger", impact: "Anúncios que abrem conversa no Messenger podem não abrir ou não contar os resultados.", relevance: "ads" },
  "ctx/click to instagram": { name: "Anúncios para o Direct", impact: "Anúncios que abrem conversa no Direct podem não abrir ou não contar os resultados.", relevance: "ads" },
  "ctx/multidestination": { name: "Anúncios com vários destinos", impact: "Anúncios que deixam a pessoa escolher onde conversar podem falhar.", relevance: "ads" },
  "catalog/batch api": { name: "Atualização do catálogo", impact: "Mudanças de preço e estoque no catálogo podem atrasar. Afeta anúncios de catálogo.", relevance: "maybe" },
  "catalog/feed api": { name: "Feed do catálogo", impact: "A leitura do feed de produtos pode atrasar. Afeta anúncios de catálogo.", relevance: "maybe" },
  "facebook-login/platform status": { name: "Entrar com Facebook", impact: "Entrar com Facebook em sites e apps pode falhar, inclusive conectar sua conta de anúncios aqui.", relevance: "maybe" },
  "graph-api/platform status": { name: "Integrações com a Meta", impact: "Ferramentas que conversam com a Meta, inclusive as daqui, podem falhar ou ficar lentas.", relevance: "maybe" },
  "audience-network/monetization manager": { name: "Painel de monetização", impact: "Afeta quem ganha dinheiro exibindo anúncios da Meta em apps e sites. Suas campanhas não dependem disso.", relevance: "low" },
  "audience-network/revenue reporting": { name: "Relatório de receita", impact: "Afeta o relatório de quem ganha dinheiro exibindo anúncios da Meta em apps e sites. Seus relatórios de anúncio não dependem disso.", relevance: "low" },
};

const DEFAULT_BY_ORG: Partial<Record<string, Entry>> = {
  "whatsapp-business-api": { name: "", impact: "Mensagens enviadas por API ou sistemas de atendimento no WhatsApp podem atrasar ou falhar.", relevance: "maybe" },
  "messenger": { name: "", impact: "Respostas automáticas e sistemas de atendimento no Messenger podem falhar.", relevance: "maybe" },
  "ig-messenger": { name: "", impact: "Respostas automáticas e sistemas de atendimento no Direct podem falhar.", relevance: "maybe" },
  "admin-center": { name: "", impact: "Gerenciar contas, acessos e segurança pela Central pode dar erro.", relevance: "maybe" },
  "fb-ig-shops": { name: "", impact: "Afeta lojas e vendas feitas dentro do Facebook e Instagram.", relevance: "low" },
  "ads-transparency": { name: "", impact: "A Biblioteca de Anúncios pode ficar fora ou incompleta. Afeta a espionagem de anúncios, não suas campanhas.", relevance: "low" },
  "data-transparency": { name: "", impact: "Ferramentas de pesquisa da Meta. Não afeta anúncios.", relevance: "low" },
  "device-manager": { name: "", impact: "Óculos e headsets Meta. Não afeta anúncios.", relevance: "low" },
};

// Recognised phrases from Meta's notices → short Portuguese symptoms. Order = reading order.
const SYMPTOMS: [RegExp, string][] = [
  [/time ?outs?|timing out|not loading|unable to (load|access)|can(not|'t) (load|access)/i, "lentidão ou erro ao carregar"],
  [/\breporting\b|\breports?\b|\bmetrics\b|\binsights\b|data (is |may be )?(delayed|missing|inaccurate)/i, "números atrasados ou errados nos relatórios"],
  [/deliver(y|ing)/i, "entrega dos anúncios afetada"],
  [/\b(creat|edit|publish)(ing|e|ion)?\b/i, "erro ao criar ou editar"],
  [/log ?in|sign ?in|authenticat/i, "dificuldade para entrar"],
  [/payment|billing|charg(e|ing)|invoice/i, "problema em pagamentos ou cobranças"],
  [/review|approv(al|e)|rejected/i, "anúncios demorando para serem aprovados"],
  [/messag(e|es|ing)|inbox|webhook/i, "mensagens atrasando ou falhando"],
  [/latenc|slow|delay/i, "lentidão"],
  [/error|fail(ure|ing|s)?/i, "erros"],
];

const PROGRESS: [RegExp, string][] = [
  [/resolved|has been fixed|back to normal|fully recovered/i, "A Meta diz que já foi resolvido."],
  [/(fix|mitigation) (has been |was )?(deployed|implemented|applied)|monitoring|recover(ing|y)/i, "A correção já foi aplicada e a Meta está acompanhando."],
  [/identified|root cause (has been |was )?found/i, "A Meta já achou a causa e está corrigindo."],
  [/investigat|aware|looking into|working (on|to)/i, "A Meta já sabe e está investigando."],
];

/** Short Portuguese restatement of Meta's notice, or null when nothing in it is recognised. */
export function summarizeMetaProblem(text: string | null | undefined): string | null {
  if (!text) return null;
  const found: string[] = [];
  for (const [re, pt] of SYMPTOMS) {
    if (re.test(text) && !found.includes(pt)) found.push(pt);
    if (found.length === 2) break;
  }
  // "erros" / "lentidão" add nothing next to a more specific symptom.
  const symptoms = found.length > 1 ? found.filter((s) => s !== "erros" && s !== "lentidão") : found;
  const who = /\bsome (users|people|customers|advertisers|businesses)|a small number|subset/i.test(text) ? "Parte dos usuários" : "Usuários";
  const progress = PROGRESS.find(([re]) => re.test(text))?.[1] ?? null;
  const parts: string[] = [];
  if (symptoms.length) parts.push(`${who} com ${symptoms.join(" e ")}.`);
  if (progress) parts.push(progress);
  return parts.length ? parts.join(" ") : null;
}

export type MetaIssueExplained = {
  title: string;
  product: string;
  /** What is happening, from Meta's notice; null when Meta gave no recognisable detail. */
  happening: string | null;
  /** What this service is and what changes for the member. */
  impact: string;
  tip: string | null;
  relevance: MetaRelevance;
};

export function explainMetaIssue(issue: Pick<MetaStatusIssue, "orgId" | "product" | "service" | "problem">): MetaIssueExplained {
  const entry = CATALOG[`${issue.orgId}/${issue.service.trim().toLowerCase()}`] ?? DEFAULT_BY_ORG[issue.orgId];
  return {
    title: entry?.name || issue.service,
    product: META_PRODUCTS[issue.orgId] ?? issue.product,
    happening: summarizeMetaProblem(issue.problem),
    impact: entry?.impact ?? "Esse serviço da Meta está com problema. Se algo ligado a ele falhar, espere e tente de novo mais tarde.",
    tip: entry?.tip ?? null,
    relevance: entry?.relevance ?? "maybe",
  };
}

const RANK: Record<MetaRelevance, number> = { ads: 0, maybe: 1, low: 2 };
/** Issues that touch ads first, then by severity (input order kept otherwise). */
export function sortForMembers<T extends Pick<MetaStatusIssue, "severity">>(items: { issue: T; info: MetaIssueExplained }[]) {
  return [...items].sort((a, b) => RANK[a.info.relevance] - RANK[b.info.relevance] || Number(b.issue.severity === "critical") - Number(a.issue.severity === "critical"));
}

/** Header line: how many issues and whether any touches ads. */
export function metaStatusHeadline(relevances: MetaRelevance[]): { title: string; note: string | null } {
  const n = relevances.length;
  const title = `${n} ${n === 1 ? "serviço da Meta com problema" : "serviços da Meta com problema"}`;
  const ads = relevances.filter((r) => r === "ads").length;
  if (ads > 0) return { title, note: ads === n ? (n === 1 ? "pode afetar seus anúncios" : "podem afetar seus anúncios") : `${ads} pode${ads === 1 ? "" : "m"} afetar seus anúncios` };
  if (relevances.every((r) => r === "low")) return { title, note: "nenhum ligado às suas campanhas" };
  return { title, note: null };
}
