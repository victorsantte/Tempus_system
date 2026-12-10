// E2E mínimo: a página de login do frontend de produção (:3002) carrega.
import { test, expect } from '@playwright/test';

test('página de login carrega em :3002', async ({ page }) => {
  await page.goto('/login');
  await expect(page).toHaveTitle(/Tempus/i);
});
