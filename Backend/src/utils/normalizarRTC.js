// Normaliza as respostas das calculadoras RTC (IBS/CBS/IS) da Receita Federal
// para um formato único consumido pelo Frontend.

const ESTADOS_OK = new Set(['CALCULADO', 'CALCULO_SIMULADO']);

function paraNumero(valor) {
  const n = Number(valor);
  return Number.isFinite(n) ? n : 0;
}

function formatar(valor) {
  return paraNumero(valor).toFixed(2);
}

function somar(...valores) {
  return formatar(valores.reduce((acc, v) => acc + paraNumero(v), 0));
}

function extrairErro(obj) {
  const primeiro = Array.isArray(obj.erros) ? obj.erros[0] : null;
  if (primeiro) {
    return {
      codigo: primeiro.code || null,
      mensagem: primeiro.detail || primeiro.title || 'Erro não detalhado pela calculadora.',
    };
  }
  return { codigo: null, mensagem: `Item em estado ${obj.estadoItem}.` };
}

function itemErro(obj) {
  return {
    numero: obj.nObj,
    status: 'erro',
    ibs: '0.00',
    cbs: '0.00',
    is: '0.00',
    total: '0.00',
    erro: extrairErro(obj),
  };
}

function normalizarRegimeRegular(respostaBruta) {
  const objetos = Array.isArray(respostaBruta?.objetos) ? respostaBruta.objetos : [];

  const itens = objetos.map((obj) => {
    if (!ESTADOS_OK.has(obj.estadoItem)) return itemErro(obj);

    const gIBSCBS = obj.tribCalc?.IBSCBS?.gIBSCBS;
    const ibs = gIBSCBS?.vIBS ?? '0.00';
    const cbs = gIBSCBS?.gCBS?.vCBS ?? '0.00';
    const is = obj.tribCalc?.IS?.vIS ?? '0.00';

    return {
      numero: obj.nObj,
      status: 'ok',
      ibs: formatar(ibs),
      cbs: formatar(cbs),
      is: formatar(is),
      total: somar(ibs, cbs, is),
      erro: null,
    };
  });

  const gIBS = respostaBruta?.total?.tribCalc?.IBSCBSTot?.gIBS?.vIBS ?? '0.00';
  const gCBS = respostaBruta?.total?.tribCalc?.IBSCBSTot?.gCBS?.vCBS ?? '0.00';
  const isTot = respostaBruta?.total?.tribCalc?.ISTot?.vIS ?? '0.00';

  return {
    itens,
    totais: {
      ibs: formatar(gIBS),
      cbs: formatar(gCBS),
      is: formatar(isTot),
      total: somar(gIBS, gCBS, isTot),
    },
  };
}

function normalizarSimplesNacional(respostaBruta) {
  const objetos = Array.isArray(respostaBruta?.objetos) ? respostaBruta.objetos : [];

  const itens = objetos.map((obj) => {
    if (!ESTADOS_OK.has(obj.estadoItem)) return itemErro(obj);

    const trib = obj.tribCalc || {};

    return {
      numero: obj.nObj,
      status: 'ok',
      ibs: formatar(trib.vIBSSN),
      cbs: formatar(trib.vCBSSN),
      is: formatar(trib.IS?.valor ?? '0.00'),
      total: formatar(trib.totalItem),
      erro: null,
    };
  });

  const total = respostaBruta?.total || {};

  return {
    itens,
    totais: {
      ibs: formatar(total.vIBSSNtot),
      cbs: formatar(total.vCBSSNtot),
      is: formatar(total.totalIs),
      total: formatar(total.totalTributos),
    },
  };
}

module.exports = { normalizarRegimeRegular, normalizarSimplesNacional };
