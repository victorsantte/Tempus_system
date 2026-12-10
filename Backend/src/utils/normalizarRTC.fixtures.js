// Respostas cruas simuladas das calculadoras RTC da Receita Federal.
// Estrutura inspirada no contrato OperacaoOutput das APIs (IBS/CBS/IS e Simples).

const respostaRegimeRegularOK = {
  estadoItem: 'CALCULADO',
  objetos: [
    {
      nObj: 1,
      estadoItem: 'CALCULADO',
      tribCalc: {
        IBSCBS: { gIBSCBS: { vIBS: '30.00', gCBS: { vCBS: '70.00' } } },
        IS: { vIS: '5.50' },
      },
    },
    {
      nObj: 2,
      estadoItem: 'CALCULO_SIMULADO',
      tribCalc: {
        IBSCBS: { gIBSCBS: { vIBS: '10.00', gCBS: { vCBS: '20.10' } } },
        IS: { vIS: 0 },
      },
    },
  ],
  total: {
    tribCalc: {
      IBSCBSTot: { gIBS: { vIBS: '40.00' }, gCBS: { vCBS: '90.10' } },
      ISTot: { vIS: '5.50' },
    },
  },
};

const respostaRegimeRegularComErro = {
  objetos: [
    {
      nObj: 1,
      estadoItem: 'ERRO',
      erros: [{ code: 'E002', detail: 'cClassTrib inexistente' }],
    },
    {
      nObj: 2,
      estadoItem: 'ERRO',
      erros: [{ title: 'Requisição inválida' }],
    },
    {
      nObj: 3,
      estadoItem: 'ERRO',
    },
  ],
};

const respostaSimplesNacionalOK = {
  objetos: [
    {
      nObj: 1,
      estadoItem: 'CALCULADO',
      tribCalc: {
        vIBSSN: '12.30',
        vCBSSN: '8.20',
        IS: { valor: '1.00' },
        totalItem: '21.50',
      },
    },
  ],
  total: {
    vIBSSNtot: '12.30',
    vCBSSNtot: '8.20',
    totalIs: '1.00',
    totalTributos: '21.50',
  },
};

const respostaSimplesNacionalIncompleta = {
  objetos: [{ nObj: 1, estadoItem: 'CALCULADO' }],
};

module.exports = {
  respostaRegimeRegularOK,
  respostaRegimeRegularComErro,
  respostaSimplesNacionalOK,
  respostaSimplesNacionalIncompleta,
};
