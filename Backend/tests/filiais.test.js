// Integração de Filiais: supertest sobre o app exportado + banco de teste real.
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
const emailDe = (perfil) => `filiais.${perfil}@filiais.test.local`;

// CNPJs determinísticos e exclusivos desta suíte (prefixo 91...).
let seqCnpj = 0;
const proximoCnpj = () => `91${String(++seqCnpj).padStart(12, '0')}`;

const tokens = {};
const clientesCriados = [];
const filiaisCriadas = [];

async function criarCliente(token, nome = `Cliente ${proximoCnpj()}`) {
  const res = await request(app)
    .post('/api/clientes')
    .set('Authorization', `Bearer ${token}`)
    .send({ nome, cnpj: proximoCnpj() });
  expect(res.status).toBe(201);
  clientesCriados.push(res.body.id);
  return res.body;
}

async function criarFilial(token, dados = {}) {
  const res = await request(app)
    .post('/api/filiais')
    .set('Authorization', `Bearer ${token}`)
    .send({ nome: `Filial ${proximoCnpj()}`, ...dados });
  if (res.status === 201) filiaisCriadas.push(res.body.id);
  return res;
}

beforeAll(async () => {
  await prisma.usuario.deleteMany({ where: { email: { endsWith: '@filiais.test.local' } } });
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
  await prisma.filial.deleteMany({ where: { id: { in: filiaisCriadas } } });
  await prisma.cliente.deleteMany({ where: { id: { in: clientesCriados } } });
  await prisma.usuario.deleteMany({ where: { email: { endsWith: '@filiais.test.local' } } });
  await prisma.$disconnect();
});

describe('Nível de proteção dos 5 endpoints', () => {
  // ACHADO 2 (documentado, não corrigido): mesma assimetria de Clientes.
  // src/routes/filiais.js:6 aplica só `router.use(autenticar)`; POST / (:13) e
  // GET / (:37) não têm contadorOrAbove, enquanto PUT / (:83) e DELETE / (:107)
  // têm. Não há escopo por dono: qualquer autenticado lê e cria filiais de
  // qualquer cliente — diferente de simulador.js:244,295, que filtra por id_usuario.
  test('auxiliar autenticado cria e lista filiais (POST e GET sem guard de perfil)', async () => {
    const cliente = await criarCliente(tokens.administrador);

    const criada = await criarFilial(tokens.auxiliar, { nome: 'Filial Do Auxiliar', id_cliente: cliente.id });
    expect(criada.status).toBe(201);
    expect(criada.body).toMatchObject({ nome: 'Filial Do Auxiliar', id_cliente: cliente.id, status: 'ativo' });

    const lista = await request(app)
      .get('/api/filiais')
      .set('Authorization', `Bearer ${tokens.auxiliar}`);

    expect(lista.status).toBe(200);
    expect(lista.body.map((f) => f.id)).toContain(criada.body.id);
    expect(lista.body.find((f) => f.id === criada.body.id).cliente).toMatchObject({ id: cliente.id });
  });

  test('contador e administrador também criam e listam (visão completa cruzada)', async () => {
    for (const perfil of ['contador', 'administrador']) {
      const cliente = await criarCliente(tokens[perfil]);
      const criada = await criarFilial(tokens[perfil], { nome: `Filial ${perfil}`, id_cliente: cliente.id });
      expect(criada.status).toBe(201);

      const lista = await request(app)
        .get('/api/filiais')
        .query({ id_cliente: cliente.id })
        .set('Authorization', `Bearer ${tokens[perfil]}`);

      expect(lista.status).toBe(200);
      expect(lista.body).toHaveLength(1);
      expect(lista.body[0].id).toBe(criada.body.id);
    }
  });

  test('PUT e DELETE com auxiliar: 403 INSUFFICIENT_ROLE e nenhum efeito', async () => {
    const cliente = await criarCliente(tokens.contador);
    const criada = await criarFilial(tokens.contador, { nome: 'Filial Não Editável', id_cliente: cliente.id });
    expect(criada.status).toBe(201);

    const put = await request(app)
      .put(`/api/filiais/${criada.body.id}`)
      .set('Authorization', `Bearer ${tokens.auxiliar}`)
      .send({ nome: 'Editada Pelo Auxiliar', id_cliente: cliente.id });

    expect(put.status).toBe(403);
    expect(put.body).toMatchObject({
      code: 'INSUFFICIENT_ROLE',
      current: 'auxiliar',
      required: ['contador', 'administrador'],
    });

    const del = await request(app)
      .delete(`/api/filiais/${criada.body.id}`)
      .set('Authorization', `Bearer ${tokens.auxiliar}`);

    expect(del.status).toBe(403);
    expect(del.body).toMatchObject({ code: 'INSUFFICIENT_ROLE' });

    const noBanco = await prisma.filial.findUnique({ where: { id: criada.body.id } });
    expect(noBanco.nome).toBe('Filial Não Editável');
  });

  test('sem token: 401 MISSING_TOKEN', async () => {
    const res = await request(app).get('/api/filiais');

    expect(res.status).toBe(401);
    expect(res.body).toMatchObject({ code: 'MISSING_TOKEN' });
  });
});

describe('CNPJ da filial (campo próprio, validado após a correção)', () => {
  // Corrigido neste passo: filial.cnpj existe (schema.prisma:47) e POST/PUT só
  // checavam presença de nome/id_cliente. Agora reutilizam utils/validarCnpj.js.
  test('CNPJ malformado no POST: 400 e nada é persistido', async () => {
    const cliente = await criarCliente(tokens.contador);

    const res = await criarFilial(tokens.contador, { nome: 'Filial CNPJ Ruim', id_cliente: cliente.id, cnpj: '123' });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'CNPJ inválido: informe 14 dígitos numéricos.' });

    const noBanco = await prisma.filial.findFirst({ where: { nome: 'Filial CNPJ Ruim' } });
    expect(noBanco).toBeNull();
  });

  test('CNPJ malformado no PUT: 400 e o registro não muda', async () => {
    const cliente = await criarCliente(tokens.contador);
    const criada = await criarFilial(tokens.contador, { nome: 'Filial Original', id_cliente: cliente.id });

    const res = await request(app)
      .put(`/api/filiais/${criada.body.id}`)
      .set('Authorization', `Bearer ${tokens.contador}`)
      .send({ nome: 'Filial Alterada', id_cliente: cliente.id, cnpj: '12.34' });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'CNPJ inválido: informe 14 dígitos numéricos.' });

    const noBanco = await prisma.filial.findUnique({ where: { id: criada.body.id } });
    expect(noBanco.nome).toBe('Filial Original');
  });

  test('CNPJ opcional: filial sem CNPJ é aceita; CNPJ válido com máscara também', async () => {
    const cliente = await criarCliente(tokens.contador);

    const semCnpj = await criarFilial(tokens.contador, { nome: 'Filial Sem CNPJ', id_cliente: cliente.id });
    expect(semCnpj.status).toBe(201);
    expect(semCnpj.body.cnpj).toBeNull();

    const comMascara = await criarFilial(tokens.contador, {
      nome: 'Filial Com Máscara',
      id_cliente: cliente.id,
      cnpj: '12.345.678/0001-90',
    });
    expect(comMascara.status).toBe(201);
    expect(comMascara.body.cnpj).toBe('12.345.678/0001-90');
  });

  test('CNPJ de filial duplicado: 409', async () => {
    const cliente = await criarCliente(tokens.contador);
    const cnpj = proximoCnpj();

    const primeira = await criarFilial(tokens.contador, { id_cliente: cliente.id, cnpj });
    expect(primeira.status).toBe(201);

    const duplicada = await criarFilial(tokens.contador, { id_cliente: cliente.id, cnpj });

    expect(duplicada.status).toBe(409);
    expect(duplicada.body).toEqual({ error: 'CNPJ de filial já cadastrado.' });
  });
});

describe('Relacionamento com Cliente e isolamento cross-client', () => {
  // ACHADO 3 (documentado, não corrigido): não há tratamento da violação de FK.
  // filiais.js:18 cria direto e o catch (:25-29) só trata P2002; um id_cliente
  // inexistente cai no P2003 e devolve 500 "Erro ao criar filial." — não 400/404.
  test('criar filial com id_cliente inexistente: 500 (FK P2003 não tratada)', async () => {
    const res = await criarFilial(tokens.administrador, { nome: 'Filial Órfã', id_cliente: 99999999 });

    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: 'Erro ao criar filial.' });

    const noBanco = await prisma.filial.findFirst({ where: { nome: 'Filial Órfã' } });
    expect(noBanco).toBeNull();
  });

  // ACHADO 4 (documentado, não corrigido): sem isolamento cross-client.
  // Em Simulação Fiscal um recurso de outro usuário responde 404 (simulador.js:193).
  // Em Filiais não há filtro por dono no GET /:id (:67) nem no GET / (:36-46), então
  // uma filial de cliente criado por outro perfil responde 200 com os dados completos.
  test('filial de cliente alheio é acessível: 200 (diverge do 404 de Simulação Fiscal)', async () => {
    const clienteDoAdmin = await criarCliente(tokens.administrador, 'Cliente Do Administrador');
    const filialDoAdmin = await criarFilial(tokens.administrador, {
      nome: 'Filial Do Administrador',
      id_cliente: clienteDoAdmin.id,
    });
    expect(filialDoAdmin.status).toBe(201);

    const res = await request(app)
      .get(`/api/filiais/${filialDoAdmin.body.id}`)
      .set('Authorization', `Bearer ${tokens.auxiliar}`);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      id: filialDoAdmin.body.id,
      nome: 'Filial Do Administrador',
      cliente: { id: clienteDoAdmin.id, nome: 'Cliente Do Administrador' },
    });

    const lista = await request(app)
      .get('/api/filiais')
      .query({ id_cliente: clienteDoAdmin.id })
      .set('Authorization', `Bearer ${tokens.auxiliar}`);

    expect(lista.status).toBe(200);
    expect(lista.body.map((f) => f.id)).toContain(filialDoAdmin.body.id);
  });

  test('GET /:id inexistente: 404', async () => {
    const res = await request(app)
      .get('/api/filiais/99999999')
      .set('Authorization', `Bearer ${tokens.contador}`);

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'Filial não encontrada.' });
  });
});

describe('Ciclo de escrita com contador e administrador', () => {
  test('PUT edita e DELETE remove com contador/administrador', async () => {
    for (const perfil of ['contador', 'administrador']) {
      const cliente = await criarCliente(tokens[perfil]);
      const criada = await criarFilial(tokens[perfil], { nome: `Editar ${perfil}`, id_cliente: cliente.id });

      const put = await request(app)
        .put(`/api/filiais/${criada.body.id}`)
        .set('Authorization', `Bearer ${tokens[perfil]}`)
        .send({ nome: `Editada por ${perfil}`, id_cliente: cliente.id, cidade: 'Recife', uf: 'PE' });

      expect(put.status).toBe(200);
      expect(put.body).toMatchObject({ id: criada.body.id, nome: `Editada por ${perfil}`, uf: 'PE' });

      const del = await request(app)
        .delete(`/api/filiais/${criada.body.id}`)
        .set('Authorization', `Bearer ${tokens[perfil]}`);

      expect(del.status).toBe(200);
      expect(del.body).toEqual({ message: 'Filial excluída com sucesso.' });

      const noBanco = await prisma.filial.findUnique({ where: { id: criada.body.id } });
      expect(noBanco).toBeNull();
    }
  });

  test('PUT e DELETE com id inexistente: 404', async () => {
    const put = await request(app)
      .put('/api/filiais/99999999')
      .set('Authorization', `Bearer ${tokens.contador}`)
      .send({ nome: 'Fantasma', id_cliente: 1 });
    expect(put.status).toBe(404);
    expect(put.body).toEqual({ error: 'Filial não encontrada.' });

    const del = await request(app)
      .delete('/api/filiais/99999999')
      .set('Authorization', `Bearer ${tokens.administrador}`);
    expect(del.status).toBe(404);
    expect(del.body).toEqual({ error: 'Filial não encontrada.' });
  });

  test('DELETE de filial com obrigação vinculada: 409', async () => {
    const cliente = await criarCliente(tokens.administrador);
    const filial = await criarFilial(tokens.administrador, { nome: 'Filial Com Obrigação', id_cliente: cliente.id });

    const obrigacao = await prisma.obrigacao.create({
      data: {
        id_cliente: cliente.id,
        id_filial: filial.body.id,
        descricao: 'Obrigação Teste Filiais',
        prazo: new Date('2026-02-20T00:00:00.000Z'),
        status: 'pendente',
      },
    });

    try {
      const res = await request(app)
        .delete(`/api/filiais/${filial.body.id}`)
        .set('Authorization', `Bearer ${tokens.administrador}`);

      expect(res.status).toBe(409);
      expect(res.body).toEqual({
        error: 'Não é possível excluir: filial possui obrigações cadastradas.',
      });
    } finally {
      await prisma.obrigacao.delete({ where: { id: obrigacao.id } });
    }
  });
});
