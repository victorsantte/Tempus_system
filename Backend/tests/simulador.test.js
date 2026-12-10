// Integração de Simulação Fiscal: supertest sobre o app exportado + banco de teste real.
// O fetch para as calculadoras é mockado — nenhum teste bate na rede (mesmo padrão de cnpj.test.js).
if (!process.env.DATABASE_URL_TEST) {
  throw new Error(
    'DATABASE_URL_TEST não definida: rode `set -a; . ./.env; set +a; npx jest` em Backend/.'
  );
}
process.env.DATABASE_URL = process.env.DATABASE_URL_TEST;
process.env.CALCULADORA_REGIME_REGULAR_URL =
  process.env.CALCULADORA_REGIME_REGULAR_URL || 'http://calculadora-regime.test';
process.env.CALCULADORA_SIMPLES_NACIONAL_URL =
  process.env.CALCULADORA_SIMPLES_NACIONAL_URL || 'http://calculadora-simples.test';

jest.mock('pdfkit', () => function PDFDocument() {});

const request = require('supertest');
const bcrypt = require('bcryptjs');

const app = require('../server');
const prisma = require('../src/config/database');

const SENHA = 'SenhaTeste@123';
const PERFIS = ['auxiliar', 'contador', 'administrador'];
const emailDe = (sufixo) => `simulador.${sufixo}@simulador.test.local`;

let seqCnpj = 0;
const proximoCnpj = () => `95${String(++seqCnpj).padStart(12, '0')}`;

const tokens = {};
const clientesCriados = [];
const simulacoesCriadas = [];
const usuarioIds = {};

let fetchMock;

const corpoRegimeGeral = () => ({
  objetos: [
    {
      nObj: 1,
      estadoItem: 'CALCULADO',
      tribCalc: {
        IBSCBS: { gIBSCBS: { vIBS: '10.00', gCBS: { vCBS: '20.00' } } },
        IS: { vIS: '30.00' },
      },
    },
  ],
  total: {
    tribCalc: {
      IBSCBSTot: { gIBS: { vIBS: '10.00' }, gCBS: { vCBS: '20.00' } },
      ISTot: { vIS: '30.00' },
    },
  },
});

const corpoSimples = () => ({
  objetos: [
    {
      nObj: 1,
      estadoItem: 'CALCULADO',
      tribCalc: { vIBSSN: '1.00', vCBSSN: '2.00', IS: { valor: '3.00' }, totalItem: '6.00' },
    },
  ],
  total: { vIBSSNtot: '1.00', vCBSSNtot: '2.00', totalIs: '3.00', totalTributos: '6.00' },
});

const respostaOk = (corpo) => ({ ok: true, status: 200, text: async () => JSON.stringify(corpo) });
const respostaErro = (status, corpo) => ({ ok: false, status, text: async () => JSON.stringify(corpo) });

async function criarCliente(dados = {}) {
  const criado = await prisma.cliente.create({
    data: { nome: `Cliente Simulação ${proximoCnpj()}`, cnpj: proximoCnpj(), ...dados },
  });
  clientesCriados.push(criado.id);
  return criado;
}

async function criarSimulacao(idCliente, idUsuario, extras = {}) {
  const criada = await prisma.simulacaoFiscal.create({
    data: {
      id_cliente: idCliente,
      id_usuario: idUsuario,
      regime: 'Lucro Presumido',
      payload_entrada: { cnpj: proximoCnpj() },
      resultado: { itens: [], totais: { ibs: '0.00', cbs: '0.00', is: '0.00', total: '0.00' } },
      ...extras,
    },
  });
  simulacoesCriadas.push(criada.id);
  return criada;
}

const calcular = (token, corpo) =>
  request(app).post('/api/simulador/calcular').set('Authorization', `Bearer ${token}`).send(corpo);

const historico = (token, idCliente, query = '') =>
  request(app)
    .get(`/api/simulador/historico/${idCliente}${query}`)
    .set('Authorization', `Bearer ${token}`);

beforeAll(async () => {
  await prisma.usuario.deleteMany({ where: { email: { endsWith: '@simulador.test.local' } } });
  const hash = await bcrypt.hash(SENHA, 12);

  for (const sufixo of ['auxiliar', 'auxiliar2', 'contador', 'administrador']) {
    const perfil = sufixo === 'auxiliar2' ? 'auxiliar' : sufixo;
    const criado = await prisma.usuario.create({
      data: { nome: `Teste ${sufixo}`, email: emailDe(sufixo), senha: hash, perfil },
    });
    usuarioIds[sufixo] = criado.id;

    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: emailDe(sufixo), senha: SENHA });
    expect(res.status).toBe(200);
    tokens[sufixo] = res.body.token;
  }

  fetchMock = jest.spyOn(globalThis, 'fetch');
});

afterEach(() => {
  fetchMock.mockReset();
});

afterAll(async () => {
  await prisma.simulacaoFiscal.deleteMany({
    where: { OR: [{ id: { in: simulacoesCriadas } }, { id_cliente: { in: clientesCriados } }] },
  });
  await prisma.cliente.deleteMany({ where: { id: { in: clientesCriados } } });
  await prisma.usuario.deleteMany({ where: { email: { endsWith: '@simulador.test.local' } } });
  await prisma.$disconnect();
});

describe('GET /api/simulador/clientes', () => {
  test('lista apenas clientes ativos, com o mesmo catálogo para qualquer perfil', async () => {
    const ativo = await criarCliente({ nome: 'Cliente Catálogo Ativo', regime_tributario: 'Lucro Real' });
    const inativo = await criarCliente({ nome: 'Cliente Catálogo Inativo', status: 'inativo' });

    const doAuxiliar = await request(app)
      .get('/api/simulador/clientes')
      .set('Authorization', `Bearer ${tokens.auxiliar}`);
    const doAdmin = await request(app)
      .get('/api/simulador/clientes')
      .set('Authorization', `Bearer ${tokens.administrador}`);

    expect(doAuxiliar.status).toBe(200);
    const ids = doAuxiliar.body.map((c) => c.id);
    expect(ids).toContain(ativo.id);
    expect(ids).not.toContain(inativo.id);
    expect(doAuxiliar.body.find((c) => c.id === ativo.id)).toEqual({
      id: ativo.id,
      nome: 'Cliente Catálogo Ativo',
      cnpj: ativo.cnpj,
      regime_tributario: 'Lucro Real',
    });

    // Catálogo de apoio, sem escopo por dono: os dois perfis veem o mesmo.
    expect(doAdmin.body.map((c) => c.id)).toEqual(ids);
  });
});

describe('POST /api/simulador/calcular', () => {
  test('auxiliar calcula e a simulação é persistida com o próprio id_usuario', async () => {
    const cliente = await criarCliente({ regime_tributario: 'Lucro Presumido' });
    const payload = { cnpj: cliente.cnpj, receita: 1000 };
    fetchMock.mockResolvedValueOnce(respostaOk(corpoRegimeGeral()));

    const res = await calcular(tokens.auxiliar, { idCliente: cliente.id, payload });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      cliente: { id: cliente.id, regime_tributario: 'Lucro Presumido' },
      regimeUsado: 'Lucro Presumido',
      calculadoraUsada: 'regime-geral',
    });
    expect(res.body.resultado.totais).toEqual({ ibs: '10.00', cbs: '20.00', is: '30.00', total: '60.00' });
    expect(typeof res.body.idSimulacao).toBe('number');

    // O payload foi repassado intacto para a calculadora.
    const [url, opcoes] = fetchMock.mock.calls[0];
    expect(url).toBe(
      `${process.env.CALCULADORA_REGIME_REGULAR_URL.replace(/\/+$/, '')}/api/calculadora/observabilidade/regime-geral`
    );
    expect(JSON.parse(opcoes.body)).toEqual(payload);
    expect(opcoes.signal).toBeDefined();

    const noBanco = await prisma.simulacaoFiscal.findUnique({ where: { id: res.body.idSimulacao } });
    simulacoesCriadas.push(noBanco.id);
    expect(noBanco).toMatchObject({ id_cliente: cliente.id, id_usuario: usuarioIds.auxiliar, regime: 'Lucro Presumido' });
    expect(Number(noBanco.total_ibs)).toBe(10);
    expect(Number(noBanco.total_cbs)).toBe(20);
    expect(Number(noBanco.total_is)).toBe(30);
    expect(Number(noBanco.total_geral)).toBe(60);
    expect(noBanco.payload_entrada).toEqual(payload);
  });

  test('salvar: false calcula sem persistir e nada aparece no histórico', async () => {
    const cliente = await criarCliente({ regime_tributario: 'Lucro Real' });
    fetchMock.mockResolvedValueOnce(respostaOk(corpoRegimeGeral()));

    const res = await calcular(tokens.auxiliar, {
      idCliente: cliente.id,
      payload: { cnpj: cliente.cnpj },
      salvar: false,
    });

    expect(res.status).toBe(200);
    expect(res.body).not.toHaveProperty('idSimulacao');
    expect(await prisma.simulacaoFiscal.count({ where: { id_cliente: cliente.id } })).toBe(0);

    const lista = await historico(tokens.auxiliar, cliente.id);
    expect(lista.status).toBe(200);
    expect(lista.body).toEqual({ total: 0, pagina: 1, limite: 10, totalPaginas: 0, simulacoes: [] });
  });

  test('override: Simples Nacional do cadastro → Lucro Presumido força a calculadora de regime geral', async () => {
    const cliente = await criarCliente({ regime_tributario: 'Simples Nacional' });
    fetchMock.mockResolvedValueOnce(respostaOk(corpoRegimeGeral()));

    const res = await calcular(tokens.contador, {
      idCliente: cliente.id,
      payload: { cnpj: cliente.cnpj },
      regime: 'Lucro Presumido',
    });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ regimeUsado: 'Lucro Presumido', calculadoraUsada: 'regime-geral' });
    expect(fetchMock.mock.calls[0][0]).toContain('/observabilidade/regime-geral');

    const noBanco = await prisma.simulacaoFiscal.findUnique({ where: { id: res.body.idSimulacao } });
    simulacoesCriadas.push(noBanco.id);
    expect(noBanco.regime).toBe('Lucro Presumido');
  });

  test('override: Lucro Real do cadastro → Simples Nacional usa a calculadora simples', async () => {
    const cliente = await criarCliente({ regime_tributario: 'Lucro Real' });
    fetchMock.mockResolvedValueOnce(respostaOk(corpoSimples()));

    const res = await calcular(tokens.contador, {
      idCliente: cliente.id,
      payload: { cnpj: cliente.cnpj },
      regime: ' Simples Nacional ',
    });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ regimeUsado: 'Simples Nacional', calculadoraUsada: 'simples-nacional' });
    expect(res.body.resultado.totais).toEqual({ ibs: '1.00', cbs: '2.00', is: '3.00', total: '6.00' });
    expect(fetchMock.mock.calls[0][0]).toBe(
      `${process.env.CALCULADORA_SIMPLES_NACIONAL_URL.replace(/\/+$/, '')}/api/calculadora/observabilidade/simples-nacional`
    );
    if (res.body.idSimulacao) simulacoesCriadas.push(res.body.idSimulacao);
  });

  test('cliente sem regime no cadastro: 422 sem override, 200 com override', async () => {
    const cliente = await criarCliente();

    const semOverride = await calcular(tokens.auxiliar, { idCliente: cliente.id, payload: { cnpj: cliente.cnpj } });
    expect(semOverride.status).toBe(422);
    expect(semOverride.body.error).toContain('não possui regime tributário definido');
    expect(fetchMock).not.toHaveBeenCalled();

    fetchMock.mockResolvedValueOnce(respostaOk(corpoRegimeGeral()));
    const comOverride = await calcular(tokens.auxiliar, {
      idCliente: cliente.id,
      payload: { cnpj: cliente.cnpj },
      regime: 'Lucro Arbitrado',
    });
    expect(comOverride.status).toBe(200);
    expect(comOverride.body.regimeUsado).toBe('Lucro Arbitrado');
    if (comOverride.body.idSimulacao) simulacoesCriadas.push(comOverride.body.idSimulacao);
  });

  test('idCliente ausente, payload inválido ou regime inexistente: 400 sem chamar a calculadora', async () => {
    const cliente = await criarCliente({ regime_tributario: 'Lucro Presumido' });

    const semCliente = await calcular(tokens.auxiliar, { payload: {} });
    expect(semCliente.status).toBe(400);
    expect(semCliente.body).toEqual({ error: 'idCliente é obrigatório.' });

    const semPayload = await calcular(tokens.auxiliar, { idCliente: cliente.id });
    expect(semPayload.status).toBe(400);
    expect(semPayload.body.error).toContain('payload é obrigatório');

    const payloadArray = await calcular(tokens.auxiliar, { idCliente: cliente.id, payload: [] });
    expect(payloadArray.status).toBe(400);

    const regimeInvalido = await calcular(tokens.auxiliar, {
      idCliente: cliente.id,
      payload: { cnpj: cliente.cnpj },
      regime: 'Lucro Fantasma',
    });
    expect(regimeInvalido.status).toBe(400);
    expect(regimeInvalido.body).toMatchObject({ code: 'REGIME_INVALIDO' });
    expect(regimeInvalido.body.aceitos).toEqual([
      'Simples Nacional',
      'Lucro Presumido',
      'Lucro Real',
      'Lucro Arbitrado',
    ]);

    expect(fetchMock).not.toHaveBeenCalled();
  });

  test('cliente inexistente: 404', async () => {
    const res = await calcular(tokens.auxiliar, { idCliente: 99999999, payload: { cnpj: proximoCnpj() } });

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'Cliente não encontrado.' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  // Corrigido: o CNPJ do payload é validado localmente (utils/validarCnpj.js)
  // antes de qualquer chamada externa — 400 com a mesma mensagem de Clientes.
  test('CNPJ malformado: 400 local, sem chamar a calculadora e sem persistir', async () => {
    const cliente = await criarCliente({ regime_tributario: 'Lucro Presumido' });

    const res = await calcular(tokens.auxiliar, { idCliente: cliente.id, payload: { cnpj: '123' } });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'CNPJ inválido: informe 14 dígitos numéricos.' });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(await prisma.simulacaoFiscal.count({ where: { id_cliente: cliente.id } })).toBe(0);
  });

  test('CNPJ válido com máscara é aceito e repassado intacto à calculadora', async () => {
    const cliente = await criarCliente({ regime_tributario: 'Lucro Presumido' });
    fetchMock.mockResolvedValueOnce(respostaOk(corpoRegimeGeral()));

    const res = await calcular(tokens.auxiliar, {
      idCliente: cliente.id,
      payload: { cnpj: '12.345.678/0001-90' },
    });

    expect(res.status).toBe(200);
    if (res.body.idSimulacao) simulacoesCriadas.push(res.body.idSimulacao);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ cnpj: '12.345.678/0001-90' });
  });

  test('erro 400 da calculadora continua propagado quando o payload é válido', async () => {
    const cliente = await criarCliente({ regime_tributario: 'Lucro Presumido' });
    fetchMock.mockResolvedValueOnce(
      respostaErro(400, { error: 'Receita inválida.' })
    );

    const res = await calcular(tokens.auxiliar, {
      idCliente: cliente.id,
      payload: { cnpj: cliente.cnpj, receita: -1 },
    });

    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({
      code: 'CALCULADORA_ERRO',
      error: 'Erro ao calcular tributos: Receita inválida.',
      detalhe: { error: 'Receita inválida.' },
    });
    expect(await prisma.simulacaoFiscal.count({ where: { id_cliente: cliente.id } })).toBe(0);
  });

  test('calculadora indisponível (timeout): 503 CALCULADORA_OFFLINE', async () => {
    const cliente = await criarCliente({ regime_tributario: 'Lucro Presumido' });
    fetchMock.mockRejectedValueOnce(Object.assign(new Error('tempo esgotado'), { name: 'TimeoutError' }));

    const res = await calcular(tokens.auxiliar, { idCliente: cliente.id, payload: { cnpj: cliente.cnpj } });

    expect(res.status).toBe(503);
    expect(res.body).toMatchObject({ code: 'CALCULADORA_OFFLINE' });
    expect(await prisma.simulacaoFiscal.count({ where: { id_cliente: cliente.id } })).toBe(0);
  });
});

describe('Histórico: RBAC e isolamento por usuário', () => {
  let cliente;
  let doAuxiliar1;
  let doAuxiliar1b;
  let doContador;

  beforeAll(async () => {
    cliente = await criarCliente({ regime_tributario: 'Lucro Presumido' });
    doAuxiliar1 = await criarSimulacao(cliente.id, usuarioIds.auxiliar);
    doAuxiliar1b = await criarSimulacao(cliente.id, usuarioIds.auxiliar);
    doContador = await criarSimulacao(cliente.id, usuarioIds.contador);
  });

  test('auxiliar vê só as próprias; contador e administrador veem todas', async () => {
    const auxiliar = await historico(tokens.auxiliar, cliente.id);
    expect(auxiliar.status).toBe(200);
    expect(auxiliar.body.total).toBe(2);
    expect(auxiliar.body.simulacoes.map((s) => s.id).sort()).toEqual([doAuxiliar1.id, doAuxiliar1b.id].sort());
    auxiliar.body.simulacoes.forEach((s) => expect(s.usuario.id).toBe(usuarioIds.auxiliar));

    const outroAuxiliar = await historico(tokens.auxiliar2, cliente.id);
    expect(outroAuxiliar.status).toBe(200);
    expect(outroAuxiliar.body.total).toBe(0);
    expect(outroAuxiliar.body.simulacoes).toEqual([]);

    for (const perfil of ['contador', 'administrador']) {
      const res = await historico(tokens[perfil], cliente.id);
      expect(res.status).toBe(200);
      expect(res.body.total).toBe(3);
      expect(res.body.simulacoes.map((s) => s.id).sort()).toEqual(
        [doAuxiliar1.id, doAuxiliar1b.id, doContador.id].sort()
      );
    }
  });

  test('GET /:id de simulação alheia responde 404 para auxiliar (não 403)', async () => {
    const alheia = await request(app)
      .get(`/api/simulador/historico/${cliente.id}/${doContador.id}`)
      .set('Authorization', `Bearer ${tokens.auxiliar}`);

    expect(alheia.status).toBe(404);
    expect(alheia.body).toEqual({ error: 'Simulação não encontrada para este cliente.' });

    const propria = await request(app)
      .get(`/api/simulador/historico/${cliente.id}/${doAuxiliar1.id}`)
      .set('Authorization', `Bearer ${tokens.auxiliar}`);
    expect(propria.status).toBe(200);
    expect(propria.body).toMatchObject({ id: doAuxiliar1.id, id_cliente: cliente.id });
    expect(propria.body.usuario).toEqual({ id: usuarioIds.auxiliar, nome: 'Teste auxiliar' });

    const comoContador = await request(app)
      .get(`/api/simulador/historico/${cliente.id}/${doContador.id}`)
      .set('Authorization', `Bearer ${tokens.contador}`);
    expect(comoContador.status).toBe(200);
  });

  test('simulação de outro cliente e ids inválidos: 404 e 400', async () => {
    const outroCliente = await criarCliente({ regime_tributario: 'Lucro Real' });

    const clienteErrado = await request(app)
      .get(`/api/simulador/historico/${outroCliente.id}/${doContador.id}`)
      .set('Authorization', `Bearer ${tokens.administrador}`);
    expect(clienteErrado.status).toBe(404);

    const clienteInexistente = await historico(tokens.administrador, 99999999);
    expect(clienteInexistente.status).toBe(404);
    expect(clienteInexistente.body).toEqual({ error: 'Cliente não encontrado.' });

    const idInvalido = await historico(tokens.administrador, 'abc');
    expect(idInvalido.status).toBe(400);
    expect(idInvalido.body).toEqual({ error: 'idCliente inválido.' });

    const simulacaoInexistente = await request(app)
      .get(`/api/simulador/historico/${cliente.id}/99999999`)
      .set('Authorization', `Bearer ${tokens.administrador}`);
    expect(simulacaoInexistente.status).toBe(404);
  });
});

describe('Histórico paginado', () => {
  test('página cheia, última página parcial, ordem desc e limite máximo', async () => {
    const cliente = await criarCliente({ regime_tributario: 'Lucro Presumido' });
    const base = Date.UTC(2026, 0, 1);
    const criadas = [];

    for (let i = 0; i < 5; i += 1) {
      criadas.push(
        await criarSimulacao(cliente.id, usuarioIds.contador, {
          created_at: new Date(base + i * 60 * 1000),
        })
      );
    }

    const pagina1 = await historico(tokens.contador, cliente.id, '?page=1&limit=2');
    expect(pagina1.status).toBe(200);
    expect(pagina1.body).toMatchObject({ total: 5, pagina: 1, limite: 2, totalPaginas: 3 });
    expect(pagina1.body.simulacoes.map((s) => s.id)).toEqual([criadas[4].id, criadas[3].id]);

    const pagina3 = await historico(tokens.contador, cliente.id, '?page=3&limit=2');
    expect(pagina3.status).toBe(200);
    expect(pagina3.body).toMatchObject({ total: 5, pagina: 3, limite: 2, totalPaginas: 3 });
    expect(pagina3.body.simulacoes.map((s) => s.id)).toEqual([criadas[0].id]);

    const padrao = await historico(tokens.contador, cliente.id);
    expect(padrao.body).toMatchObject({ pagina: 1, limite: 10, total: 5 });

    const limiteExagerado = await historico(tokens.contador, cliente.id, '?limit=500');
    expect(limiteExagerado.status).toBe(200);
    expect(limiteExagerado.body.limite).toBe(100);
    expect(limiteExagerado.body.simulacoes).toHaveLength(5);

    const apartirDoFim = await historico(tokens.contador, cliente.id, '?page=9&limit=2');
    expect(apartirDoFim.status).toBe(200);
    expect(apartirDoFim.body.simulacoes).toEqual([]);
  });
});
