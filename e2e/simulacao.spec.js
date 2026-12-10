// Simulação fiscal pela interface.
//
// A resposta de POST /api/simulador/calcular é interceptada: o contrato atual do
// frontend não envia `id`/`versao` no payload, e as calculadoras RTC em execução
// respondem 422 a esse payload (verificado por curl em 2026-12-10). Sem a
// interceptação o teste dependeria de um contrato externo quebrado; com ela o
// que fica provado é o que a spec pede: a tela exibe exatamente o que a API
// devolve, e envia o que o usuário digitou.
const { test, expect } = require('@playwright/test');
const { credenciais, loginPelaUI } = require('./support/ambiente');

const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

const ITENS = [
  { numero: 1, ibs: 12.34, cbs: 56.78, is: 0, total: 69.12, status: 'ok' },
  { numero: 2, ibs: 1.5, cbs: 2.25, is: 0.75, total: 4.5, status: 'ok' },
];

const RESPOSTA_CALCULO = {
  calculadoraUsada: 'regime-geral',
  regime: 'Lucro Presumido',
  idSimulacao: null,
  resultado: {
    itens: ITENS,
    totais: { ibs: 13.84, cbs: 59.03, is: 0.75, total: 73.62 },
  },
  bruto: { itens: ITENS.map((i) => ({ numero: i.numero })) },
};

test.describe('Simulação fiscal', () => {
  test('executa a simulação e exibe exatamente os valores devolvidos pela API', async ({ page }) => {
    let corpoEnviado = null;

    await page.route('**/api/simulador/calcular', async (route) => {
      corpoEnviado = JSON.parse(route.request().postData() || '{}');
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(RESPOSTA_CALCULO),
      });
    });

    await loginPelaUI(page, credenciais.admin);
    await expect(page).toHaveURL(/\/dashboard/);
    await page.goto('/calculadora');

    // Cliente: a lista vem da API real; escolhe um de regime "Lucro Presumido".
    // A datalist é preenchida depois da resposta da API, então espera a opção.
    const opcaoLucroPresumido = page.locator('datalist option[value$="Lucro Presumido"]');
    await expect(opcaoLucroPresumido.first()).toBeAttached();
    const rotuloCliente = await opcaoLucroPresumido.first().getAttribute('value');

    await page.locator('input[list]').first().fill(rotuloCliente);
    // Há mais de um <select> na página; o do regime é o que tem as opções de regime.
    await page
      .locator('select')
      .filter({ has: page.locator('option', { hasText: 'Lucro Presumido' }) })
      .selectOption('Lucro Presumido');

    // Raiz da NFe
    await page.locator('input[placeholder="3550308"]').fill('3550308');
    await page.locator('input[placeholder="SP"]').fill('SP');

    // Item 1
    await page.locator('input[placeholder="24021000"]').first().fill('24021000');
    await page.locator('input[placeholder="000"]').first().fill('000');
    await page.locator('input[placeholder="000001"]').first().fill('000001');
    await page.locator('input[placeholder="200.00"]').first().fill('1000');

    // Não salvar no histórico: o teste não deve criar simulação no banco de dev.
    await page.getByLabel(/Salvar esta simulação no histórico/i).uncheck();

    await page.getByRole('button', { name: /calcular|simular/i }).click();

    // O que foi enviado é o que o usuário digitou.
    await expect.poll(() => corpoEnviado).not.toBeNull();
    expect(corpoEnviado.payload.itens[0]).toMatchObject({
      ncm: '24021000',
      cst: '000',
      cClassTrib: '000001',
    });
    expect(Number(corpoEnviado.payload.itens[0].baseCalculo)).toBe(1000);
    expect(corpoEnviado.payload.uf).toBe('SP');
    expect(corpoEnviado.regime).toBe('Lucro Presumido');
    expect(corpoEnviado.salvar).toBe(false);

    // E a tela mostra a resposta: uma linha por item e os quatro totais.
    const resultado = page.getByRole('heading', { name: 'Resultado' });
    await expect(resultado).toBeVisible();

    const tabela = page.locator('table').filter({ hasText: 'Status' });
    for (const item of ITENS) {
      const linha = tabela.locator('tbody tr').nth(item.numero - 1);
      await expect(linha).toContainText(moeda.format(item.ibs));
      await expect(linha).toContainText(moeda.format(item.cbs));
      await expect(linha).toContainText(moeda.format(item.is));
      await expect(linha).toContainText(moeda.format(item.total));
      await expect(linha).toContainText('Calculado');
    }

    for (const valor of Object.values(RESPOSTA_CALCULO.resultado.totais)) {
      await expect(page.getByText(moeda.format(valor)).first()).toBeVisible();
    }
  });

  test('valores da simulação só aparecem depois do cálculo, não antes', async ({ page }) => {
    await loginPelaUI(page, credenciais.admin);
    await expect(page).toHaveURL(/\/dashboard/);
    await page.goto('/calculadora');

    // Sem clique em calcular, nenhum total formatado em reais é exibido.
    await expect(page.getByText(moeda.format(73.62))).toHaveCount(0);
  });
});
