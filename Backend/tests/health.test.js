// Smoke test (Etapa 1b): sobe a app exportada por server.js em porta efêmera
// isolada (0 = atribuída pelo SO) e valida GET /api/health.
// Nunca usa a porta 3333 do backend de desenvolvimento.
//
// pdfkit/fontkit são ESM-only e o Jest 29 (CJS) não os carrega; o smoke cobre
// apenas /api/health, então o gerador de PDF fica stubado aqui.
jest.mock('pdfkit', () => function PDFDocument() {});

// Prisma é substituído por um duplo controlável: os testes de /api/health/services
// simulam banco indisponível sem tocar em Postgres nenhum.
const mockDb = { queryRawError: null, countError: null, count: 5 };
jest.mock('../src/config/database', () => ({
  $queryRaw: jest.fn(async () => {
    if (mockDb.queryRawError) throw mockDb.queryRawError;
    return [{ '?column?': 1 }];
  }),
  obrigacao: {
    count: jest.fn(async () => {
      if (mockDb.countError) throw mockDb.countError;
      return mockDb.count;
    }),
  },
}));

const http = require('http');
const request = require('supertest');

const app = require('../server');

const fetchMock = jest.fn();

// Resposta upstream mínima para o HEAD de health (BrasilAPI).
const upstreamOk = { ok: true, status: 200 };

describe('GET /api/health (smoke)', () => {
  let server;
  let baseUrl;

  beforeAll((done) => {
    server = http.createServer(app);
    server.listen(0, () => {
      baseUrl = `http://127.0.0.1:${server.address().port}`;
      done();
    });
  });

  afterAll((done) => {
    server.close(done);
  });

  beforeEach(() => {
    mockDb.queryRawError = null;
    mockDb.countError = null;
    fetchMock.mockReset();
    fetchMock.mockResolvedValue(upstreamOk);
    global.fetch = fetchMock;
  });

  afterEach(() => {
    delete global.fetch;
  });

  it('responde 200 em porta efêmera isolada', async () => {
    const res = await request(baseUrl).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toBeDefined();
  });
});

describe('GET /api/health/services (dependências)', () => {
  let server;
  let baseUrl;

  beforeAll((done) => {
    server = http.createServer(app);
    server.listen(0, () => {
      baseUrl = `http://127.0.0.1:${server.address().port}`;
      done();
    });
  });

  afterAll((done) => {
    server.close(done);
  });

  beforeEach(() => {
    mockDb.queryRawError = null;
    mockDb.countError = null;
    fetchMock.mockReset();
    fetchMock.mockResolvedValue(upstreamOk);
    global.fetch = fetchMock;
  });

  afterEach(() => {
    delete global.fetch;
  });

  it('todas as dependências online → status ok', async () => {
    const res = await request(baseUrl).get('/api/health/services');

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.services.auth.status).toBe('online');
    expect(res.body.services.database.status).toBe('online');
    expect(res.body.services.templates.status).toBe('online');
    expect(res.body.services.receitaFederal.status).toBe('online');
    expect(res.body.services.database.detail).toMatch(/Latência: \d+ms/);
  });

  it('Prisma fora do ar ($queryRaw falha) → database offline e status degraded', async () => {
    mockDb.queryRawError = new Error('Can\'t reach database server');

    const res = await request(baseUrl).get('/api/health/services');

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('degraded');
    expect(res.body.services.database).toMatchObject({
      status: 'offline',
      latency: null,
      error: 'Can\'t reach database server',
      detail: 'Can\'t reach database server',
    });
    // Só o banco caiu — as demais dependências continuam online.
    expect(res.body.services.auth.status).toBe('online');
    expect(res.body.services.templates.status).toBe('online');
    expect(res.body.services.receitaFederal.status).toBe('online');
  });

  it('timeout do Prisma na contagem de templates → templates offline, database online', async () => {
    mockDb.countError = Object.assign(new Error('Timed out fetching a new connection'), {
      name: 'PrismaClientKnownRequestError',
    });

    const res = await request(baseUrl).get('/api/health/services');

    expect(res.body.status).toBe('degraded');
    expect(res.body.services.database.status).toBe('online');
    expect(res.body.services.templates).toMatchObject({
      status: 'offline',
      latency: null,
      detail: 'Timed out fetching a new connection',
    });
    expect(res.body.services.auth.status).toBe('online');
  });

  it('erro simultâneo de banco e templates → ambos offline e degraded', async () => {
    mockDb.queryRawError = new Error('ECONNREFUSED 5432');
    mockDb.countError = new Error('ECONNREFUSED 5432');

    const res = await request(baseUrl).get('/api/health/services');

    expect(res.body.status).toBe('degraded');
    expect(res.body.services.database.status).toBe('offline');
    expect(res.body.services.templates.status).toBe('offline');
  });

  it('calculadora/Receita indisponível (timeout) → receitaFederal offline, status segue ok', async () => {
    fetchMock.mockRejectedValue(Object.assign(new Error('The operation was aborted'), {
      name: 'TimeoutError',
    }));

    const res = await request(baseUrl).get('/api/health/services');

    // Receita é externa e não entra no allOnline: o status geral continua ok.
    expect(res.body.status).toBe('ok');
    expect(res.body.services.receitaFederal).toMatchObject({
      status: 'offline',
      latency: null,
      detail: 'Indisponível ou sem rede',
    });
    expect(res.body.services.database.status).toBe('online');
  });

  it('BrasilAPI responde HTTP 500 → receitaFederal offline', async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 500 });

    const res = await request(baseUrl).get('/api/health/services');

    expect(res.body.services.receitaFederal.status).toBe('offline');
    expect(res.body.services.receitaFederal.error).toMatch(/HTTP 500/);
  });

  it('o HEAD externo usa timeout abortável e User-Agent do Tempus', async () => {
    await request(baseUrl).get('/api/health/services');

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe('https://brasilapi.com.br/api/cnpj/v1/00000000000191');
    expect(options).toMatchObject({ method: 'HEAD', headers: { 'User-Agent': 'Tempus/1.0' } });
    expect(options.signal).toBeDefined();
  });
});
