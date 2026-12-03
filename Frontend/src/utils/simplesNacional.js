// Monta o payload (OperacaoSimplesInput) da calculadora do Simples Nacional
// (IBS/CBS/IS) a partir do estado do formulário. Função pura, sem React.

function decimal(valor, casas = 2) {
  if (valor === '' || valor === null || valor === undefined) return undefined;
  const n = Number(valor);
  if (!Number.isFinite(n)) return undefined;
  return n.toFixed(casas);
}

function aliquota(valor) {
  if (valor === '' || valor === null || valor === undefined) return undefined;
  const n = Number(valor);
  return Number.isFinite(n) ? String(n) : undefined;
}

export function dataHoje() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function montarPayloadSimplesNacional({ data, tpDoc, CRT, itens = [] }) {
  const itensMontados = itens.map((item, indice) => {
    const servico = item.tipo === 'servico';

    return {
      numero: indice + 1,
      cAtivSN: item.cAtivSN,
      cClassTrib: item.cClassTrib,
      ncm: servico ? undefined : item.ncm,
      nbs: servico ? item.nbs : undefined,
      baseCalculo: decimal(item.baseCalculo),
      valorImpostoSeletivo: decimal(item.valorImpostoSeletivo) ?? '0.00',
      pIBSSN: aliquota(item.pIBSSN),
      pCBSSN: aliquota(item.pCBSSN),
    };
  });

  return {
    id: crypto.randomUUID(),
    versao: '2.0.0',
    data: data,
    tpDoc: tpDoc,
    CRT: CRT,
    itens: itensMontados.map((item) =>
      Object.fromEntries(Object.entries(item).filter(([, v]) => v !== undefined && v !== ''))
    ),
  };
}
