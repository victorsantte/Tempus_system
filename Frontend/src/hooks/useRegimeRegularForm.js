import { useCallback, useMemo, useState } from 'react';
import { exigeAliquotasNominais, montarPayloadRegimeRegular } from '../utils/regimeRegular';

let sequenciaItem = 0;

function novoIdItem() {
  sequenciaItem += 1;
  return `item-${Date.now()}-${sequenciaItem}`;
}

export function agoraLocal() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function itemVazio() {
  return {
    chave: novoIdItem(),
    tipo: 'produto',
    ncm: '',
    nbs: '',
    cst: '',
    cClassTrib: '',
    baseCalculo: '',
    quantidade: '',
    unidade: '',
    temImpostoSeletivo: false,
    impostoSeletivo: { cst: '', cClassTrib: '', baseCalculo: '', quantidade: '', unidade: '', impostoInformado: '' },
    aliquotas: { cbs: '', ibsEstadual: '', ibsMunicipal: '', adValorem: '' },
  };
}

function raizVazia() {
  return { dhFatoGerador: agoraLocal(), municipio: '', uf: '', tpDoc: '55' };
}

// Estado de nível raiz, lista de itens e resultado do Regime Regular.
// Fica fora do componente de página para que outro formulário (Simples
// Nacional) use um hook próprio ao lado, sem compartilhar estado.
export function useRegimeRegularForm() {
  const [raiz, setRaiz] = useState(raizVazia);
  const [itens, setItens] = useState(() => [itemVazio()]);
  const [resultado, setResultado] = useState(null);

  const aliquotasObrigatorias = useMemo(
    () => exigeAliquotasNominais(raiz.dhFatoGerador),
    [raiz.dhFatoGerador]
  );

  const atualizarRaiz = useCallback((campo, valor) => {
    setRaiz((atual) => ({ ...atual, [campo]: campo === 'uf' ? String(valor).toUpperCase() : valor }));
  }, []);

  const atualizarItem = useCallback((chave, campo, valor) => {
    setItens((atual) => atual.map((item) => (item.chave === chave ? { ...item, [campo]: valor } : item)));
  }, []);

  const atualizarImpostoSeletivo = useCallback((chave, campo, valor) => {
    setItens((atual) =>
      atual.map((item) =>
        item.chave === chave
          ? { ...item, impostoSeletivo: { ...item.impostoSeletivo, [campo]: valor } }
          : item
      )
    );
  }, []);

  const atualizarAliquota = useCallback((chave, campo, valor) => {
    setItens((atual) =>
      atual.map((item) =>
        item.chave === chave ? { ...item, aliquotas: { ...item.aliquotas, [campo]: valor } } : item
      )
    );
  }, []);

  const adicionarItem = useCallback(() => {
    setItens((atual) => [...atual, itemVazio()]);
  }, []);

  const removerItem = useCallback((chave) => {
    setItens((atual) => (atual.length <= 1 ? atual : atual.filter((item) => item.chave !== chave)));
  }, []);

  const resetar = useCallback(() => {
    setRaiz(raizVazia());
    setItens([itemVazio()]);
    setResultado(null);
  }, []);

  const montarPayload = useCallback(
    () => montarPayloadRegimeRegular({ ...raiz, itens }),
    [raiz, itens]
  );

  return {
    raiz,
    itens,
    resultado,
    setResultado,
    aliquotasObrigatorias,
    atualizarRaiz,
    atualizarItem,
    atualizarImpostoSeletivo,
    atualizarAliquota,
    adicionarItem,
    removerItem,
    resetar,
    montarPayload,
  };
}
