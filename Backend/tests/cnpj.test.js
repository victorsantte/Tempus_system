// Proxy CNPJ (BrasilAPI): a chamada externa é mockada — nenhum teste bate na rede.
// A app é exercitada via supertest(app), sem abrir porta.
jest.mock('pdfkit', () => function PDFDocument() {});

const request = require('supertest');

const app = require('../server');

const fetchMock = jest.fn();

// Payload cru da BrasilAPI (campos como vêm do upstream).
const brasilApiPayload = {
  razao_social: 'EMPRESA EXEMPLO LTDA',
  nome_fantasia: 'EXEMPLO',
  cep: '01310100',
  logradouro: 'AVENIDA PAULISTA',
  numero: '1000',
  bairro: 'BELA VISTA',
  municipio: 'SAO PAULO',
  uf: 'SP',
  ddd_telefone_1: '1133334444',
  email: 'contato@exemplo.com.br',
  opcao_pelo_simples: false,
  opcao_pelo_mei: false,
  descricao_situacao_cadastral: 'ATIVA',
  porte: 'DEMAIS',
};

function upstreamJson(body, status = 200) {
  return { ok: true, status, json: async () => body };
}

describe('GET /api/cnpj/:cnpj', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    global.fetch = fetchMock;
  });

  afterEach(() => {
    delete global.fetch;
  });

  test('sucesso: normaliza campos da BrasilAPI', async () => {
    fetchMock.mockResolvedValue(upstreamJson(brasilApiPayload));

    const res = await request(app).get('/api/cnpj/19131243000197');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      razao_social: 'EMPRESA EXEMPLO LTDA',
      nome_fantasia: 'EXEMPLO',
      cep: '01310-100',
      logradouro: 'AVENIDA PAULISTA',
      numero: '1000',
      bairro: 'BELA VISTA',
      cidade: 'SAO PAULO',
      uf: 'SP',
      telefone: '(11) 3333-4444',
      email: 'contato@exemplo.com.br',
      regime_tributario: '',
      situacao: 'ATIVA',
      porte: 'DEMAIS',
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe('https://brasilapi.com.br/api/cnpj/v1/19131243000197');
    expect(options.headers['User-Agent']).toBe('Tempus/1.0');
    expect(options.signal).toBeDefined();
  });

  test('sucesso: aceita CNPJ mascarado e infere Simples/MEI', async () => {
    fetchMock.mockResolvedValue(
      upstreamJson({ ...brasilApiPayload, opcao_pelo_mei: true, ddd_telefone_1: '11987654321' })
    );

    const res = await request(app).get(`/api/cnpj/${encodeURIComponent('11.222.333/0001-81')}`);

    expect(res.status).toBe(200);
    expect(res.body.regime_tributario).toBe('Simples Nacional');
    expect(res.body.telefone).toBe('(11) 98765-4321');
    expect(fetchMock.mock.calls[0][0]).toContain('/11222333000181');
  });

  test('campos ausentes no upstream viram string vazia, não undefined', async () => {
    fetchMock.mockResolvedValue(upstreamJson({ razao_social: 'SÓ RAZÃO' }));

    const res = await request(app).get('/api/cnpj/19131243000197');

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      razao_social: 'SÓ RAZÃO',
      nome_fantasia: '',
      cep: '',
      telefone: '',
      regime_tributario: '',
      situacao: '',
    });
  });

  test('formato inválido: 400 sem chamar a API externa', async () => {
    const res = await request(app).get('/api/cnpj/123');

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'CNPJ deve conter exatamente 14 dígitos.' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test('formato inválido: letras não completam 14 dígitos', async () => {
    const res = await request(app).get(`/api/cnpj/${encodeURIComponent('abc.def.ghi/jkl-mn')}`);

    expect(res.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test('timeout da API externa: 503', async () => {
    fetchMock.mockRejectedValue(
      Object.assign(new Error('The operation was aborted due to timeout'), { name: 'TimeoutError' })
    );

    const res = await request(app).get('/api/cnpj/19131243000197');

    expect(res.status).toBe(503);
    expect(res.body).toEqual({ error: 'API de CNPJ indisponível. Tente novamente.' });
  });

  test('abort sem rede: 503', async () => {
    fetchMock.mockRejectedValue(Object.assign(new Error('aborted'), { name: 'AbortError' }));

    const res = await request(app).get('/api/cnpj/19131243000197');

    expect(res.status).toBe(503);
  });

  test('erro genérico de rede: 500', async () => {
    fetchMock.mockRejectedValue(new TypeError('fetch failed'));

    const res = await request(app).get('/api/cnpj/19131243000197');

    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: 'Erro interno ao consultar CNPJ.' });
  });

  test('CNPJ inexistente no upstream: 404 repassado', async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 404, json: async () => ({}) });

    const res = await request(app).get('/api/cnpj/19131243000197');

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'CNPJ não encontrado na Receita Federal.' });
  });

  test('erro HTTP do upstream é repassado com o mesmo status', async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 429, json: async () => ({}) });

    const res = await request(app).get('/api/cnpj/19131243000197');

    expect(res.status).toBe(429);
    expect(res.body).toEqual({ error: 'Erro na consulta (HTTP 429).' });
  });
});
