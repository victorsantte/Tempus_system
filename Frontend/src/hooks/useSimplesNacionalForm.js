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
    montarPayload,
  };
}
