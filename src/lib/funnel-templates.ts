/** Modelos iniciais do Criador de Funis: blocos em linha, ligados da esquerda para a direita. */

export type FunnelTemplate = { id: string; name: string; description: string; steps: [type: string, label: string][] };

export const FUNNEL_TEMPLATES: FunnelTemplate[] = [
  {
    id: "vsl",
    name: "Funil de VSL",
    description: "Anúncio, VSL, checkout, upsell e obrigado.",
    steps: [["facebook-ads", "Facebook Ads"], ["vsl", "VSL"], ["checkout", "Checkout"], ["upsell", "Upsell"], ["thankyou", "Obrigado"]],
  },
  {
    id: "quiz",
    name: "Funil de Quiz",
    description: "Anúncio, quiz, página de vendas e checkout.",
    steps: [["tiktok-ads", "TikTok Ads"], ["quiz", "Quiz"], ["sales-page", "Página de Vendas"], ["checkout", "Checkout"], ["thankyou", "Obrigado"]],
  },
  {
    id: "lead",
    name: "Captura e e-mail",
    description: "Anúncio, opt-in, e-mail e página de vendas.",
    steps: [["facebook-ads", "Facebook Ads"], ["optin", "Opt-in"], ["email", "E-mail"], ["sales-page", "Página de Vendas"], ["checkout", "Checkout"]],
  },
  {
    id: "launch",
    name: "Lançamento com webinar",
    description: "Captura, webinar, vendas, order bump e área de membros.",
    steps: [["instagram", "Instagram"], ["optin", "Opt-in"], ["webinar", "Webinar"], ["checkout", "Checkout"], ["orderbump", "Order Bump"], ["members-area", "Área de Membros"]],
  },
];

export type TemplateNode = { id: string; type: "funnel"; position: { x: number; y: number }; data: { label: string; type: string } };
export type TemplateEdge = { id: string; source: string; target: string; sourceHandle: string; targetHandle: string; type: "funnel"; data: { label: string } };

/** Monta os blocos e ligações do modelo; `seed` deixa os ids únicos por uso. */
export function buildTemplate(t: FunnelTemplate, seed: string | number = Date.now(), gap = 300): { nodes: TemplateNode[]; edges: TemplateEdge[] } {
  const nodes = t.steps.map(([type, label], i) => ({
    id: `${type}-${seed}-${i}`,
    type: "funnel" as const,
    position: { x: i * gap, y: 0 },
    data: { label, type },
  }));
  const edges = nodes.slice(1).map((n, i) => ({
    id: `e-${seed}-${i}`,
    source: nodes[i].id,
    target: n.id,
    sourceHandle: "right-source",
    targetHandle: "left-target",
    type: "funnel" as const,
    data: { label: "" },
  }));
  return { nodes, edges };
}
