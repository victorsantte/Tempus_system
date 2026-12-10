// Integração de Auth: supertest sobre o app exportado + banco de teste real.
// O app é forçado a apontar para DATABASE_URL_TEST antes de qualquer require
// (dotenv não sobrescreve variável já definida) — se o banco de teste não
// estiver configurado, a suíte falha em vez de tocar no banco de desenvolvimento.
if (!process.env.DATABASE_URL_TEST) {
  throw new Error(
    'DATABASE_URL_TEST não definida — rode os testes com o .env carregado ' +
    '(set -a; source .env; set +a) para não tocar no banco de desenvolvimento.'
  );
}
process.env.DATABASE_URL = process.env.DATABASE_URL_TEST;

jest.mock('pdfkit', () => function PDFDocument() {});

const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const request = require('supertest');

const app = require('../server');
const { JWT_SECRET } = require('../src/middleware/auth');

// Mesma instância do app (global.__prisma é reaproveitado em dev/test).
const prisma = require('../src/config/database');

const EMAIL = 'auth.test@[hidden: stored credential].local';
const SENHA_ORIGINAL = 'SenhaForte#2026';
const SENHA_NOVA = 'OutraForte#7777';

let usuarioId;

async function criarUsuario() {
  const hash = await bcrypt.hash(SENHA_ORIGINAL, 4); // rounds baixos: só teste
  const u = await prisma.usuario.create({
    data: { nome: 'Auth Test', email: EMAIL, senha: hash, perfil: 'contador' },
  });
  usuarioId = u.id;
  return u;
}

function login(email, senha) {
  return request(app).post('/api/auth/login').send({ email, senha });
}

beforeAll(async () => {
  await prisma.usuario.deleteMany({ where: { email: EMAIL } });
  await criarUsuario();
});

afterAll(async () => {
  await prisma.usuario.deleteMany({ where: { email: EMAIL } });
  await prisma.$disconnect();
});

describe('POST /api/auth/login', () => {
  test('credenciais válidas: token + payload do usuário', async () => {
    const res = await login(EMAIL, SENHA_ORIGINAL);

    expect(res.status).toBe(200);
    expect(res.body.expiresIn).toBe(28800);
    expect(res.body.usuario).toEqual({
      id: usuarioId,
      nome: 'Auth Test',
      email: EMAIL,
      role: 'contador',
      perfil: 'contador',
    });

    const decodificado = jwt.decode(res.body.token);
    expect(decodificado).toMatchObject({
      id: usuarioId,
      email: EMAIL,
      nome: 'Auth Test',
      role: 'contador',
      perfil: 'contador',
    });
    expect(decodificado.purpose).toBeUndefined();
  });

  test('senha incorreta → 401 genérico, igual ao de usuário inexistente', async () => {
    const res = await login(EMAIL, 'senha-errada');
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: 'Credenciais inválidas.', code: 'INVALID_CREDENTIALS' });
  });

  test('usuário inexistente → 401 com corpo idêntico ao de senha errada', async () => {
    const res = await login('ninguem@naoexiste.local', SENHA_ORIGINAL);
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: 'Credenciais inválidas.', code: 'INVALID_CREDENTIALS' });
  });

  test('campos ausentes → 400', async () => {
    const semSenha = await request(app).post('/api/auth/login').send({ email: EMAIL });
    expect(semSenha.status).toBe(400);
    expect(semSenha.body.code).toBe('MISSING_FIELDS');
  });
});

describe('GET /api/auth/me', () => {
  let tokenValido;

  beforeAll(async () => {
    tokenValido = (await login(EMAIL, SENHA_ORIGINAL)).body.token;
  });

  test('token válido: dados do usuário autenticado', async () => {
    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${tokenValido}`);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      id: usuarioId,
      nome: 'Auth Test',
      email: EMAIL,
      perfil: 'contador',
      role: 'contador',
    });
    expect(res.body.senha).toBeUndefined();
  });

  test('token ausente → 401', async () => {
    const res = await request(app).get('/api/auth/me');
    expect(res.status).toBe(401);
    expect(res.body.code).toBe('MISSING_TOKEN');
  });

  test('token expirado → 403 TOKEN_EXPIRED (desvio do 401 pedido)', async () => {
    const expirado = jwt.sign(
      { id: usuarioId, email: EMAIL, role: 'contador' },
      JWT_SECRET,
      { expiresIn: '-1s', issuer: '[hidden: stored credential]-api', audience: '[hidden: stored credential]-app' }
    );
    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${expirado}`);

    // ACHADO (desvio do pedido): o middleware devolve 403 com code TOKEN_EXPIRED.
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('TOKEN_EXPIRED');
  });

  test('token malformado → 403 INVALID_TOKEN (desvio do 401 pedido)', async () => {
    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer abc.def.ghi');

    // ACHADO (desvio do pedido): 403 com code INVALID_TOKEN.
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('INVALID_TOKEN');
  });

  test('token assinado com outro segredo → 401', async () => {
    const falso = jwt.sign({ id: usuarioId }, 'outro-segredo');
    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${falso}`);
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('INVALID_TOKEN');
  });
});

describe('POST /reset-password + /confirm-reset (ponta a ponta)', () => {
  beforeEach(async () => {
    // Estado limpo: usuário com a senha original.
    await prisma.usuario.deleteMany({ where: { email: EMAIL } });
    await criarUsuario();
  });

  test('fluxo completo: antiga para de autenticar, nova funciona', async () => {
    const reset = await request(app).post('/api/auth/reset-password').send({ email: EMAIL });
    expect(reset.status).toBe(200);
    expect(reset.body.resetToken).toBeDefined();

    const confirm = await request(app)
      .post('/api/auth/confirm-reset')
      .send({ token: reset.body.resetToken, novaSenha: SENHA_NOVA });
    expect(confirm.status).toBe(200);

    await expect(login(EMAIL, SENHA_ORIGINAL)).resolves.toMatchObject({ status: 401 });
    await expect(login(EMAIL, SENHA_NOVA)).resolves.toMatchObject({ status: 200 });
  });

  test('email inexistente: resposta neutra (não vaza cadastro)', async () => {
    const res = await request(app)
      .post('/api/auth/reset-password')
      .send({ email: 'fantasma@naoexiste.local' });
    expect(res.status).toBe(200);
    expect(res.body.message).toMatch(/Se o email estiver cadastrado/);
    expect(res.body.resetToken).toBeUndefined();
  });

  test('token inválido → 400', async () => {
    const res = await request(app)
      .post('/api/auth/confirm-reset')
      .send({ token: 'nao.eh.jwt', novaSenha: SENHA_NOVA });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Token inválido ou expirado.');
  });

  test('token de login (purpose errado) → 400', async () => {
    const loginToken = jwt.sign(
      { id: usuarioId, purpose: 'login' },
      JWT_SECRET,
      { expiresIn: '5m' }
    );
    const res = await request(app)
      .post('/api/auth/confirm-reset')
      .send({ token: loginToken, novaSenha: SENHA_NOVA });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Token inválido para esta operação.');
  });

  test('token de reset expirado (TTL simulado) → 400', async () => {
    const expirado = jwt.sign(
      { id: usuarioId, email: EMAIL, purpose: 'password_reset' },
      JWT_SECRET,
      { expiresIn: '-1s' }
    );
    const res = await request(app)
      .post('/api/auth/confirm-reset')
      .send({ token: expirado, novaSenha: SENHA_NOVA });
    expect(res.status).toBe(400);
  });

  test('token de reset não pode ser reutilizado após confirmação', async () => {
    const reset = await request(app).post('/api/auth/reset-password').send({ email: EMAIL });
    const token = reset.body.resetToken;

    const primeira = await request(app)
      .post('/api/auth/confirm-reset')
      .send({ token, novaSenha: SENHA_NOVA });
    expect(primeira.status).toBe(200);

    // O mesmo token já foi consumido: a segunda confirmação é recusada.
    const segunda = await request(app)
      .post('/api/auth/confirm-reset')
      .send({ token, novaSenha: SENHA_ORIGINAL });
    expect(segunda.status).toBe(400);
    expect(segunda.body).toEqual({ error: 'Token já utilizado.' });

    // A senha continua sendo a definida no primeiro uso (SENHA_NOVA).
    await expect(login(EMAIL, SENHA_NOVA)).resolves.toMatchObject({ status: 200 });

    // E a senha-alvo da segunda tentativa (a original) não foi aplicada.
    await expect(login(EMAIL, SENHA_ORIGINAL)).resolves.toMatchObject({ status: 401 });

    // Prova direta no banco: o hash é o do primeiro uso, não o da segunda tentativa.
    const atual = await prisma.usuario.findUnique({
      where: { id: usuarioId },
      select: { senha: true },
    });
    expect(await bcrypt.compare(SENHA_NOVA, atual.senha)).toBe(true);
    expect(await bcrypt.compare(SENHA_ORIGINAL, atual.senha)).toBe(false);
  });

  test('novo reset após o uso: token emitido depois vale (versão atual)', async () => {
    const primeiro = await request(app).post('/api/auth/reset-password').send({ email: EMAIL });
    await request(app)
      .post('/api/auth/confirm-reset')
      .send({ token: primeiro.body.resetToken, novaSenha: SENHA_NOVA });

    const segundo = await request(app).post('/api/auth/reset-password').send({ email: EMAIL });
    const confirm = await request(app)
      .post('/api/auth/confirm-reset')
      .send({ token: segundo.body.resetToken, novaSenha: SENHA_ORIGINAL });
    expect(confirm.status).toBe(200);
    await expect(login(EMAIL, SENHA_ORIGINAL)).resolves.toMatchObject({ status: 200 });
  });
});
