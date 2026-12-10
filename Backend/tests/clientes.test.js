// Integração de Clientes: supertest sobre o app exportado + banco de teste real.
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
const emailDe = (perfil) => `clientes.${perfil}@teste.local`;

// CNPJs determinísticos e exclusivos desta suíte (prefixo 900...), para poder
// limpar só o que ela criou sem tocar em dados de outro teste.
let seqCnpj = 0;
const proximoCnpj = () => `90${String(++seqCnpj).padStart(12, '0')}`;

const tokens = {};
const clientesCriados = [];

async function criarCliente(token, dados = {}) {
  const res = await request(app)
    .post('/api/clientes')
    .set('Authorization', `Bearer ${token}`)
    .send({
      nome: `Cliente Teste ${proximoCnpj()}`,
      cnpj: proximoCnpj(),
      ...dados,
    });
  if (res.status === 201) clientesCriados.push(res.body.id);
  return res;
}

beforeAll(async () => {
  await prisma.usuario.deleteMany({ where: { email: { endsWith: '@teste.local' } } });
  const hash = await bcrypt.hash(SENHA, 12);

  for (const perfil of PERFIS) {
    await prisma.usuario.create({
      data: { nome: `Teste ${perfil}`, email: emailDe(perfil), senha: hash, perfil },
    });

    // Token via login real, para exercitar o middleware com o payload de produção.
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: emailDe(perfil), senha: SENHA });

    expect(res.status).toBe(200);
    expect(res.body.usuario.perfil).toBe(perfil);
    tokens[perfil] = res.body.token;
  }
});

afterAll(async () => {
  await prisma.cliente.deleteMany({ where: { id: { in: clientesCriados } } });
  await prisma.usuario.deleteMany({ where: { email: { endsWith: '@teste.local' } } });
  await prisma.$disconnect();
});

describe('GET /api/clientes + POST /api/clientes — sem guard contadorOrAbove', () => {
  // ACHADO (documentado, não corrigido): em src/routes/clientes.js só existe
  // `router.use(autenticar)`; POST / (:9) e GET / (:30) não têm contadorOrAbove.
  // Divergência com o modelo RBAC do projeto: auth.js:9 documenta auxiliar como
  // "create/read only" — o que esses endpoints respeitam —, mas em NENHUM deles há
  // escopo por dono: diferente de simulador.js:244/:295 (auxiliar vê apenas as
  // próprias simulações), um auxiliar lista e lê clientes criados por qualquer
  // usuário, sem filtro por id_usuario. Cliente não tem dono no schema, então não
  // há como restringir sem decidir antes quem é o dono do registro.
  test('auxiliar autenticado lista todos os clientes, inclusive os criados por outro perfil', async () => {
    const criado = await criarCliente(tokens.administrador, { nome: 'Cliente Do Administrador' });
    expect(criado.status).toBe(201);

    const res = await request(app)
      .get('/api/clientes')
      .set('Authorization', `Bearer ${tokens.auxiliar}`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body.map((c) => c.id)).toContain(criado.body.id);
    expect(res.body.find((c) => c.id === criado.body.id)).toMatchObject({
      nome: 'Cliente Do Administrador',
      _count: { filiais: 0, obrigacoes: 0 },
    });
  });

  test('auxiliar autenticado cria cliente (create é permitido pelo RBAC documentado)', async () => {
    const res = await criarCliente(tokens.auxiliar, {
      nome: 'Cliente Criado Pelo Auxiliar',
      nome_fantasia: 'Fantasia Auxiliar',
      regime_tributario: 'Simples Nacional',
    });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      nome: 'Cliente Criado Pelo Auxiliar',
      nome_fantasia: 'Fantasia Auxiliar',
      regime_tributario: 'Simples Nacional',
      status: 'ativo',
    });
    expect(res.body.id).toBeGreaterThan(0);
  });

  test('contador e administrador também listam e criam (visão completa cruzada)', async () => {
    for (const perfil of ['contador', 'administrador']) {
      const criado = await criarCliente(tokens[perfil], { nome: `Cliente ${perfil}` });
      expect(criado.status).toBe(201);

      const lista = await request(app)
        .get('/api/clientes')
        .set('Authorization', `Bearer ${tokens[perfil]}`);

      expect(lista.status).toBe(200);
      expect(lista.body.map((c) => c.id)).toContain(criado.body.id);
    }
  });

  test('sem token: 401 MISSING_TOKEN (autenticar vale para todos os verbos)', async () => {
    const res = await request(app).get('/api/clientes');

    expect(res.status).toBe(401);
    expect(res.body).toMatchObject({ code: 'MISSING_TOKEN' });
  });

  test('filtros q e status são aplicados na listagem', async () => {
    const criado = await criarCliente(tokens.contador, {
      nome: 'Alfa Filtro Exclusivo',
      status: 'inativo',
    });
    expect(criado.status).toBe(201);

    const porNome = await request(app)
      .get('/api/clientes')
      .query({ q: 'Alfa Filtro Exclusivo' })
      .set('Authorization', `Bearer ${tokens.contador}`);

    expect(porNome.status).toBe(200);
    expect(porNome.body).toHaveLength(1);
    expect(porNome.body[0].id).toBe(criado.body.id);

    const porStatus = await request(app)
      .get('/api/clientes')
      .query({ q: 'Alfa Filtro Exclusivo', status: 'ativo' })
      .set('Authorization', `Bearer ${tokens.contador}`);

    expect(porStatus.status).toBe(200);
    expect(porStatus.body).toEqual([]);
  });

  test('POST sem campos obrigatórios: 400', async () => {
    const semNome = await request(app)
      .post('/api/clientes')
      .set('Authorization', `Bearer ${tokens.contador}`)
      .send({ cnpj: proximoCnpj() });
    expect(semNome.status).toBe(400);
    expect(semNome.body).toEqual({ error: 'Nome e CNPJ são obrigatórios.' });

    const semCnpj = await request(app)
      .post('/api/clientes')
      .set('Authorization', `Bearer ${tokens.contador}`)
      .send({ nome: 'Sem CNPJ' });
    expect(semCnpj.status).toBe(400);
    expect(semCnpj.body).toEqual({ error: 'Nome e CNPJ são obrigatórios.' });

    const vazio = await request(app)
      .post('/api/clientes')
      .set('Authorization', `Bearer ${tokens.contador}`)
      .send({});
    expect(vazio.status).toBe(400);
  });

  // Corrigido: POST / valida o formato do CNPJ (utils/validarCnpj.js) antes de
  // persistir. A regra é a mesma já aplicada inline no proxy de BrasilAPI
  // (src/routes/cnpj.js:34-37): 14 dígitos após strip de máscara.
  test('CNPJ malformado: 400 e nada é persistido', async () => {
    const res = await criarCliente(tokens.contador, { nome: 'CNPJ Malformado', cnpj: '123' });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'CNPJ inválido: informe 14 dígitos numéricos.' });

    const noBanco = await prisma.cliente.findFirst({ where: { nome: 'CNPJ Malformado' } });
    expect(noBanco).toBeNull();
  });

  test('CNPJ válido com máscara é aceito (strip de caracteres não numéricos)', async () => {
    const res = await criarCliente(tokens.contador, {
      nome: 'CNPJ Com Máscara',
      cnpj: '12.345.678/0001-90',
    });

    expect(res.status).toBe(201);
    expect(res.body.cnpj).toBe('12.345.678/0001-90');
  });

  test('CNPJ duplicado: 409 P2002', async () => {
    const primeiro = await criarCliente(tokens.contador, { cnpj: proximoCnpj() });
    expect(primeiro.status).toBe(201);

    const duplicado = await request(app)
      .post('/api/clientes')
      .set('Authorization', `Bearer ${tokens.contador}`)
      .send({ nome: 'Duplicado', cnpj: primeiro.body.cnpj });

    expect(duplicado.status).toBe(409);
    expect(duplicado.body).toEqual({ error: 'CNPJ já cadastrado.' });
  });
});

describe('GET /api/clientes/:id', () => {
  test('cliente existente: 200 com filiais e obrigações', async () => {
    const criado = await criarCliente(tokens.contador, { nome: 'Cliente Detalhe' });
    expect(criado.status).toBe(201);

    const res = await request(app)
      .get(`/api/clientes/${criado.body.id}`)
      .set('Authorization', `Bearer ${tokens.auxiliar}`);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: criado.body.id, nome: 'Cliente Detalhe' });
    expect(res.body.filiais).toEqual([]);
    expect(res.body.obrigacoes).toEqual([]);
  });

  test('id inexistente: 404', async () => {
    const res = await request(app)
      .get('/api/clientes/99999999')
      .set('Authorization', `Bearer ${tokens.administrador}`);

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'Cliente não encontrado.' });
  });
});

describe('PUT /api/clientes/:id — exige contadorOrAbove', () => {
  test('auxiliar recebe 403 INSUFFICIENT_ROLE e o registro não muda', async () => {
    const criado = await criarCliente(tokens.contador, { nome: 'Não Editável' });
    expect(criado.status).toBe(201);

    const res = await request(app)
      .put(`/api/clientes/${criado.body.id}`)
      .set('Authorization', `Bearer ${tokens.auxiliar}`)
      .send({ nome: 'Editado Pelo Auxiliar', cnpj: criado.body.cnpj });

    expect(res.status).toBe(403);
    expect(res.body).toMatchObject({
      code: 'INSUFFICIENT_ROLE',
      current: 'auxiliar',
      required: ['contador', 'administrador'],
    });

    const noBanco = await prisma.cliente.findUnique({ where: { id: criado.body.id } });
    expect(noBanco.nome).toBe('Não Editável');
  });

  test('contador e administrador editam: 200 com dados novos', async () => {
    for (const perfil of ['contador', 'administrador']) {
      const criado = await criarCliente(tokens[perfil], { nome: `Editar por ${perfil}` });

      const res = await request(app)
        .put(`/api/clientes/${criado.body.id}`)
        .set('Authorization', `Bearer ${tokens[perfil]}`)
        .send({
          nome: `Editado por ${perfil}`,
          cnpj: criado.body.cnpj,
          regime_tributario: 'Lucro Presumido',
        });

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({
        id: criado.body.id,
        nome: `Editado por ${perfil}`,
        regime_tributario: 'Lucro Presumido',
      });
    }
  });

  test('id inexistente com contador: 404 P2025', async () => {
    const res = await request(app)
      .put('/api/clientes/99999999')
      .set('Authorization', `Bearer ${tokens.contador}`)
      .send({ nome: 'Fantasma', cnpj: proximoCnpj() });

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'Cliente não encontrado.' });
  });
});

describe('DELETE /api/clientes/:id — exige contadorOrAbove', () => {
  test('auxiliar recebe 403 e o cliente continua existindo', async () => {
    const criado = await criarCliente(tokens.contador, { nome: 'Não Excluível' });
    expect(criado.status).toBe(201);

    const res = await request(app)
      .delete(`/api/clientes/${criado.body.id}`)
      .set('Authorization', `Bearer ${tokens.auxiliar}`);

    expect(res.status).toBe(403);
    expect(res.body).toMatchObject({ code: 'INSUFFICIENT_ROLE', current: 'auxiliar' });

    const noBanco = await prisma.cliente.findUnique({ where: { id: criado.body.id } });
    expect(noBanco).not.toBeNull();
  });

  test('administrador exclui: 200 e o registro some', async () => {
    const criado = await criarCliente(tokens.administrador, { nome: 'Excluível' });

    const res = await request(app)
      .delete(`/api/clientes/${criado.body.id}`)
      .set('Authorization', `Bearer ${tokens.administrador}`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ message: 'Cliente excluído com sucesso.' });

    const noBanco = await prisma.cliente.findUnique({ where: { id: criado.body.id } });
    expect(noBanco).toBeNull();
  });

  test('id inexistente com contador: 404', async () => {
    const res = await request(app)
      .delete('/api/clientes/99999999')
      .set('Authorization', `Bearer ${tokens.contador}`);

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'Cliente não encontrado.' });
  });
});
