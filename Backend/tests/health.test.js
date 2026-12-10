// Smoke test (Etapa 1b): sobe a app exportada por server.js em porta efêmera
// isolada (0 = atribuída pelo SO) e valida GET /api/health.
// Nunca usa a porta 3333 do backend de desenvolvimento.
//
// pdfkit/fontkit são ESM-only e o Jest 29 (CJS) não os carrega; o smoke cobre
// apenas /api/health, então o gerador de PDF fica stubado aqui.
jest.mock('pdfkit', () => function PDFDocument() {});

const http = require('http');
const request = require('supertest');

const app = require('../server');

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

  it('responde 200 em porta efêmera isolada', async () => {
    const res = await request(baseUrl).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toBeDefined();
  });
});
