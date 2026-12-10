// Login e rotas protegidas. Cobre o achado de que a guarda de rota é só a
// presença do usuário no localStorage — ela não valida o token contra a API.
const { test, expect } = require('@playwright/test');
const { credenciais, loginPelaUI } = require('./support/ambiente');

test.describe('Login', () => {
  test('credenciais válidas levam ao dashboard', async ({ page }) => {
    await loginPelaUI(page, credenciais.admin);

    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.getByRole('link', { name: 'CLIENTES' })).toBeVisible();
    await expect(page.getByRole('button', { name: /sair/i })).toBeVisible();

    const sessao = await page.evaluate(() => Object.keys(localStorage).map((k) => localStorage.getItem(k)));
    expect(sessao.some((valor) => valor && valor.length > 40)).toBe(true);
  });

  test('credenciais inválidas mostram erro e a tela continua utilizável', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel(/e-mail/i).fill(credenciais.admin.email);
    await page.locator('#senha').fill('senha-completamente-errada');
    await page.getByRole('button', { name: /entrar/i }).click();

    await expect(page.getByText(/credenciais inválidas/i)).toBeVisible();
    await expect(page).toHaveURL(/\/login/);

    // A tela não travou: os campos continuam editáveis e um novo login funciona.
    await expect(page.locator('#email')).toBeEditable();
    await page.locator('#senha').fill(credenciais.admin.senha);
    await page.getByRole('button', { name: /entrar/i }).click();
    await expect(page).toHaveURL(/\/dashboard/);
  });

  test('email inexistente também é recusado, sem revelar o motivo', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel(/e-mail/i).fill('ninguem@example.com');
    await page.locator('#senha').fill('qualquer-coisa');
    await page.getByRole('button', { name: /entrar/i }).click();

    await expect(page.getByText(/credenciais inválidas/i)).toBeVisible();
    await expect(page).toHaveURL(/\/login/);
  });
});

test.describe('Rotas protegidas', () => {
  const rotas = ['/dashboard', '/clientes', '/filiais', '/obrigacoes', '/calculadora'];

  for (const rota of rotas) {
    test(`sem sessão, ${rota} redireciona para /login`, async ({ page }) => {
      await page.goto(rota);
      await expect(page).toHaveURL(/\/login/);
    });
  }

  test('usuário no localStorage sem token: a guarda deixa passar e a API responde 401', async ({ page }) => {
    await loginPelaUI(page, credenciais.admin);
    await expect(page).toHaveURL(/\/dashboard/);

    // Remove só o token (o valor do usuário é JSON); a guarda olha apenas o usuário.
    await page.evaluate(() => {
      Object.keys(localStorage).forEach((k) => {
        const v = localStorage.getItem(k) || '';
        if (!v.trim().startsWith('{')) localStorage.removeItem(k);
      });
    });

    await page.goto('/clientes');
    // A rota é renderizada (a guarda é local), mas a listagem não chega:
    await expect(page).toHaveURL(/\/clientes/);
    await expect(page.getByText('Nenhum cliente encontrado.')).toBeVisible();
    await expect(page.getByRole('button', { name: '+ Novo Cliente' })).toBeVisible();
  });
});
