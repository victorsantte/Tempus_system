import { useCallback, useState } from 'react';
import { dataHoje, montarPayloadSimplesNacional } from '../utils/simplesNacional';

let sequenciaItem = 0;

function novoIdItem() {
  sequenciaItem += 1;
  return `sn-item-${Date.now()}-${sequenciaItem}`;
}

export function itemVazioSN() {
  return {
    chave: novoIdItem(),
    tipo: 'produto',
    cAtivSN: '',
    cClassTrib: '',
    ncm: '',
    nbs: '',
    baseCalculo: '',
    valorImpostoSeletivo: '',
    pIBSSN: '',
    pCBSSN: '',
  };
}

function raizVazia() {
  return { data: dataHoje(), tpDoc: '55', CRT: '1' };
}

// Estado de nível raiz e lista de itens do formulário do Simples Nacional.
export function useSimplesNacionalForm() {
  const [raiz, setRaiz] = useState(raizVazia);
  const [itens, setItens] = useState(() => [itemVazioSN()]);

  const atualizarRaiz = useCallback((campo, valor) => {
    setRaiz((atual) => ({ ...atual, [campo]: valor }));
  }, []);

  const atualizarItem = useCallback((chave, campo, valor) => {
    setItens((atual) => atual.map((item) => (item.chave === chave ? { ...item, [campo]: valor } : item)));
  }, []);

  const adicionarItem = useCallback(() => {
    setItens((atual) => [...atual, itemVazioSN()]);
  }, []);

  const removerItem = useCallback((chave) => {
    setItens((atual) => (atual.length <= 1 ? atual : atual.filter((item) => item.chave !== chave)));
  }, []);

  const resetar = useCallback(() => {
    setRaiz(raizVazia());
    setItens([itemVazioSN()]);
  }, []);

  // Repopula o formulário com o payload_entrada de uma simulação salva.
  const carregar = useCallback((payload) => {
    const entrada = payload && typeof payload === 'object' ? payload : {};
    const lista = Array.isArray(entrada.itens) ? entrada.itens : [];
    setRaiz({
      data: entrada.data || dataHoje(),
      tpDoc: entrada.tpDoc != null ? String(entrada.tpDoc) : '55',
      CRT: entrada.CRT != null ? String(entrada.CRT) : '1',
    });
    setItens(
      lista.length
        ? lista.map((item = {}) => ({
            ...itemVazioSN(),
            tipo: item.nbs && !item.ncm ? 'servico' : 'produto',
            cAtivSN: item.cAtivSN || '',
            cClassTrib: item.cClassTrib || '',
            ncm: item.ncm || '',
            nbs: item.nbs || '',
            baseCalculo: item.baseCalculo != null ? String(item.baseCalculo) : '',
            valorImpostoSeletivo:
              item.valorImpostoSeletivo != null ? String(item.valorImpostoSeletivo) : '',
            pIBSSN: item.pIBSSN != null ? String(item.pIBSSN) : '',
            pCBSSN: item.pCBSSN != null ? String(item.pCBSSN) : '',
          }))
        : [itemVazioSN()]
    );
  }, []);

  const montarPayload = useCallback(
    () => montarPayloadSimplesNacional({ ...raiz, itens }),
    [raiz, itens]
  );

  return {
    raiz,
    itens,
    atualizarRaiz,
    atualizarItem,
    adicionarItem,
    removerItem,
    resetar,
    carregar,
    montarPayload,
  };
}
