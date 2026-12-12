// Descobre quais etapas do funil representam "pagamento gerado" e "pagamento aprovado".
// Os membros dão nomes livres às etapas (Compra_Aprovada, Venda paga, Purchase...),
// então o reconhecimento é por palavras; sem nenhuma correspondência, vale a regra
// mostrada na tela: a última etapa da lista é o pagamento aprovado.

export interface ConversionStepDef {
  key: string;
  label: string;
}

function normalizedStepName(step: ConversionStepDef) {
  return `${step.key} ${step.label}`
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_");
}

const PAID = /(?:^|_)(?:aprovad[oa]s?|pag[oa]s?|pagou|paid|approved|purchase|purchased|comprou|vendeu|venda_(?:feita|realizada|confirmada)|compra_(?:feita|realizada|confirmada|concluida))(?:_|$)/;
const GENERATED = /checkout|pagamento_iniciado|iniciou_pagamento|gerou_pagamento|gerado/;

export function resolveConversionSteps(stepDefs: ConversionStepDef[]) {
  const reversed = [...stepDefs].reverse();
  const last = stepDefs[stepDefs.length - 1];
  const paidStep = reversed.find((step) => PAID.test(normalizedStepName(step))) ?? last;
  const generatedStep = reversed.find((step) => step !== paidStep && GENERATED.test(normalizedStepName(step)));

  return {
    paidKey: paidStep?.key ?? null,
    generatedKey: generatedStep?.key ?? paidStep?.key ?? "pagamento_aprovado",
  };
}
