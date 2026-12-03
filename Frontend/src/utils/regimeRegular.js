// Monta o payload (OperacaoInput) da calculadora do Regime Regular (IBS/CBS/IS)
// a partir do estado do formulário. Função pura, sem dependência de React.

const FUSO_PADRAO = '-03:00';

function numero(valor) {
  if (valor === '' || valor === null || valor === undefined) return undefined;
  const n = Number(valor);
  return Number.isFinite(n) ? n : undefined;
}

export function paraIsoComOffset(valor) {
  if (!valor) return undefined;
  const base = String(valor).length === 16 ? `${valor}:00` : String(valor);
  return `${base}${FUSO_PADRAO}`;
}

export function anoDoFatoGerador(valor) {
  const ano = Number(String(valor || '').slice(0, 4));
  return Number.isInteger(ano) && ano > 0 ? ano : null;
}

export function exigeAliquotasNominais(valor) {
  const ano = anoDoFatoGerador(valor);
  return ano !== null && ano >= 2027;
}

// Remove recursivamente strings vazias, null e undefined; descarta objetos que
// ficaram sem nenhum campo.
function semVazios(valor) {
  if (Array.isArray(valor)) return valor.map(semVazios);
  if (valor && typeof valor === 'object') {
    const limpo = {};
    Object.entries(valor).forEach(([chave, v]) => {
      if (v === '' || v === null || v === undefined) return;
      const filho = semVazios(v);
      if (filho !== undefined) limpo[chave] = filho;
    });
    return Object.keys(limpo).length === 0 ? undefined : limpo;
  }
  return valor;
}

export function montarPayloadRegimeRegular({ dhFatoGerador, municipio, uf, tpDoc, itens = [] }) {
  const usarAliquotas = exigeAliquotasNominais(dhFatoGerador);

  const itensMontados = itens.map((item, indice) => {
    const servico = item.tipo === 'servico';
    const is = item.impostoSeletivo || {};
    const aliquota = item.aliquotas || {};

    return {
      numero: indice + 1,
      ncm: servico ? undefined : item.ncm,
      nbs: servico ? item.nbs : undefined,
      cst: item.cst,
      cClassTrib: item.cClassTrib,
      baseCalculo: item.temImpostoSeletivo ? undefined : numero(item.baseCalculo),
      quantidade: numero(item.quantidade),
      unidade: item.unidade,
      impostoSeletivo: item.temImpostoSeletivo
        ? {
            cst: is.cst,
            cClassTrib: is.cClassTrib,
            baseCalculo: numero(is.baseCalculo),
            quantidade: numero(is.quantidade),
            unidade: is.unidade,
            impostoInformado: numero(is.impostoInformado),
          }
        : undefined,
      aliquotasNominais: usarAliquotas
        ? {
            cbs: numero(aliquota.cbs),
            ibsEstadual: numero(aliquota.ibsEstadual),
            ibsMunicipal: numero(aliquota.ibsMunicipal),
            impostoSeletivo: item.temImpostoSeletivo
              ? { adValorem: numero(aliquota.adValorem) }
              : undefined,
          }
        : undefined,
    };
  });

  return semVazios({
    id: crypto.randomUUID(),
    versao: '1.0.0',
    dhFatoGerador: paraIsoComOffset(dhFatoGerador),
    municipio: numero(municipio),
    uf: String(uf || '').trim().toUpperCase(),
    tpDoc: numero(tpDoc),
    itens: itensMontados,
  });
}
