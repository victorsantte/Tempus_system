// Até onde a interface impede o que o backend não impede.
//
// Achados do backend (cobertos em Backend/tests/*.test.js): em Clientes,
// GET e POST não têm guarda de perfil (qualquer autenticado lê e cria), e
// PUT/DELETE exigem contadorOrAbove. Aqui se verifica o que a UI faz disso:
// as telas não consultam o perfil (useAuth só aparece em Login e Layout), então
// os botões aparecem para o auxiliar; a única guarda de UI real é /admin.
const { test, expect } = require('@playwright/test');
const {
  credenciais,
  loginAdmin,
  loginPelaUI,
  garantirUsuario,
  removerUsuario,
  requisicao,
} = require('./support/ambiente');

const NOME_AUXILIAR = 'E2E Auxiliar Cliente Ltda';
const CNPJ_AUXILIAR = '98765432000188';

test.describe.configure({ mode: 'serial' });

test.describe('RBAC na interface', () => {
  let adminToken;

  test.beforeAll(async ({ request }) => {
    adminToken = (await loginAdmin(request)).body.token;
    await garantirUsuario(request, adminToken, credenciais.auxiliar);
    await garantirUsuario(request, adminToken, credenciais.contador);
  });

  test.afterAll(async ({ request }) => {
    // Nada criado pelos testes pode sobrar no banco de dev.
    const clientes = await requisicao(request, 'GET', '/api/clientes', { token: adminToken });
    for (const cliente of clientes.body || []) {
      if (cliente.nome && cliente.nome.startsWith('E2E Auxiliar')) {
        await requisicao(request, 'DELETE', `/api/clientes/${cliente.id}`, { token: adminToken });
      }
    }
    await removerUsuario(request, adminToken, credenciais.auxiliar.email);
    await removerUsuario(request, adminToken, credenciais.contador.email);
  });

  test('administrador vê o Painel do Administrador e entra em /admin', async ({ page }) => {
    await loginPelaUI(page, credenciais.admin);
    await expect(page).toHaveURL(/\/dashboard/);

    const linkAdmin = page.getByRole('link', { name: /painel do\s+administrador/i });
    await expect(linkAdmin).toBeVisible();
    await linkAdmin.click();
    await expect(page).toHaveURL(/\/admin/);
  });

  test('contador não vê o Painel do Administrador e /admin o devolve ao dashboard', async ({ page }) => {
    await loginPelaUI(page, credenciais.contador);
    await expect(page).toHaveURL(/\/dashboard/);

    await expect(page.getByRole('link', { name: /painel do\s+administrador/i })).toHaveCount(0);

    await page.goto('/admin');
    await expect(page).toHaveURL(/\/dashboard/);
  });

  test('auxiliar vê os botões de criar, editar e excluir em Clientes (a UI não mitiga o RBAC ausente)', async ({ page, request }) => {
    await page.route('**/api/cnpj/**', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ razao_social: NOME_AUXILIAR, regime_tributario: 'Lucro Presumido' }),
      })
    );

    await loginPelaUI(page, credenciais.auxiliar);
    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.getByRole('link', { name: /painel do\s+administrador/i })).toHaveCount(0);

    await page.goto('/clientes');
    await expect(page.getByRole('heading', { name: 'Gestão de Clientes' })).toBeVisible();

    // Botões que o backend recusa (PUT/DELETE) continuam visíveis para o auxiliar.
    await expect(page.getByRole('button', { name: '+ Novo Cliente' })).toBeVisible();
    const primeiraLinha = page.locator('tbody tr').first();
    await expect(primeiraLinha.getByTitle('Editar')).toBeVisible();
    await expect(primeiraLinha.getByTitle('Excluir')).toBeVisible();

    // E criar pela interface funciona, porque POST /clientes não tem guarda de perfil.
    await page.getByRole('button', { name: '+ Novo Cliente' }).click();
    await page.locator('input[placeholder="00.000.000/0000-00"]').fill(CNPJ_AUXILIAR);
    await page.locator('input[placeholder="Empresa Exemplo S.A."]').fill(NOME_AUXILIAR);
    await page.getByRole('button', { name: 'Salvar Cliente' }).click();

    const linhaCriada = page.locator('tbody tr', { hasText: NOME_AUXILIAR });
    await expect(linhaCriada).toHaveCount(1);

    const apiClientes = await requisicao(request, 'GET', '/api/clientes', { token: adminToken });
    expect((apiClientes.body || []).some((c) => c.nome === NOME_AUXILIAR)).toBe(true);

    // Mas editar é recusado pelo backend: a mesma tela que mostrou o botão recebe 403.
    await linhaCriada.getByTitle('Editar').click();
    await page.locator('input[placeholder="Empresa Exemplo S.A."]').fill(`${NOME_AUXILIAR} editado`);
    await page.getByRole('button', { name: 'Salvar Alterações' }).click();
    await expect(page.getByText(/Acesso negado: permissão insuficiente\./)).toBeVisible();

    const depois = await requisicao(request, 'GET', '/api/clientes', { token: adminToken });
    const registro = (depois.body || []).find((c) => c.nome === NOME_AUXILIAR);
    expect(registro, 'o nome não pode ter sido alterado pelo auxiliar').toBeTruthy();
  });
});
