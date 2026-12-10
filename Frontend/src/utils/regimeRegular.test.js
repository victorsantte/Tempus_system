import {
  paraIsoComOffset,
  anoDoFatoGerador,
  exigeAliquotasNominais,
  montarPayloadRegimeRegular,
} from './regimeRegular';

// jsdom não expõe crypto.randomUUID; o utilitário só precisa de um id estável nos testes.
beforeAll(() => {
  global.crypto = { randomUUID: () => 'id-fixo' };
});

describe('paraIsoComOffset', () => {
  test('adiciona segundos e offset -03:00 a datetime-local', () => {
    expect(paraIsoComOffset('2026-12-10T14:30')).toBe('2026-12-10T14:30:00-03:00');
  });

  test('mantém string que já traz segundos', () => {
    expect(paraIsoComOffset('2026-12-10T14:30:15')).toBe('2026-12-10T14:30:15-03:00');
  });

  test('valores vazios/nulos devolvem undefined', () => {
    expect(paraIsoComOffset('')).toBeUndefined();
    expect(paraIsoComOffset(null)).toBeUndefined();
    expect(paraIsoComOffset(undefined)).toBeUndefined();
  });
});

describe('anoDoFatoGerador', () => {
  test('extrai o ano de uma data completa', () => {
    expect(anoDoFatoGerador('2026-12-10T14:30')).toBe(2026);
    expect(anoDoFatoGerador('2030-01-01T00:00:00-03:00')).toBe(2030);
  });

  test('entradas vazias ou inválidas devolvem null', () => {
    expect(anoDoFatoGerador('')).toBeNull();
    expect(anoDoFatoGerador(null)).toBeNull();
    expect(anoDoFatoGerador(undefined)).toBeNull();
    expect(anoDoFatoGerador('abcd-ef')).toBeNull();
    expect(anoDoFatoGerador('0000-01-01')).toBeNull();
  });
});

describe('exigeAliquotasNominais', () => {
  test('a partir de 2027 exige alíquotas nominais', () => {
    expect(exigeAliquotasNominais('2027-01-01T00:00')).toBe(true);
    expect(exigeAliquotasNominais('2031-06-15T10:00')).toBe(true);
  });

  test('até 2026 não exige', () => {
    expect(exigeAliquotasNominais('2026-12-31T23:59')).toBe(false);
    expect(exigeAliquotasNominais('2025-01-01T00:00')).toBe(false);
  });

  test('data inválida devolve false', () => {
    expect(exigeAliquotasNominais('')).toBe(false);
    expect(exigeAliquotasNominais(null)).toBe(false);
  });
});

describe('montarPayloadRegimeRegular', () => {
  test('payload mínimo: aplica offset, caixa alta na UF e numera itens', () => {
    const payload = montarPayloadRegimeRegular({
      dhFatoGerador: '2026-12-10T14:30',
      municipio: '2611606',
      uf: ' pe ',
      tpDoc: '1',
      itens: [
        {
          tipo: 'produto',
          ncm: '12345678',
          cst: '000',
          cClassTrib: '000001',
          baseCalculo: '100.50',
          quantidade: '2',
          unidade: 'UN',
        },
      ],
    });

    expect(payload).toEqual({
      id: 'id-fixo',
      versao: '1.0.0',
      dhFatoGerador: '2026-12-10T14:30:00-03:00',
      municipio: 2611606,
      uf: 'PE',
      tpDoc: 1,
      itens: [
        {
          numero: 1,
          ncm: '12345678',
          cst: '000',
          cClassTrib: '000001',
          baseCalculo: 100.5,
          quantidade: 2,
          unidade: 'UN',
        },
      ],
    });
  });

  test('item de serviço usa nbs e omite ncm', () => {
    const payload = montarPayloadRegimeRegular({
      dhFatoGerador: '2026-01-05T09:00',
      itens: [
        {
          tipo: 'servico',
          nbs: '123456789',
          ncm: '99999999',
          cst: '200',
          cClassTrib: '200001',
          baseCalculo: '10',
        },
      ],
    });
    expect(payload.itens[0]).toMatchObject({ numero: 1, nbs: '123456789' });
    expect(payload.itens[0].ncm).toBeUndefined();
  });

  test('2027+ envia aliquotasNominais; 2026 não envia', () => {
    const item = {
      tipo: 'produto',
      ncm: '1',
      cst: '000',
      cClassTrib: '000001',
      aliquotas: { cbs: '8.8', ibsEstadual: '17.7', ibsMunicipal: '0' },
    };

    const de2026 = montarPayloadRegimeRegular({
      dhFatoGerador: '2026-12-31T23:00',
      itens: [item],
    });
    expect(de2026.itens[0].aliquotasNominais).toBeUndefined();

    const de2027 = montarPayloadRegimeRegular({
      dhFatoGerador: '2027-01-01T00:00',
      itens: [item],
    });
    expect(de2027.itens[0].aliquotasNominais).toEqual({
      cbs: 8.8,
      ibsEstadual: 17.7,
      ibsMunicipal: 0,
    });
  });

  test('imposto seletivo: baseCalculo sai do item e vai para o bloco IS', () => {
    const payload = montarPayloadRegimeRegular({
      dhFatoGerador: '2027-03-01T00:00',
      itens: [
        {
          tipo: 'produto',
          ncm: '1',
          cst: '000',
          cClassTrib: '000001',
          baseCalculo: '999',
          temImpostoSeletivo: true,
          impostoSeletivo: {
            cst: '550',
            cClassTrib: '550001',
            baseCalculo: '50',
            quantidade: '1',
            unidade: 'L',
            impostoInformado: '12.34',
          },
          aliquotas: { adValorem: '0.15' },
        },
      ],
    });

    expect(payload.itens[0].baseCalculo).toBeUndefined();
    expect(payload.itens[0].impostoSeletivo).toEqual({
      cst: '550',
      cClassTrib: '550001',
      baseCalculo: 50,
      quantidade: 1,
      unidade: 'L',
      impostoInformado: 12.34,
    });
    expect(payload.itens[0].aliquotasNominais.impostoSeletivo).toEqual({ adValorem: 0.15 });
  });

  test('campos vazios são removidos e objeto totalmente vazio é descartado', () => {
    const payload = montarPayloadRegimeRegular({
      dhFatoGerador: '',
      municipio: '',
      uf: '',
      tpDoc: '',
      itens: [
        {
          tipo: 'produto',
          ncm: '',
          cst: '000',
          cClassTrib: '',
          baseCalculo: '',
          quantidade: null,
          unidade: '',
        },
      ],
    });
    expect(payload).toEqual({
      id: 'id-fixo',
      versao: '1.0.0',
      itens: [{ numero: 1, cst: '000' }],
    });
  });

  test('sem itens devolve itens vazio; valores não numéricos viram undefined', () => {
    const payload = montarPayloadRegimeRegular({
      dhFatoGerador: '2026-12-10T10:00',
      municipio: 'abc',
      tpDoc: 'x',
    });
    expect(payload.itens).toEqual([]);
    expect(payload.municipio).toBeUndefined();
    expect(payload.tpDoc).toBeUndefined();
  });

  test('não muta o objeto de entrada', () => {
    const entrada = {
      dhFatoGerador: '2026-12-10T10:00',
      uf: 'pe',
      itens: [{ tipo: 'produto', ncm: '1', cst: '000', cClassTrib: '1', baseCalculo: '5' }],
    };
    const copia = JSON.parse(JSON.stringify(entrada));
    montarPayloadRegimeRegular(entrada);
    expect(entrada).toEqual(copia);
  });
});
