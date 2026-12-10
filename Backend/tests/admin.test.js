// Integração de Admin: supertest sobre o app exportado + banco de teste real.
// Todo o router exige `autenticar, apenasAdmin` (src/routes/admin.js:7), então
// os 4 endpoints são testados com os 3 perfis: só administrador passa.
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
const emailDe = (perfil) => `admin.${perfil}@admin.test.local`;

const tokens = {};
const idsParaLimpar = [];

const ENDPOINTS = [
  { metodo: 'get', caminho: '/api/admin/usuarios' },
  { metodo: 'post', caminho: '/api/admin/usuarios', corpo: { nome: 'X', email: 'x@x.local', senha: 'x' } },
  { metodo: 'put', caminho: '/api/admin/usuarios/1', corpo: { nome: 'X' } },
  { metodo: 'delete', caminho: '/api/admin/usuarios/1' },
];

beforeAll(async () => {
  await prisma.usuario.deleteMany({ where: { email: { endsWith: '@admin.test.local' } } });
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
  await prisma.usuario.deleteMany({ where: { id: { in: idsParaLimpar } } });
  await prisma.usuario.deleteMany({ where: { email: { endsWith: '@admin.test.local' } } });
  await prisma.$disconnect();
});

describe('RBAC: apenas administrador passa', () => {
  test.each(['contador', 'auxiliar'])('%s recebe 403 em todos os endpoints administrativos', async (perfil) => {
    for (const { metodo, caminho, corpo } of ENDPOINTS) {
      const req = request(app)[metodo](caminho).set('Authorization', `Bearer ${tokens[perfil]}`);
      const res = await (corpo ? req.send(corpo) : req);

      expect(res.status).toBe(403);
      expect(res.body).toMatchObject({
        error: 'Acesso negado: permissão insuficiente.',
        code: 'INSUFFICIENT_ROLE',
        required: ['administrador'],
        current: perfil,
      });
    }
  });

  test('sem token: 401 em todos os endpoints', async () => {
    for (const { metodo, caminho } of ENDPOINTS) {
      const res = await request(app)[metodo](caminho);
      expect(res.status).toBe(401);
      expect(res.body).toMatchObject({ code: 'MISSING_TOKEN' });
    }
  });
});

describe('GET /api/admin/usuarios', () => {
  test('administrador lista usuários sem expor a senha', async () => {
    const res = await request(app)
      .get('/api/admin/usuarios')
      .set('Authorization', `Bearer ${tokens.administrador}`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);

    const emails = res.body.map((u) => u.email);
    for (const perfil of PERFIS) expect(emails).toContain(emailDe(perfil));

    const admin = res.body.find((u) => u.email === emailDe('administrador'));
    expect(admin).toEqual({
      id: expect.any(Number),
      nome: 'Teste administrador',
      email: emailDe('administrador'),
      perfil: 'administrador',
      permissoes: null,
      createdAt: expect.any(String),
    });
    expect(admin).not.toHaveProperty('senha');
  });
});

describe('POST /api/admin/usuarios', () => {
  test('administrador cria usuário, com perfil padrão contador e senha em hash', async () => {
    const email = 'admin.criado@admin.test.local';
    const res = await request(app)
      .post('/api/admin/usuarios')
      .set('Authorization', `Bearer ${tokens.administrador}`)
      .send({ nome: 'Criado Pelo Admin', email, senha: 'SenhaCriada@1' });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ nome: 'Criado Pelo Admin', email, perfil: 'contador' });
    expect(res.body).not.toHaveProperty('senha');
    idsParaLimpar.push(res.body.id);

    const noBanco = await prisma.usuario.findUnique({ where: { email } });
    expect(noBanco.senha).not.toBe('SenhaCriada@1');
    expect(await bcrypt.compare('SenhaCriada@1', noBanco.senha)).toBe(true);

    // A conta criada consegue autenticar de fato.
    const login = await request(app).post('/api/auth/login').send({ email, senha: 'SenhaCriada@1' });
    expect(login.status).toBe(200);
    expect(login.body.usuario.perfil).toBe('contador');
  });

  test('payload inválido (faltando nome, email ou senha): 400', async () => {
    const casos = [
      { email: 'sem.nome@admin.test.local', senha: 'x' },
      { nome: 'Sem Email', senha: 'x' },
      { nome: 'Sem Senha', email: 'sem.senha@admin.test.local' },
      {},
    ];

    for (const corpo of casos) {
      const res = await request(app)
        .post('/api/admin/usuarios')
        .set('Authorization', `Bearer ${tokens.administrador}`)
        .send(corpo);

      expect(res.status).toBe(400);
      expect(res.body).toEqual({ error: 'Nome, email e senha são obrigatórios.' });
    }
  });

  test('email duplicado: 409', async () => {
    const res = await request(app)
      .post('/api/admin/usuarios')
      .set('Authorization', `Bearer ${tokens.administrador}`)
      .send({ nome: 'Duplicado', email: emailDe('contador'), senha: 'Outra@123' });

    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: 'Email já cadastrado.' });
  });
});

describe('PUT /api/admin/usuarios/:id', () => {
  test('administrador atualiza dados e, com senha, troca a credencial de login', async () => {
    const email = 'admin.editado@admin.test.local';
    const criado = await request(app)
      .post('/api/admin/usuarios')
      .set('Authorization', `Bearer ${tokens.administrador}`)
      .send({ nome: 'Antes', email, senha: 'SenhaAntes@1' });
    expect(criado.status).toBe(201);
    idsParaLimpar.push(criado.body.id);

    const res = await request(app)
      .put(`/api/admin/usuarios/${criado.body.id}`)
      .set('Authorization', `Bearer ${tokens.administrador}`)
      .send({ nome: 'Depois', perfil: 'auxiliar', senha: 'SenhaDepois@1' });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: criado.body.id, nome: 'Depois', perfil: 'auxiliar' });

    const comSenhaAntiga = await request(app).post('/api/auth/login').send({ email, senha: 'SenhaAntes@1' });
    expect(comSenhaAntiga.status).toBe(401);

    const comSenhaNova = await request(app).post('/api/auth/login').send({ email, senha: 'SenhaDepois@1' });
    expect(comSenhaNova.status).toBe(200);
    expect(comSenhaNova.body.usuario.perfil).toBe('auxiliar');
  });

  test('id inexistente: 404', async () => {
    const res = await request(app)
      .put('/api/admin/usuarios/99999999')
      .set('Authorization', `Bearer ${tokens.administrador}`)
      .send({ nome: 'Fantasma' });

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'Usuário não encontrado.' });
  });
});

describe('DELETE /api/admin/usuarios/:id', () => {
  test('administrador exclui e a conta deixa de autenticar', async () => {
    const email = 'admin.excluido@admin.test.local';
    const criado = await request(app)
      .post('/api/admin/usuarios')
      .set('Authorization', `Bearer ${tokens.administrador}`)
      .send({ nome: 'A Excluir', email, senha: 'SenhaExcluir@1' });
    expect(criado.status).toBe(201);

    const res = await request(app)
      .delete(`/api/admin/usuarios/${criado.body.id}`)
      .set('Authorization', `Bearer ${tokens.administrador}`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ message: 'Usuário excluído com sucesso.' });

    expect(await prisma.usuario.findUnique({ where: { id: criado.body.id } })).toBeNull();

    const login = await request(app).post('/api/auth/login').send({ email, senha: 'SenhaExcluir@1' });
    expect(login.status).toBe(401);
  });

  test('id inexistente: 404', async () => {
    const res = await request(app)
      .delete('/api/admin/usuarios/99999999')
      .set('Authorization', `Bearer ${tokens.administrador}`);

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'Usuário não encontrado.' });
  });
});
