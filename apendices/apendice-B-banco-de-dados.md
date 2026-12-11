# Apêndice B — Scripts de banco de dados

Schema Prisma e histórico de migrações do banco PostgreSQL do backend. Diferente do
Apêndice A, o schema vem integral (é a definição estrutural do modelo de dados) e o
conteúdo das migrações é reproduzido sempre que a alteração é estrutural.

## Schema Prisma

`Backend/prisma/schema.prisma` (102 linhas, íntegro)

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

model Usuario {
  id          Int      @id @default(autoincrement())
  nome        String   @db.VarChar(100)
  email       String   @unique @db.VarChar(150)
  senha       String   @db.VarChar(255)
  perfil      String   @default("contador") @db.VarChar(20)
  permissoes  Json?
  resetTokenVersao Int  @default(0) @map("reset_token_versao")
  createdAt   DateTime @default(now())

  simulacoes SimulacaoFiscal[]

  @@map("usuario")
}

model Cliente {
  id                  Int         @id @default(autoincrement())
  nome                String      @db.VarChar(150)
  cnpj                String      @unique @db.VarChar(18)
  nome_fantasia       String?     @db.VarChar(150)
  inscricao_estadual  String?     @db.VarChar(50)
  telefone            String?     @db.VarChar(20)
  email               String?     @db.VarChar(150)
  regime_tributario   String?     @db.VarChar(30)
  status              String      @default("ativo") @db.VarChar(20)
  createdAt           DateTime    @default(now())

  filiais    Filial[]
  obrigacoes Obrigacao[]
  simulacoes SimulacaoFiscal[]

  @@map("cliente")
}

model Filial {
  id                  Int         @id @default(autoincrement())
  id_cliente          Int
  cnpj                String?     @unique @db.VarChar(18)
  nome                String      @db.VarChar(150)
  apelido             String?     @db.VarChar(100)
  inscricao_estadual  String?     @db.VarChar(50)
  inscricao_municipal String?     @db.VarChar(50)
  cep                 String?     @db.VarChar(10)
  logradouro          String?     @db.VarChar(150)
  numero              String?     @db.VarChar(20)
  bairro              String?     @db.VarChar(100)
  cidade              String?     @db.VarChar(100)
  uf                  String?     @db.VarChar(2)
  nome_fantasia       String?     @db.VarChar(150)
  telefone            String?     @db.VarChar(20)
  email               String?     @db.VarChar(150)
  status              String      @default("ativo") @db.VarChar(20)
  createdAt           DateTime    @default(now())

  cliente    Cliente     @relation(fields: [id_cliente], references: [id])
  obrigacoes Obrigacao[]

  @@map("filial")
}

model Obrigacao {
  id         Int      @id @default(autoincrement())
  descricao  String   @db.VarChar(150)
  prazo      DateTime
  status     String   @default("pendente") @db.VarChar(20)
  id_cliente Int
  id_filial  Int?
  createdAt  DateTime @default(now())

  cliente    Cliente  @relation(fields: [id_cliente], references: [id])
  filial     Filial?  @relation(fields: [id_filial], references: [id])

  @@map("obrigacao")
}

model SimulacaoFiscal {
  id              Int      @id @default(autoincrement())
  id_cliente      Int
  id_usuario      Int
  regime          String   @db.VarChar(30)
  payload_entrada Json
  resultado       Json
  total_ibs       Decimal? @db.Decimal(15, 2)
  total_cbs       Decimal? @db.Decimal(15, 2)
  total_is        Decimal? @db.Decimal(15, 2)
  total_geral     Decimal? @db.Decimal(15, 2)
  created_at      DateTime @default(now())

  cliente Cliente @relation(fields: [id_cliente], references: [id], onDelete: Restrict)
  usuario Usuario @relation(fields: [id_usuario], references: [id], onDelete: Restrict)

  @@map("simulacao_fiscal")
}
```

## Migrações

Total: **4 migrações**, listadas em ordem cronológica (o prefixo numérico é o timestamp
de criação). Na raiz de `Backend/prisma/migrations/` existe também o arquivo
`migration_lock.toml`, que apenas registra o provider do banco (`postgresql`) e não é
uma migração.

1. `20260612174710_init` — criação inicial do schema (tabelas `usuario`, `cliente`, `filial`, `obrigacao`, índices únicos e chaves estrangeiras). Conteúdo copiado abaixo.
2. `20260612200000_add_new_fields` — expansão do schema: novas colunas em `usuario`, `cliente`, `filial` e `obrigacao`, ampliação de `cliente.cnpj` e índice único parcial em `filial.cnpj`. Conteúdo copiado abaixo.
3. `20261209150000_add_simulacao_fiscal` — nova tabela `simulacao_fiscal` com impacto de memória de cálculo e duas chaves estrangeiras. Conteúdo copiado abaixo.
4. `20261210150000_add_reset_token_versao` — nova coluna `usuario.reset_token_versao` (invalidação de tokens de reset de senha). É pequena (3 linhas), mas se enquadra no critério "nova coluna" e por isso o conteúdo também está abaixo — nenhuma migração deste projeto ficou de fora por ser considerada trivial.

### 1. `20260612174710_init`

`Backend/prisma/migrations/20260612174710_init/migration.sql`

```sql
-- CreateTable
CREATE TABLE "usuario" (
    "id" SERIAL NOT NULL,
    "nome" VARCHAR(100) NOT NULL,
    "email" VARCHAR(150) NOT NULL,
    "senha" VARCHAR(255) NOT NULL,
    "perfil" VARCHAR(20) NOT NULL,

    CONSTRAINT "usuario_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cliente" (
    "id" SERIAL NOT NULL,
    "nome" VARCHAR(150) NOT NULL,
    "cnpj" VARCHAR(14) NOT NULL,

    CONSTRAINT "cliente_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "filial" (
    "id_cliente" INTEGER NOT NULL,
    "id" SERIAL NOT NULL,
    "nome" VARCHAR(150) NOT NULL,

    CONSTRAINT "filial_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "obrigacao" (
    "id" SERIAL NOT NULL,
    "descricao" VARCHAR(150) NOT NULL,
    "prazo" TIMESTAMP(3) NOT NULL,
    "status" VARCHAR(20) NOT NULL DEFAULT 'pendente',
    "id_cliente" INTEGER NOT NULL,
    "id_filial" INTEGER,

    CONSTRAINT "obrigacao_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "usuario_email_key" ON "usuario"("email");

-- CreateIndex
CREATE UNIQUE INDEX "cliente_cnpj_key" ON "cliente"("cnpj");

-- AddForeignKey
ALTER TABLE "filial" ADD CONSTRAINT "filial_id_cliente_fkey" FOREIGN KEY ("id_cliente") REFERENCES "cliente"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "obrigacao" ADD CONSTRAINT "obrigacao_id_cliente_fkey" FOREIGN KEY ("id_cliente") REFERENCES "cliente"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "obrigacao" ADD CONSTRAINT "obrigacao_id_filial_fkey" FOREIGN KEY ("id_filial") REFERENCES "filial"("id") ON DELETE SET NULL ON UPDATE CASCADE;
```

### 2. `20260612200000_add_new_fields`

`Backend/prisma/migrations/20260612200000_add_new_fields/migration.sql`

```sql
-- AlterTable usuario: add permissoes and createdAt
ALTER TABLE "usuario" ADD COLUMN IF NOT EXISTS "permissoes" JSONB;
ALTER TABLE "usuario" ADD COLUMN IF NOT EXISTS "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- AlterTable cliente: add new fields
ALTER TABLE "cliente" ADD COLUMN IF NOT EXISTS "nome_fantasia" VARCHAR(150);
ALTER TABLE "cliente" ADD COLUMN IF NOT EXISTS "inscricao_estadual" VARCHAR(50);
ALTER TABLE "cliente" ADD COLUMN IF NOT EXISTS "telefone" VARCHAR(20);
ALTER TABLE "cliente" ADD COLUMN IF NOT EXISTS "email" VARCHAR(150);
ALTER TABLE "cliente" ADD COLUMN IF NOT EXISTS "regime_tributario" VARCHAR(30);
ALTER TABLE "cliente" ADD COLUMN IF NOT EXISTS "status" VARCHAR(20) NOT NULL DEFAULT 'ativo';
ALTER TABLE "cliente" ADD COLUMN IF NOT EXISTS "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- Change cnpj column in cliente to allow formatted (18 chars)
ALTER TABLE "cliente" ALTER COLUMN "cnpj" TYPE VARCHAR(18);

-- AlterTable filial: add new fields
ALTER TABLE "filial" ADD COLUMN IF NOT EXISTS "cnpj" VARCHAR(18);
ALTER TABLE "filial" ADD COLUMN IF NOT EXISTS "apelido" VARCHAR(100);
ALTER TABLE "filial" ADD COLUMN IF NOT EXISTS "inscricao_estadual" VARCHAR(50);
ALTER TABLE "filial" ADD COLUMN IF NOT EXISTS "inscricao_municipal" VARCHAR(50);
ALTER TABLE "filial" ADD COLUMN IF NOT EXISTS "cep" VARCHAR(10);
ALTER TABLE "filial" ADD COLUMN IF NOT EXISTS "logradouro" VARCHAR(150);
ALTER TABLE "filial" ADD COLUMN IF NOT EXISTS "numero" VARCHAR(20);
ALTER TABLE "filial" ADD COLUMN IF NOT EXISTS "bairro" VARCHAR(100);
ALTER TABLE "filial" ADD COLUMN IF NOT EXISTS "cidade" VARCHAR(100);
ALTER TABLE "filial" ADD COLUMN IF NOT EXISTS "uf" VARCHAR(2);
ALTER TABLE "filial" ADD COLUMN IF NOT EXISTS "nome_fantasia" VARCHAR(150);
ALTER TABLE "filial" ADD COLUMN IF NOT EXISTS "telefone" VARCHAR(20);
ALTER TABLE "filial" ADD COLUMN IF NOT EXISTS "email" VARCHAR(150);
ALTER TABLE "filial" ADD COLUMN IF NOT EXISTS "status" VARCHAR(20) NOT NULL DEFAULT 'ativo';
ALTER TABLE "filial" ADD COLUMN IF NOT EXISTS "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- CreateIndex for filial cnpj (only if no duplicates exist)
CREATE UNIQUE INDEX IF NOT EXISTS "filial_cnpj_key" ON "filial"("cnpj") WHERE "cnpj" IS NOT NULL;

-- AlterTable obrigacao: add createdAt
ALTER TABLE "obrigacao" ADD COLUMN IF NOT EXISTS "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
```

### 3. `20261209150000_add_simulacao_fiscal`

`Backend/prisma/migrations/20261209150000_add_simulacao_fiscal/migration.sql`

```sql
-- CreateTable
CREATE TABLE "simulacao_fiscal" (
    "id" SERIAL NOT NULL,
    "id_cliente" INTEGER NOT NULL,
    "id_usuario" INTEGER NOT NULL,
    "regime" VARCHAR(30) NOT NULL,
    "payload_entrada" JSONB NOT NULL,
    "resultado" JSONB NOT NULL,
    "total_ibs" DECIMAL(15,2),
    "total_cbs" DECIMAL(15,2),
    "total_is" DECIMAL(15,2),
    "total_geral" DECIMAL(15,2),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "simulacao_fiscal_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "simulacao_fiscal" ADD CONSTRAINT "simulacao_fiscal_id_cliente_fkey" FOREIGN KEY ("id_cliente") REFERENCES "cliente"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "simulacao_fiscal" ADD CONSTRAINT "simulacao_fiscal_id_usuario_fkey" FOREIGN KEY ("id_usuario") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
```

### 4. `20261210150000_add_reset_token_versao`

`Backend/prisma/migrations/20261210150000_add_reset_token_versao/migration.sql`

```sql
-- Versão do token de reset de senha: cada confirm-reset bem-sucedido incrementa
-- o valor, invalidando tokens emitidos antes (inclusive reutilização do mesmo).
ALTER TABLE "usuario" ADD COLUMN "reset_token_versao" INTEGER NOT NULL DEFAULT 0;
```
