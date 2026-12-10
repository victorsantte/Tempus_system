// Limpa os dados do banco de teste ao final da suíte (o container continua de pé).
const { execFileSync } = require('child_process');
const path = require('path');

module.exports = async () => {
  if (!process.env.DATABASE_URL_TEST) return;

  execFileSync('node', [path.resolve(__dirname, '../src/scripts/test-db-teardown.js')], {
    env: process.env,
    stdio: 'inherit',
  });
};
