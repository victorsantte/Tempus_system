const {
  normalizarRegimeRegular,
  normalizarSimplesNacional,
} = require('./normalizarRTC');
const {
  respostaRegimeRegularOK,
  respostaRegimeRegularComErro,
  respostaSimplesNacionalOK,
  respostaSimplesNacionalIncompleta,
} = require('./normalizarRTC.fixtures');

describe('normalizarRegimeRegular — sucesso', () => {
  test('normaliza itens e totais com 2 casas decimais em string', () => {
    const { itens, totais } = normalizarRegimeRegular(respostaRegimeRegularOK);

    expect(itens).toEqual([
      {
        numero: 1,
        status: 'ok',
        ibs: '30.00',
        cbs: '70.00',
        is: '5.50',
        total: '105.50',
        erro: null,
      },
      {
        numero: 2,
        status: 'ok',
        ibs: '10.00',
        cbs: '20.10',
        is: '0.00',
        total: '30.10',
        erro: null,
      },
    ]);

    expect(totais).toEqual({
      ibs: '40.00',
      cbs: '90.10',
      is: '5.50',
      total: '135.60',
    });
  });
});

describe('normalizarRegimeRegular — erros da calculadora', () => {
  test('item em erro zera valores e preserva código/mensagem', () => {
    const { itens } = normalizarRegimeRegular(respostaRegimeRegularComErro);

    expect(itens[0]).toEqual({
      numero: 1,
      status: 'erro',
      ibs: '0.00',
      cbs: '0.00',
      is: '0.00',
      total: '0.00',
      erro: { codigo: 'E002', mensagem: 'cClassTrib inexistente' },
    });
    // erros sem code: usa title como mensagem e código null.
    expect(itens[1].erro).toEqual({ codigo: null, mensagem: 'Requisição inválida' });
    // erros ausente: mensagem genérica com o estado do item.
    expect(itens[2].erro).toEqual({ codigo: null, mensagem: 'Item em estado ERRO.' });
  });
});

describe('normalizarRegimeRegular — respostas incompletas ou inesperadas', () => {
  test('resposta nula devolve estrutura vazia com totais zerados', () => {
    expect(normalizarRegimeRegular(null)).toEqual({
      itens: [],
      totais: { ibs: '0.00', cbs: '0.00', is: '0.00', total: '0.00' },
    });
    expect(normalizarRegimeRegular(undefined).itens).toEqual([]);
  });

  test('objetos que não é array é tratado como vazio', () => {
    expect(normalizarRegimeRegular({ objetos: 'x', total: {} }).itens).toEqual([]);
  });

  test('campos ausentes viram "0.00" e campos inesperados são ignorados', () => {
    const bruto = {
      objetos: [{ nObj: 7, estadoItem: 'CALCULADO', tribCalc: {}, campoNovo: 123 }],
      total: { tribCalc: { IBSCBSTot: { gIBS: {} } }, extra: true },
    };
    const { itens, totais } = normalizarRegimeRegular(bruto);
    expect(itens[0]).toEqual({
      numero: 7,
      status: 'ok',
      ibs: '0.00',
      cbs: '0.00',
      is: '0.00',
      total: '0.00',
      erro: null,
    });
    expect(totais).toEqual({ ibs: '0.00', cbs: '0.00', is: '0.00', total: '0.00' });
  });

  test('valores não numéricos são convertidos para 0.00 em vez de NaN', () => {
    const bruto = {
      objetos: [
        {
          nObj: 1,
          estadoItem: 'CALCULADO',
          tribCalc: { IBSCBS: { gIBSCBS: { vIBS: 'abc', gCBS: { vCBS: null } } }, IS: { vIS: '' } },
        },
      ],
      total: { tribCalc: { ISTot: { vIS: 'indefinido' } } },
    };
    const { itens, totais } = normalizarRegimeRegular(bruto);
    expect(itens[0]).toMatchObject({ ibs: '0.00', cbs: '0.00', is: '0.00', total: '0.00' });
    expect(totais.is).toBe('0.00');
    expect(totais.total).toBe('0.00');
  });

  test('estado CALCULADO sem tribCalc não estoura', () => {
    expect(() => normalizarRegimeRegular({ objetos: [{ nObj: 1, estadoItem: 'CALCULADO' }] })).not.toThrow();
    expect(normalizarRegimeRegular({ objetos: [{ nObj: 1, estadoItem: 'CALCULADO' }] }).itens[0].total).toBe(
      '0.00'
    );
  });
});

describe('normalizarSimplesNacional — sucesso', () => {
  test('normaliza itens e totais do Simples', () => {
    const { itens, totais } = normalizarSimplesNacional(respostaSimplesNacionalOK);
    expect(itens).toEqual([
      {
        numero: 1,
        status: 'ok',
        ibs: '12.30',
        cbs: '8.20',
        is: '1.00',
        total: '21.50',
        erro: null,
      },
    ]);
    expect(totais).toEqual({
      ibs: '12.30',
      cbs: '8.20',
      is: '1.00',
      total: '21.50',
    });
  });
});

describe('normalizarSimplesNacional — incompleta e inválida', () => {
  test('item CALCULADO sem tribCalc zera os campos', () => {
    const { itens, totais } = normalizarSimplesNacional(respostaSimplesNacionalIncompleta);
    expect(itens[0]).toEqual({
      numero: 1,
      status: 'ok',
      ibs: '0.00',
      cbs: '0.00',
      is: '0.00',
      total: '0.00',
      erro: null,
    });
    expect(totais).toEqual({ ibs: '0.00', cbs: '0.00', is: '0.00', total: '0.00' });
  });

  test('resposta nula ou sem objetos devolve lista vazia', () => {
    expect(normalizarSimplesNacional(null)).toEqual({
      itens: [],
      totais: { ibs: '0.00', cbs: '0.00', is: '0.00', total: '0.00' },
    });
    expect(normalizarSimplesNacional({ objetos: null }).itens).toEqual([]);
  });

  test('item em erro usa o estado na mensagem e ignora tribCalc', () => {
    const { itens } = normalizarSimplesNacional({
      objetos: [{ nObj: 2, estadoItem: 'REJEITADO', tribCalc: { totalItem: '99.99' } }],
    });
    expect(itens[0]).toEqual({
      numero: 2,
      status: 'erro',
      ibs: '0.00',
      cbs: '0.00',
      is: '0.00',
      total: '0.00',
      erro: { codigo: null, mensagem: 'Item em estado REJEITADO.' },
    });
  });
});
