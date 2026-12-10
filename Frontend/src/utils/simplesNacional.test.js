import { montarPayloadSimplesNacional, dataHoje } from './simplesNacional';

beforeAll(() => {
  global.crypto = { randomUUID: () => 'id-fixo' };
});

describe('dataHoje', () => {
  test('devolve a data local no formato aaaa-mm-dd', () => {
    jest.useFakeTimers().setSystemTime(new Date(2026, 11, 10, 15, 0));
    expect(dataHoje()).toBe('2026-12-10');
    jest.useRealTimers();
  });

  test('preenche mês e dia com zero à esquerda', () => {
    jest.useFakeTimers().setSystemTime(new Date(2027, 0, 5, 9, 0));
    expect(dataHoje()).toBe('2027-01-05');
    jest.useRealTimers();
  });
});

describe('montarPayloadSimplesNacional — sucesso', () => {
  test('produto com NCM, base calculada e alíquotas normalizadas', () => {
    const payload = montarPayloadSimplesNacional({
      data: '2026-12-10',
      tpDoc: '1',
      CRT: '1',
      itens: [
        {
          tipo: 'produto',
          cAtivSN: '123',
          cClassTrib: '000001',
          ncm: '12345678',
          nbs: '999999999',
          baseCalculo: '100',
          pIBSSN: '0.1000',
          pCBSSN: '0.005',
        },
      ],
    });

    expect(payload).toMatchObject({
      id: 'id-fixo',
      versao: '2.0.0',
      data: '2026-12-10',
      tpDoc: '1',
      CRT: '1',
    });
    expect(payload.itens).toEqual([
      {
        numero: 1,
        cAtivSN: '123',
        cClassTrib: '000001',
        ncm: '12345678',
        baseCalculo: '100.00',
        valorImpostoSeletivo: '0.00',
        pIBSSN: '0.1',
        pCBSSN: '0.005',
      },
    ]);
  });

  test('serviço troca ncm por nbs', () => {
    const payload = montarPayloadSimplesNacional({
      data: '2027-01-02',
      itens: [
        {
          tipo: 'servico',
          cAtivSN: '9',
          cClassTrib: '200001',
          ncm: '12345678',
          nbs: '123456789',
          baseCalculo: '50.5',
        },
      ],
    });
    expect(payload.itens[0].nbs).toBe('123456789');
    expect(payload.itens[0].ncm).toBeUndefined();
    expect(payload.itens[0].baseCalculo).toBe('50.50');
  });
});

describe('montarPayloadSimplesNacional — limites', () => {
  test('entrada mínima: sem itens e campos vazios', () => {
    const payload = montarPayloadSimplesNacional({ data: '', tpDoc: '', CRT: '', itens: [] });
    expect(payload.id).toBe('id-fixo');
    expect(payload.versao).toBe('2.0.0');
    expect(payload.itens).toEqual([]);
  });

  test('item vazio mantém numero e valorImpostoSeletivo padrão "0.00"', () => {
    const payload = montarPayloadSimplesNacional({ data: '2026-12-10', itens: [{}] });
    expect(payload.itens).toEqual([{ numero: 1, valorImpostoSeletivo: '0.00' }]);
  });

  test('valorImpostoSeletivo explícito é formatado com 2 casas', () => {
    const payload = montarPayloadSimplesNacional({
      data: '2026-12-10',
      itens: [{ baseCalculo: '1', valorImpostoSeletivo: '7.5' }],
    });
    expect(payload.itens[0].valorImpostoSeletivo).toBe('7.50');
    expect(payload.itens[0].baseCalculo).toBe('1.00');
  });

  test('valores não numéricos viram undefined e são descartados', () => {
    const payload = montarPayloadSimplesNacional({
      data: '2026-12-10',
      itens: [{ cClassTrib: '1', baseCalculo: 'abc', pIBSSN: 'x', pCBSSN: null }],
    });
    expect(payload.itens[0]).toEqual({ numero: 1, cClassTrib: '1', valorImpostoSeletivo: '0.00' });
  });

  test('não muta a entrada', () => {
    const entrada = {
      data: '2026-12-10',
      itens: [{ tipo: 'produto', ncm: '1', baseCalculo: '10' }],
    };
    const copia = JSON.parse(JSON.stringify(entrada));
    montarPayloadSimplesNacional(entrada);
    expect(entrada).toEqual(copia);
  });
});
