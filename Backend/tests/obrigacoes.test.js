// Integração de Obrigações: supertest sobre o app exportado + banco de teste real.
// O app é forçado a apontar para DATABASE_URL_TEST antes de qualquer require
// (dotenv não sobrescreve variável já definida) — sem ela a suíte falha em vez
// de tocar no banco de desenvolvimento.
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

const SENHA = 'SenhaTeste@123';
const PERFIS = ['auxiliar', 'contador', 'administrador'];
const emailDe = (perfil) => `obrigacoes.${perfil}@obrigacoes.test.local`;

let seqCnpj = 0;
const proximoCnpj = () => `92${String(++seqCnpj).padStart(12, '0')}`;

const tokens = {};
const clientesCriados = [];
const filiaisCriadas = [];
const obrigacoesCriadas = [];

async function criarCliente(token, regime = 'Simples Nacional') {
  const res = await request(app)
    .post('/api/clientes')
    .set('Authorization', `Bearer ${token}`)
    .send({ nome: `Cliente Obrigação ${proximoCnpj()}`, cnpj: proximoCnpj(), regime_tributario: regime });
  expect(res.status).toBe(201);
  clientesCriados.push(res.body.id);
  return res.body;
}

async function criarFilial(token, idCliente) {
  const res = await request(app)
    .post('/api/filiais')
    .set('Authorization', `Bearer ${token}`)
    .send({ nome: `Filial Obrigação ${proximoCnpj()}`, id_cliente: idCliente });
  expect(res.status).toBe(201);
  filiaisCriadas.push(res.body.id);
  return res.body;
}

async function criarObrigacao(token, dados = {}) {
  const res = await request(app)
    .post('/api/obrigacoes')
    .set('Authorization', `Bearer ${token}`)
    .send({ descricao: 'Obrigação Teste', prazo: '2026-12-20', ...dados });
  if (res.status === 201) obrigacoesCriadas.push(res.body.id);
  return res;
}

beforeAll(async () => {
  await prisma.usuario.deleteMany({ where: { email: { endsWith: '@obrigacoes.test.local' } } });
  const hash = await bcrypt.hash(SENHA, 12);

  for (const perfil of PERFIS) {
    await prisma.usuario.create({
      data: { nome: `Teste ${perfil}`, email: emailDe(perfil), senha: hash, perfil },
    });

    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: emailDe(perfil), senha: SENHA });

    expect(res.status).toBe(200);
    expect(res.body.usuario.perfil).toBe(perfil);
    tokens[perfil] = res.body.token;
  }
});

afterAll(async () => {
  await prisma.obrigacao.deleteMany({ where: { id: { in: obrigacoesCriadas } } });
  await prisma.filial.deleteMany({ where: { id: { in: filiaisCriadas } } });
  await prisma.cliente.deleteMany({ where: { id: { in: clientesCriados } } });
  await prisma.usuario.deleteMany({ where: { email: { endsWith: '@obrigacoes.test.local' } } });
  await prisma.$disconnect();
});

describe('Nível de proteção dos endpoints', () => {
  // ACHADO 2 CONFIRMADO (documentado, não corrigido): Obrigações repete o padrão
  // de Clientes e Filiais. obrigacoes.js:12 aplica só `router.use(autenticar)`;
  // POST / (:171), GET / (:198) e GET /:id (:250) não têm contadorOrAbove,
  // enquanto PUT / (:267) e DELETE / (:297) têm. Nenhum endpoint filtra por dono.
  test('auxiliar autenticado cria e lista obrigações (POST/GET sem guard de perfil)', async () => {
    const cliente = await criarCliente(tokens.administrador);

    const criada = await criarObrigacao(tokens.auxiliar, {
      descricao: 'Obrigação Do Auxiliar',
      id_cliente: cliente.id,
    });

    expect(criada.status).toBe(201);
    expect(criada.body).toMatchObject({
      descricao: 'Obrigação Do Auxiliar',
      status: 'pendente',
      id_cliente: cliente.id,
      cliente: { id: cliente.id },
    });

    const lista = await request(app)
      .get('/api/obrigacoes')
      .query({ id_cliente: cliente.id })
      .set('Authorization', `Bearer ${tokens.auxiliar}`);

    expect(lista.status).toBe(200);
    expect(lista.body.map((o) => o.id)).toContain(criada.body.id);
  });

  test('PUT e DELETE com auxiliar: 403 INSUFFICIENT_ROLE e nenhum efeito', async () => {
    const cliente = await criarCliente(tokens.contador);
    const criada = await criarObrigacao(tokens.contador, {
      descricao: 'Obrigação Não Editável',
      id_cliente: cliente.id,
    });

    const put = await request(app)
      .put(`/api/obrigacoes/${criada.body.id}`)
      .set('Authorization', `Bearer ${tokens.auxiliar}`)
      .send({ descricao: 'Editada Pelo Auxiliar', prazo: '2026-12-21', id_cliente: cliente.id });

    expect(put.status).toBe(403);
    expect(put.body).toMatchObject({
      code: 'INSUFFICIENT_ROLE',
      current: 'auxiliar',
      required: ['contador', 'administrador'],
    });

    const del = await request(app)
      .delete(`/api/obrigacoes/${criada.body.id}`)
      .set('Authorization', `Bearer ${tokens.auxiliar}`);

    expect(del.status).toBe(403);
    expect(del.body).toMatchObject({ code: 'INSUFFICIENT_ROLE' });

    const noBanco = await prisma.obrigacao.findUnique({ where: { id: criada.body.id } });
    expect(noBanco.descricao).toBe('Obrigação Não Editável');
  });

  test('sem token: 401 MISSING_TOKEN', async () => {
    const res = await request(app).get('/api/obrigacoes');

    expect(res.status).toBe(401);
    expect(res.body).toMatchObject({ code: 'MISSING_TOKEN' });
  });
});

describe('Isolamento cross-client', () => {
  // ACHADO 4 CONFIRMADO (documentado, não corrigido): não há isolamento por dono.
  // Em Simulação Fiscal o registro de outro usuário responde 404 (simulador.js:193);
  // aqui GET /:id (:253) e GET / (:233) não filtram por dono nem por cliente do
  // usuário — obrigação de cliente criado por outro perfil responde 200.
  test('obrigação de cliente alheio é acessível: 200 (diverge do 404 de Simulação Fiscal)', async () => {
    const clienteDoAdmin = await criarCliente(tokens.administrador);
    const criada = await criarObrigacao(tokens.administrador, {
      descricao: 'Obrigação Do Administrador',
      id_cliente: clienteDoAdmin.id,
    });
    expect(criada.status).toBe(201);

    const detalhe = await request(app)
      .get(`/api/obrigacoes/${criada.body.id}`)
      .set('Authorization', `Bearer ${tokens.auxiliar}`);

    expect(detalhe.status).toBe(200);
    expect(detalhe.body).toMatchObject({
      id: criada.body.id,
      descricao: 'Obrigação Do Administrador',
      cliente: { id: clienteDoAdmin.id },
    });

    const lista = await request(app)
      .get('/api/obrigacoes')
      .query({ id_cliente: clienteDoAdmin.id })
      .set('Authorization', `Bearer ${tokens.auxiliar}`);

    expect(lista.status).toBe(200);
    expect(lista.body.map((o) => o.id)).toContain(criada.body.id);
  });
});

describe('Relacionamento com Cliente/Filial (FK)', () => {
  // Corrigido: o catch de POST (obrigacoes.js:194) e de PUT (:293) trata P2003 e
  // responde 400, em vez de propagar como 500 (padrão já usado em filiais.js).
  test('id_cliente inexistente: 400 e nada é persistido', async () => {
    const res = await criarObrigacao(tokens.contador, { id_cliente: 99999999 });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'Cliente ou filial informado não existe.' });

    const noBanco = await prisma.obrigacao.findFirst({ where: { id_cliente: 99999999 } });
    expect(noBanco).toBeNull();
  });

  test('id_filial inexistente: 400', async () => {
    const cliente = await criarCliente(tokens.contador);

    const res = await criarObrigacao(tokens.contador, { id_cliente: cliente.id, id_filial: 99999999 });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'Cliente ou filial informado não existe.' });
  });

  test('PUT trocando para id_cliente inexistente: 400 e o registro não muda', async () => {
    const cliente = await criarCliente(tokens.contador);
    const criada = await criarObrigacao(tokens.contador, { descricao: 'Original', id_cliente: cliente.id });

    const res = await request(app)
      .put(`/api/obrigacoes/${criada.body.id}`)
      .set('Authorization', `Bearer ${tokens.contador}`)
      .send({ descricao: 'Alterada', prazo: '2026-12-21', id_cliente: 99999999 });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'Cliente ou filial informado não existe.' });

    const noBanco = await prisma.obrigacao.findUnique({ where: { id: criada.body.id } });
    expect(noBanco.descricao).toBe('Original');
    expect(noBanco.id_cliente).toBe(cliente.id);
  });

  test('obrigação vinculada a filial existente do cliente: 201 com filial aninhada', async () => {
    const cliente = await criarCliente(tokens.contador);
    const filial = await criarFilial(tokens.contador, cliente.id);

    const res = await criarObrigacao(tokens.contador, {
      descricao: 'Obrigação Com Filial',
      id_cliente: cliente.id,
      id_filial: filial.id,
    });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ id_filial: filial.id, filial: { id: filial.id } });
  });
});

describe('Payload inválido', () => {
  test('campos obrigatórios ausentes: 400', async () => {
    const cliente = await criarCliente(tokens.contador);

    const semDescricao = await request(app)
      .post('/api/obrigacoes')
      .set('Authorization', `Bearer ${tokens.contador}`)
      .send({ prazo: '2026-12-20', id_cliente: cliente.id });
    expect(semDescricao.status).toBe(400);
    expect(semDescricao.body).toEqual({ error: 'Descrição, prazo e id_cliente são obrigatórios.' });

    const semPrazo = await request(app)
      .post('/api/obrigacoes')
      .set('Authorization', `Bearer ${tokens.contador}`)
      .send({ descricao: 'Sem prazo', id_cliente: cliente.id });
    expect(semPrazo.status).toBe(400);

    const semCliente = await request(app)
      .post('/api/obrigacoes')
      .set('Authorization', `Bearer ${tokens.contador}`)
      .send({ descricao: 'Sem cliente', prazo: '2026-12-20' });
    expect(semCliente.status).toBe(400);
  });

  // Corrigido: parsePrazo (obrigacoes.js:17) rejeita a data antes do Prisma,
  // então POST e PUT respondem 400 em vez de cair no 500 de validação.
  test('prazo malformado: 400 e nada é persistido', async () => {
    const cliente = await criarCliente(tokens.contador);

    const res = await criarObrigacao(tokens.contador, {
      descricao: 'Prazo Inválido',
      prazo: 'não-é-data',
      id_cliente: cliente.id,
    });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'Prazo inválido.' });

    const noBanco = await prisma.obrigacao.findFirst({ where: { descricao: 'Prazo Inválido' } });
    expect(noBanco).toBeNull();
  });

  test('prazo malformado no PUT: 400 e o registro não muda', async () => {
    const cliente = await criarCliente(tokens.contador);
    const criada = await criarObrigacao(tokens.contador, { descricao: 'Prazo Original', id_cliente: cliente.id });

    const res = await request(app)
      .put(`/api/obrigacoes/${criada.body.id}`)
      .set('Authorization', `Bearer ${tokens.contador}`)
      .send({ descricao: 'Prazo Alterado', prazo: 'não-é-data', id_cliente: cliente.id });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'Prazo inválido.' });

    const noBanco = await prisma.obrigacao.findUnique({ where: { id: criada.body.id } });
    expect(noBanco.descricao).toBe('Prazo Original');
  });
});

describe('Cálculo de status (utilitário central dataFiscal)', () => {
  // obrigacoes.js:5 importa hojeRecife, STATUS_ABERTOS e intervaloMes de
  // utils/dataFiscal.js (FUSO=America/Recife) — nada de regra duplicada inline.
  // Os testes abaixo provam o comportamento resultante do filtro.
  test('status=atrasada pega aberto vencido, inclusive o gravado como atrasada', async () => {
    const cliente = await criarCliente(tokens.contador);

    const vencidaPendente = await criarObrigacao(tokens.contador, {
      descricao: 'Vencida Pendente',
      prazo: '2020-01-10',
      id_cliente: cliente.id,
    });
    const vencidaGravada = await criarObrigacao(tokens.contador, {
      descricao: 'Vencida Gravada',
      prazo: '2020-01-11',
      status: 'atrasada',
      id_cliente: cliente.id,
    });
    const futura = await criarObrigacao(tokens.contador, {
      descricao: 'Futura Pendente',
      prazo: '2026-12-20',
      id_cliente: cliente.id,
    });

    expect([vencidaPendente.status, vencidaGravada.status, futura.status]).toEqual([201, 201, 201]);

    const res = await request(app)
      .get('/api/obrigacoes')
      .query({ id_cliente: cliente.id, status: 'atrasada' })
      .set('Authorization', `Bearer ${tokens.contador}`);

    expect(res.status).toBe(200);
    expect(res.body.map((o) => o.descricao).sort()).toEqual(['Vencida Gravada', 'Vencida Pendente']);
  });

  test('status=pendente exclui o aberto já vencido (prazo >= hoje em Recife)', async () => {
    const cliente = await criarCliente(tokens.contador);

    await criarObrigacao(tokens.contador, {
      descricao: 'Pendente Vencida',
      prazo: '2020-01-10',
      id_cliente: cliente.id,
    });
    const pendenteFutura = await criarObrigacao(tokens.contador, {
      descricao: 'Pendente Futura',
      prazo: '2026-12-20',
      id_cliente: cliente.id,
    });

    const res = await request(app)
      .get('/api/obrigacoes')
      .query({ id_cliente: cliente.id, status: 'pendente' })
      .set('Authorization', `Bearer ${tokens.contador}`);

    expect(res.status).toBe(200);
    expect(res.body.map((o) => o.id)).toEqual([pendenteFutura.body.id]);
  });
});

describe('Ciclo de escrita e leitura', () => {
  test('GET /:id inexistente, PUT e DELETE inexistentes: 404', async () => {
    const get = await request(app)
      .get('/api/obrigacoes/99999999')
      .set('Authorization', `Bearer ${tokens.contador}`);
    expect(get.status).toBe(404);
    expect(get.body).toEqual({ error: 'Obrigação não encontrada.' });

    const put = await request(app)
      .put('/api/obrigacoes/99999999')
      .set('Authorization', `Bearer ${tokens.administrador}`)
      .send({ descricao: 'Fantasma', prazo: '2026-12-20', id_cliente: 1 });
    expect(put.status).toBe(404);
    expect(put.body).toEqual({ error: 'Obrigação não encontrada.' });

    const del = await request(app)
      .delete('/api/obrigacoes/99999999')
      .set('Authorization', `Bearer ${tokens.administrador}`);
    expect(del.status).toBe(404);
    expect(del.body).toEqual({ error: 'Obrigação não encontrada.' });
  });

  test('contador e administrador editam e excluem', async () => {
    for (const perfil of ['contador', 'administrador']) {
      const cliente = await criarCliente(tokens[perfil]);
      const criada = await criarObrigacao(tokens[perfil], {
        descricao: `Obrigação ${perfil}`,
        id_cliente: cliente.id,
      });

      const put = await request(app)
        .put(`/api/obrigacoes/${criada.body.id}`)
        .set('Authorization', `Bearer ${tokens[perfil]}`)
        .send({
          descricao: `Editada por ${perfil}`,
          prazo: '2026-12-22',
          status: 'em_andamento',
          id_cliente: cliente.id,
        });

      expect(put.status).toBe(200);
      expect(put.body).toMatchObject({
        id: criada.body.id,
        descricao: `Editada por ${perfil}`,
        status: 'em_andamento',
      });

      const del = await request(app)
        .delete(`/api/obrigacoes/${criada.body.id}`)
        .set('Authorization', `Bearer ${tokens[perfil]}`);

      expect(del.status).toBe(200);
      expect(del.body).toEqual({ message: 'Obrigação excluída com sucesso.' });

      const noBanco = await prisma.obrigacao.findUnique({ where: { id: criada.body.id } });
      expect(noBanco).toBeNull();
    }
  });
});
