// CRUD de Clientes pela interface. Cada passo é conferido também na API, para
// provar que a tela reflete o que foi persistido (e não só o estado local).
//
// A consulta de CNPJ (GET /api/cnpj/:cnpj) é mapeada para a brasilapi.com.br,
// então é interceptada: o teste não depende de serviço externo.
const { test, expect } = require('@playwright/test');
const { credenciais, loginAdmin, loginPelaUI, requisicao } = require('./support/ambiente');

const PREFIXO = 'E2E Alfa Comercio';
const NOME_CRIADO = `${PREFIXO} Ltda`;
const NOME_EDITADO = `${PREFIXO} Ltda (editado)`;
// Formato válido (14 dígitos); o backend valida formato, não dígito verificador.
const CNPJ = '12345678000199';

const CNPJ_MOCK = {
  razao_social: nomeEmpresaMock(),
  nome_fantasia: 'Alfa',
  telefone: '(81) 3000-1000',
  email: 'alfa@example.com',
  regime_tributario: 'Lucro Presumido',
  situacao: 'ATIVA',
};

function nomeEmpresaMock() {
  return NOME_CRIADO;
}

test.describe.configure({ mode: 'serial' });

test.describe('Clientes: criar, listar, editar e excluir', () => {
  let token;

  test.beforeAll(async ({ request }) => {
    token = (await loginAdmin(request)).body.token;
  });

  test.beforeEach(async ({ page }) => {
    await page.route('**/api/cnpj/**', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(CNPJ_MOCK) })
    );
    await loginPelaUI(page, credenciais.admin);
    await expect(page).toHaveURL(/\/dashboard/);
    await page.goto('/clientes');
    await expect(page.getByRole('heading', { name: 'Gestão de Clientes' })).toBeVisible();
  });

  // Se um teste falhar no meio, o cliente criado não pode ficar no banco de dev.
  test.afterAll(async ({ request }) => {
    const lista = await requisicao(request, 'GET', '/api/clientes', { token });
    for (const cliente of lista.body || []) {
      if (cliente.nome && cliente.nome.startsWith(PREFIXO)) {
        await requisicao(request, 'DELETE', `/api/clientes/${cliente.id}`, { token });
      }
    }
  });

  test('cria, edita e exclui um cliente, conferindo a API em cada passo', async ({ page, request }) => {
    // ── Criar ────────────────────────────────────────────────────────────────
    await page.getByRole('button', { name: '+ Novo Cliente' }).click();
    await expect(page.getByText('Registrar Novo Cliente')).toBeVisible();

    await page.locator('input[placeholder="00.000.000/0000-00"]').fill(CNPJ);
    await page.getByTitle('Buscar dados do CNPJ').click();
    // O preenchimento vindo da consulta (mockada) é editável:
    await expect(page.locator('input[placeholder="Empresa Exemplo S.A."]')).toHaveValue(NOME_CRIADO);

    const [criacao] = await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/clientes') && r.request().method() === 'POST'),
      page.getByRole('button', { name: 'Salvar Cliente' }).click(),
    ]);
    expect(criacao.status()).toBe(201);

    const linhaCriada = page.locator('tbody tr', { hasText: NOME_CRIADO });
    await expect(linhaCriada).toHaveCount(1);
    await expect(linhaCriada).toContainText('12.345.678/0001-99');
    await expect(linhaCriada).toContainText('Lucro Presumido');
    await expect(linhaCriada).toContainText('Ativo');

    const apiCriado = await requisicao(request, 'GET', '/api/clientes?q=E2E', { token });
    const persistido = (apiCriado.body || []).find((c) => c.nome === NOME_CRIADO);
    expect(persistido, 'cliente criado pela interface deve existir na API').toBeTruthy();
    expect(persistido.regime_tributario).toBe('Lucro Presumido');
    expect(persistido.cnpj.replace(/\D/g, '')).toBe(CNPJ);

    // ── Editar ───────────────────────────────────────────────────────────────
    await linhaCriada.getByTitle('Editar').click();
    await expect(page.getByText('Editar Cliente')).toBeVisible();

    const campoRazao = page.locator('input[placeholder="Empresa Exemplo S.A."]');
    await campoRazao.fill(NOME_EDITADO);
    const [edicao] = await Promise.all([
      page.waitForResponse((r) => /\/api\/clientes\/\d+$/.test(r.url()) && r.request().method() === 'PUT'),
      page.getByRole('button', { name: 'Salvar Alterações' }).click(),
    ]);
    expect(edicao.status()).toBe(200);

    const linhaEditada = page.locator('tbody tr', { hasText: NOME_EDITADO });
    await expect(linhaEditada).toHaveCount(1);
    await expect(page.locator('tbody tr', { hasText: `${PREFIXO} Ltda$` })).toHaveCount(0);

    const apiEditado = await requisicao(request, 'GET', '/api/clientes?q=E2E', { token });
    const atualizado = (apiEditado.body || []).find((c) => c.id === persistido.id);
    expect(atualizado.nome).toBe(NOME_EDITADO);

    // ── Excluir ──────────────────────────────────────────────────────────────
    await linhaEditada.getByTitle('Excluir').click();
    await expect(page.getByText('Excluir Cliente')).toBeVisible();
    await expect(page.getByText(`Tem certeza que deseja excluir "${NOME_EDITADO}"?`)).toBeVisible();
    const [exclusao] = await Promise.all([
      page.waitForResponse((r) => /\/api\/clientes\/\d+$/.test(r.url()) && r.request().method() === 'DELETE'),
      page
        .getByRole('heading', { name: 'Excluir Cliente' })
        .locator('xpath=..')
        .getByRole('button', { name: 'Excluir', exact: true })
        .click(),
    ]);
    expect(exclusao.status()).toBe(200);

    await expect(page.locator('tbody tr', { hasText: PREFIXO })).toHaveCount(0);

    const apiFinal = await requisicao(request, 'GET', '/api/clientes?q=E2E', { token });
    expect((apiFinal.body || []).some((c) => c.id === persistido.id)).toBe(false);
  });

  test('formulário recusa CNPJ incompleto sem criar registro', async ({ page, request }) => {
    // Verifica pelo CNPJ do teste, não pelo total da lista: outros testes em
    // paralelo criam/excluem clientes no mesmo banco e mudariam o total.
    const CNPJ_INVALIDO = '123456';

    await page.getByRole('button', { name: '+ Novo Cliente' }).click();
    await page.locator('input[placeholder="00.000.000/0000-00"]').fill(CNPJ_INVALIDO);
    await page.locator('input[placeholder="Empresa Exemplo S.A."]').fill('E2E Invalido');
    await page.getByRole('button', { name: 'Salvar Cliente' }).click();

    await expect(page.getByText(/CNPJ inválido/i)).toBeVisible();
    await expect(page.getByText('Registrar Novo Cliente')).toBeVisible();

    const depois = await requisicao(request, 'GET', `/api/clientes?q=${CNPJ_INVALIDO}`, { token });
    expect(depois.body || []).toEqual([]);
  });
});
