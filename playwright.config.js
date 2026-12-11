// Playwright (E2E) na raiz do repositório — cobre o sistema completo e mantém
// o runner CRA do Frontend (Jest 27) intacto. O frontend alvo é o container de
// produção (Nginx) já ativo em http://localhost:3002 — nenhum servidor é subido aqui.
const fs = require('fs');
const path = require('path');

// Neste ambiente o cache global de browsers não é gravável pelo sandbox, então o
// Chromium fica em .playwright-browsers/ na raiz do projeto; quando essa pasta
// existe, ela sobrepõe qualquer PLAYWRIGHT_BROWSERS_PATH já exportado no ambiente:
//   PLAYWRIGHT_BROWSERS_PATH=$PWD/.playwright-browsers npx playwright install chromium-headless-shell
const localBrowsers = path.join(__dirname, '.playwright-browsers');
if (fs.existsSync(localBrowsers)) {
  process.env.PLAYWRIGHT_BROWSERS_PATH = localBrowsers;
}

module.exports = {
  testDir: './testes',
  use: {
    baseURL: 'http://localhost:3002',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'chromium', use: { browserName: 'chromium' } },
  ],
};
