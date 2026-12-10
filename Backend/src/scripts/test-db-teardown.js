#!/usr/bin/env node
// Limpa os dados do banco de teste (TRUNCATE em todas as tabelas do schema public).
// O container NÃO é derrubado aqui: ele só é removido ao final da sessão de testes.
// Também funciona como módulo (module.exports = limpar), usado pelo test-db-setup.
require('dotenv').config();

async function limpar() {
  const url = process.env.DATABASE_URL_TEST;

  if (!url) {
    console.error('[test-db-teardown] DATABASE_URL_TEST não definida.');
    process.exit(1);
  }

  const { PrismaClient } = require('@prisma/client');
  const prisma = new PrismaClient({ datasources: { db: { url } } });

  try {
    const tabelas = await prisma.$queryRawUnsafe(
      `SELECT tablename FROM pg_tables
        WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`
    );

    if (tabelas.length === 0) {
      console.log('[test-db-teardown] nenhuma tabela para limpar.');
      return;
    }

    const lista = tabelas.map((t) => `"public"."${t.tablename}"`).join(', ');
    await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${lista} RESTART IDENTITY CASCADE`);
    console.log(`[test-db-teardown] ${tabelas.length} tabelas limpas.`);
  } finally {
    await prisma.$disconnect();
  }
}

module.exports = limpar;

if (require.main === module) {
  limpar().catch((err) => {
    console.error('[test-db-teardown] falhou:', err.message);
    process.exit(1);
  });
}
