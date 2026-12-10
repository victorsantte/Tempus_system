// Integração de Dashboard: supertest sobre o app exportado + banco de teste real.
// O módulo tem um único endpoint, GET /api/dashboard/stats (src/routes/dashboard.js:18),
// protegido apenas por `autenticar` (:7) — sem filtro por perfil. Os números são
// validados por delta: uma chamada antes e outra depois de inserir dados reais.
if (!process.env.DATABASE_URL_TEST) {
  throw new Error(
    'DATABASE_URL_TEST não definida: rode `set -a; . ./.env; set +a; npx jest` em Backend/.'
  );
}
process.env.DATABASE_URL = process.env.DATABASE_URL_TEST;

jest.mock('pdfkit', () => function PDFDocument() {});

const request = require('supertest');
const bcrypt = require('bcryptjs');

const app = require('../server');
const prisma = require('../src/config/database');
const { hojeRecife, mesAtualRecife, STATUS_ABERTOS } = require('../src/utils/dataFiscal');

const SENHA = 'SenhaTeste@123';
const PERFIS = ['auxiliar', 'contador', 'administrador'];
const emailDe = (perfil) => `dashboard.${perfil}@dashboard.test.local`;

let seqCnpj = 0;
const proximoCnpj = () => `94${String(++seqCnpj).padStart(12, '0')}`;

const tokens = {};
let clienteId;
let filialId;
const obrigacaoIds = [];

const stats = async (perfil) => {
  const res = await request(app)
    .get('/api/dashboard/stats')
    .set('Authorization', `Bearer ${tokens[perfil]}`);
  expect(res.status).toBe(200);
  return res.body;
};

beforeAll(async () => {
  await prisma.usuario.deleteMany({ where: { email: { endsWith: '@dashboard.test.local' } } });
  const hash = await bcrypt.hash(SENHA, 12);

  for (const perfil of PERFIS) {
    await prisma.usuario.create({
      data: { nome: `Teste ${perfil}`, email: emailDe(perfil), senha: hash, perfil },
    });

    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: emailDe(perfil), senha: SENHA });

    expect(res.status).toBe(200);
    tokens[perfil] = res.body.token;
  }
});

afterAll(async () => {
  await prisma.obrigacao.deleteMany({ where: { id: { in: obrigacaoIds } } });
  if (filialId) await prisma.filial.delete({ where: { id: filialId } });
  if (clienteId) await prisma.cliente.delete({ where: { id: clienteId } });
  await prisma.usuario.deleteMany({ where: { email: { endsWith: '@dashboard.test.local' } } });
  await prisma.$disconnect();
});

async function criarObrigacao(dados) {
  const criada = await prisma.obrigacao.create({
    data: { descricao: 'Obrigação Dashboard', status: 'pendente', id_cliente: clienteId, ...dados },
  });
  obrigacaoIds.push(criada.id);
  return criada;
}

describe('GET /api/dashboard/stats', () => {
  test('sem token: 401', async () => {
    const res = await request(app).get('/api/dashboard/stats');

    expect(res.status).toBe(401);
    expect(res.body).toMatchObject({ code: 'MISSING_TOKEN' });
  });

  test('contadores do mês batem com os dados inseridos (delta real no banco)', async () => {
    const antes = await stats('administrador');

    const cliente = await prisma.cliente.create({
      data: { nome: `Cliente Dashboard ${proximoCnpj()}`, cnpj: proximoCnpj() },
    });
    clienteId = cliente.id;

    const filial = await prisma.filial.create({
      data: { nome: 'Filial Dashboard', apelido: 'Matriz', id_cliente: clienteId },
    });

    filialId = filial.id;

    const hoje = hojeRecife();
    const { inicio } = mesAtualRecife();
    const foraDoMes = new Date(inicio.getTime() - 24 * 60 * 60 * 1000);

    const pendenteHoje = await criarObrigacao({ descricao: 'Pendente Hoje', prazo: hoje, status: 'pendente' });
    const emAndamentoHoje = await criarObrigacao({
      descricao: 'Em Andamento Hoje',
      prazo: hoje,
      status: 'em_andamento',
      id_filial: filial.id,
    });
    await criarObrigacao({ descricao: 'Concluída No Mês', prazo: inicio, status: 'concluida' });
    await criarObrigacao({ descricao: 'Atrasada Manual', prazo: inicio, status: 'atrasada' });
    await criarObrigacao({ descricao: 'Fora Do Mês', prazo: foraDoMes, status: 'pendente' });

    const depois = await stats('administrador');

    expect(depois.stats).toEqual({
      emAndamento: antes.stats.emAndamento + 1,
      pendentes: antes.stats.pendentes + 1,
      concluidas: antes.stats.concluidas + 1,
      atrasadas: antes.stats.atrasadas + 1,
    });

    // Baldes sem sobreposição: a soma das demandas é a soma dos indicadores.
    const somaStats = Object.values(depois.stats).reduce((a, b) => a + b, 0);
    const somaDemandas = depois.demandas.reduce((a, d) => a + d.quantidade, 0);
    expect(somaDemandas).toBe(somaStats);

    const porChave = Object.fromEntries(depois.demandas.map((d) => [d.key, d]));
    expect(Object.keys(porChave).every((k) => ['pendente', 'em_andamento', 'concluida', 'atrasada'].includes(k))).toBe(true);
    expect(porChave.pendente).toEqual({ key: 'pendente', label: 'Pendente', quantidade: depois.stats.pendentes });
    expect(porChave.atrasada).toEqual({ key: 'atrasada', label: 'Atrasada', quantidade: depois.stats.atrasadas });

    // Fila de Foco: só abertas não vencidas, com cliente e filial aninhados.
    expect(depois.filaDeFoco.length).toBeLessThanOrEqual(8);
    depois.filaDeFoco.forEach((o) => {
      expect(STATUS_ABERTOS).toContain(o.status);
      expect(new Date(o.prazo).getTime()).toBeGreaterThanOrEqual(hoje.getTime());
    });

    const naFila = depois.filaDeFoco.map((o) => o.id);
    expect(naFila).toContain(pendenteHoje.id);
    expect(naFila).toContain(emAndamentoHoje.id);

    const filialNaFila = depois.filaDeFoco.find((o) => o.id === emAndamentoHoje.id);
    expect(filialNaFila.cliente).toEqual({ nome: cliente.nome });
    expect(filialNaFila.filial).toEqual({ apelido: 'Matriz', nome: 'Filial Dashboard' });
  });

  test('visão idêntica para auxiliar, contador e administrador (sem filtro por perfil)', async () => {
    const doAuxiliar = await stats('auxiliar');
    const doContador = await stats('contador');
    const doAdmin = await stats('administrador');

    expect(doAuxiliar.stats).toEqual(doAdmin.stats);
    expect(doContador.stats).toEqual(doAdmin.stats);
    expect(doAuxiliar.demandas).toEqual(doAdmin.demandas);
    expect(doAuxiliar.filaDeFoco.map((o) => o.id)).toEqual(doAdmin.filaDeFoco.map((o) => o.id));
  });
});
