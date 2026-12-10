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
const clientesExtras = [];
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
  await prisma.cliente.deleteMany({ where: { id: { in: clientesExtras } } });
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

  // O endpoint agrega a tabela inteira, sem filtro. Em paralelo, outras suítes
  // inserem obrigações do mesmo mês entre duas leituras (dashboard.test.js ×
  // obrigacoes.test.js), então delta exato é instável. As asserções abaixo são
  // determinísticas: cada linha insere com prazo = hoje (o menor valor possível
  // na Fila de Foco) e é verificada por identidade, enquanto os contadores são
  // checados por consistência interna e por não-regressão.
  test('contadores e Fila de Foco refletem os dados inseridos no banco', async () => {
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
    const concluida = await criarObrigacao({ descricao: 'Concluída No Mês', prazo: inicio, status: 'concluida' });
    const atrasadaManual = await criarObrigacao({ descricao: 'Atrasada Manual', prazo: inicio, status: 'atrasada' });
    const foraDoMesCriada = await criarObrigacao({ descricao: 'Fora Do Mês', prazo: foraDoMes, status: 'pendente' });

    const depois = await stats('administrador');

    // Cada balde é alimentado por uma linha deste teste (status/prazo conhecidos),
    // então o incremento é estritamente maior: prova que o endpoint contabilizou
    // o registro inserido aqui, não apenas que o número não regrediu.
    expect(depois.stats.emAndamento).toBeGreaterThan(antes.stats.emAndamento);
    expect(depois.stats.pendentes).toBeGreaterThan(antes.stats.pendentes);
    expect(depois.stats.concluidas).toBeGreaterThan(antes.stats.concluidas);
    expect(depois.stats.atrasadas).toBeGreaterThan(antes.stats.atrasadas);

    // Baldes sem sobreposição, e demandas derivadas dos mesmos contadores.
    const somaStats = Object.values(depois.stats).reduce((a, b) => a + b, 0);
    const somaDemandas = depois.demandas.reduce((a, d) => a + d.quantidade, 0);
    expect(somaDemandas).toBe(somaStats);

    const rotulos = { pendente: 'Pendente', em_andamento: 'Em Andamento', concluida: 'Concluída', atrasada: 'Atrasada' };
    const statsPorStatus = {
      pendente: 'pendentes',
      em_andamento: 'emAndamento',
      concluida: 'concluidas',
      atrasada: 'atrasadas',
    };
    depois.demandas.forEach((d) => {
      expect(rotulos[d.key]).toBe(d.label);
      expect(d.quantidade).toBe(depois.stats[statsPorStatus[d.key]]);
      expect(d.quantidade).toBeGreaterThan(0);
    });

    // Fila de Foco: só abertas e não vencidas, ordenadas por prazo.
    expect(depois.filaDeFoco.length).toBeLessThanOrEqual(8);
    depois.filaDeFoco.forEach((o) => {
      expect(STATUS_ABERTOS).toContain(o.status);
      expect(new Date(o.prazo).getTime()).toBeGreaterThanOrEqual(hoje.getTime());
    });
    const prazos = depois.filaDeFoco.map((o) => new Date(o.prazo).getTime());
    expect(prazos).toEqual([...prazos].sort((a, b) => a - b));

    const naFila = depois.filaDeFoco.map((o) => o.id);
    expect(naFila).toContain(pendenteHoje.id);
    expect(naFila).toContain(emAndamentoHoje.id);
    // Concluída, atrasada e fora do mês não entram na fila.
    expect(naFila).not.toContain(concluida.id);
    expect(naFila).not.toContain(atrasadaManual.id);
    expect(naFila).not.toContain(foraDoMesCriada.id);

    const filialNaFila = depois.filaDeFoco.find((o) => o.id === emAndamentoHoje.id);
    expect(filialNaFila.cliente).toEqual({ nome: cliente.nome });
    expect(filialNaFila.filial).toEqual({ apelido: 'Matriz', nome: 'Filial Dashboard' });
  });

  // Sem filtro por perfil: o endpoint não recebe parâmetro de perfil (dashboard.js:18)
  // e o que um perfil enxerga, o outro enxerga — provado por identidade do registro
  // criado pelo administrador aparecendo na Fila de Foco do auxiliar.
  test('auxiliar, contador e administrador veem as mesmas linhas (sem filtro por perfil)', async () => {
    const cliente = await prisma.cliente.create({
      data: { nome: `Cliente Perfil ${proximoCnpj()}`, cnpj: proximoCnpj() },
    });
    clientesExtras.push(cliente.id);

    const criadaPeloAdmin = await criarObrigacao({
      descricao: 'Criada Pelo Administrador',
      prazo: hojeRecife(),
      status: 'pendente',
      id_cliente: cliente.id,
    });

    for (const perfil of PERFIS) {
      const resposta = await stats(perfil);
      const naFila = resposta.filaDeFoco.find((o) => o.id === criadaPeloAdmin.id);

      expect(naFila).toBeDefined();
      expect(naFila.cliente).toEqual({ nome: cliente.nome });
      expect(Object.keys(resposta.stats).sort()).toEqual(['atrasadas', 'concluidas', 'emAndamento', 'pendentes']);
      expect(resposta.demandas.reduce((a, d) => a + d.quantidade, 0)).toBe(
        Object.values(resposta.stats).reduce((a, b) => a + b, 0)
      );
    }
  });
});
