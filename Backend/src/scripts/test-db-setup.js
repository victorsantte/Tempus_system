#!/usr/bin/env node
// Prepara o banco de teste: aplica as migrations pendentes (prisma migrate deploy)
// e limpa os dados de runs anteriores. NUNCA usa DATABASE_URL de desenvolvimento:
// aborta se DATABASE_URL_TEST não estiver definida.
require('dotenv').config();

const { execFileSync } = require('child_process');
const path = require('path');
const limpar = require('./test-db-teardown');

const url = process.env.DATABASE_URL_TEST;

if (!url) {
  console.error(
    '[test-db-setup] DATABASE_URL_TEST não definida. ' +
    'Copie o valor de exemplo de Backend/.env.example para Backend/.env e aponte ' +
    'para o Postgres descartável (ex.: porta 5435).'
  );
  process.exit(1);
}

// O schema declara directUrl = env("DIRECT_URL") para o pooler do Supabase;
// no banco de teste as duas conexões apontam para o mesmo Postgres descartável.
const env = { ...process.env, DATABASE_URL: url, DIRECT_URL: url };

console.log('[test-db-setup] prisma migrate deploy →', url.replace(/:[^:@/]+@/, ':***@'));

execFileSync('npx', ['prisma', 'migrate', 'deploy'], {
  cwd: path.resolve(__dirname, '../..'),
  env,
  stdio: 'inherit',
});

limpar()
  .then(() => console.log('[test-db-setup] banco de teste pronto.'))
  .catch((err) => {
    console.error('[test-db-setup] falhou:', err.message);
    process.exit(1);
  });
