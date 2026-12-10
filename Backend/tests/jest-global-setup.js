// Roda o setup do banco de teste antes da suíte. Se DATABASE_URL_TEST não estiver
// definida, avisa e segue: testes que não tocam o banco (smoke de health) passam.
const { execFileSync } = require('child_process');
const path = require('path');

module.exports = async () => {
  if (!process.env.DATABASE_URL_TEST) {
    console.warn('[jest] DATABASE_URL_TEST não definida — banco de teste não preparado.');
    return;
  }

  execFileSync('node', [path.resolve(__dirname, '../src/scripts/test-db-setup.js')], {
    env: process.env,
    stdio: 'inherit',
  });
};
