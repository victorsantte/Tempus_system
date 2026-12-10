# Rodando o Tempus localmente

Guia para subir o sistema completo (frontend + backend + banco de dados) na sua máquina, do zero.

## Stack

| Camada | Tecnologia | Porta local |
|---|---|---|
| Frontend | React 19 (Create React App) | `3001` |
| Backend | Node.js + Express 5 + Prisma | `3000` |
| Banco de dados | PostgreSQL 17 (container Docker) | `5434` |

## Pré-requisitos

- **Node.js** 18+ (testado com Node 24) e **npm** 10+
- **Docker** e **Docker Compose** (Docker Desktop ou equivalente) — usado apenas para o banco de dados
- Portas livres: `3000` (backend), `3001` (frontend), `5434` (Postgres)

> Por que só o banco em Docker? Backend (`nodemon`) e frontend (`react-scripts`) já têm hot-reload nativo rápido; rodá-los em container só adiciona overhead de bind-mount/rebuild sem ganho em desenvolvimento. O `Dockerfile` da raiz continua disponível para gerar uma imagem de produção do backend quando for necessário.

## Passo a passo (do zero)

```bash
# 1) Subir o banco de dados Postgres local (Docker)
docker compose up -d

# 2) Configurar e instalar o backend
cp Backend/.env.example Backend/.env   # ajuste se necessário (já vem pronto para uso local)
cd Backend && npm install && npx prisma migrate deploy && npm run seed && npm run dev
```

Em **outro terminal**, com o backend já rodando:

```bash
# 3) Configurar e instalar o frontend
cp Frontend/.env.example Frontend/.env
cd Frontend && npm install && npm start
```

Abra **http://localhost:3001** no navegador. Login de teste criado pelo seed:

- **Email:** `admin@tempus.com`
- **Senha:** `Admin@123`

## URLs e portas de cada serviço

- **Frontend (React):** http://localhost:3001
- **Backend (API):** http://localhost:3000/api — health check em http://localhost:3000/api/health
- **Banco de dados (Postgres, container `tempus_db`):** `localhost:5434`, usuário `tempus`, senha `tempus`, database `tempus`
  - String de conexão: `postgresql://tempus:tempus@localhost:5434/tempus?schema=public`
  - Não há um admin web do banco instalado por padrão. Para abrir uma UI local, rode:
    ```bash
    npx prisma studio --schema=Backend/prisma/schema.prisma
    ```
    (sobe em http://localhost:5555, lendo o `DATABASE_URL` do `Backend/.env`)

## Variáveis de ambiente

- `Backend/.env.example` → copiar para `Backend/.env`. Contém `DATABASE_URL`, `JWT_SECRET`, `PORT`, `FRONTEND_URL` e as variáveis opcionais de seed (`ADMIN_EMAIL`, `ADMIN_SENHA`, `ADMIN_NOME`).
- `Frontend/.env.example` → copiar para `Frontend/.env`. Contém `REACT_APP_API_URL` (apontando para o backend local) e `PORT` (3001, para não colidir com o backend).

Nenhuma chave de API externa é obrigatória para rodar localmente (a consulta de CNPJ via BrasilAPI é pública e não exige credencial).

## Frontend em Docker: perfil `dev` vs perfil `prod`

Há dois serviços de frontend no `docker-compose.yml`, em profiles separados. Eles usam **portas diferentes**, então podem rodar ao mesmo tempo.

| Perfil | Serviço | Como serve | Porta | Quando usar |
|---|---|---|---|---|
| `dev` | `frontend-dev` | `react-scripts start` (webpack-dev-server, em memória) | `3005` | Iteração rápida: o código é montado do host (`./Frontend:/app`) e o hot reload reflete cada alteração, sem rebuild de imagem |
| `prod` | `frontend` | build do CRA (`npm run build`) servido por Nginx | `3002` | Validação final antes de entregar: é o artefato minificado que vai para deploy (abra esta porta no navegador para conferir o build real) |

```bash
# Modo dev (hot reload) — http://localhost:3005
docker compose --profile dev up -d frontend-dev
docker compose --profile dev logs -f frontend-dev   # mostra "Compiling..." / "Compiled successfully!"

# Modo produção (build estático) — http://localhost:3002
docker compose --profile prod up -d --build frontend
```

Pontos que importam:

- **O `:3002` nunca reflete mudanças de código sem rebuild.** O Nginx serve arquivos já compilados na imagem; um refresh do navegador (mesmo com Ctrl+Shift+R) continua mostrando o build antigo. Depois de qualquer alteração de frontend que você queira conferir em `:3002`, rode `docker compose --profile prod up -d --build frontend`.
- **Use `:3005` enquanto desenvolve** e o `npm start` nativo (porta `3001`) quando preferir rodar fora do Docker. Os três podem coexistir: `3001` (nativo), `3002` (prod em container) e `3005` (dev em container).
- **`node_modules`:** o serviço dev monta `./Frontend` no container, mas esconde o `node_modules` do host com o volume nomeado `<projeto>_frontend_dev_node_modules`, inicializado a partir do que o `Frontend/Dockerfile.dev` instalou (`npm ci`). Se você mudar `Frontend/package.json`, reconstrua e recrie o volume:
  ```bash
  docker compose --profile dev up -d --build --renew-anon-volumes frontend-dev
  # ou, para recriar o volume nomeado do zero:
  docker compose --profile dev down          # para o serviço
  docker volume rm <projeto>_frontend_dev_node_modules
  docker compose --profile dev up -d --build frontend-dev
  ```
- **Variáveis de ambiente:** o serviço dev define `PORT=3005`, `HOST=0.0.0.0` e `REACT_APP_API_URL=http://localhost:3333` no próprio compose. O `Frontend/.env` (montado pelo bind) continua valendo para o resto, mas o `PORT=3001` dele **não** sobrescreve o `PORT` do container — o dotenv do CRA respeita o que já está no ambiente.
- **Watcher:** o container roda com `WATCHPACK_POLLING=true` e `CHOKIDAR_USEPOLLING=true`, porque eventos de arquivo do bind mount não são confiáveis no Docker Desktop. Isso troca um pouco de CPU por hot reload previsível.

## Como resetar o banco local

**Reset leve (recria apenas os dados, mantém o container):**

```bash
cd Backend
npx prisma migrate reset   # dropa, recria o schema e reaplica as migrations
npm run seed                # recria o usuário admin
```

**Reset total (apaga o volume Docker do Postgres):**

```bash
docker compose down -v   # remove o container e o volume de dados
docker compose up -d     # sobe um banco novo e vazio
cd Backend && npx prisma migrate deploy && npm run seed
```

## Comandos úteis

```bash
docker compose ps                 # status do banco
docker compose logs -f db         # logs do Postgres
docker compose down               # para o banco (mantém os dados)
cd Backend && npm run db:generate # regenerar o Prisma Client após mudar o schema
```

## Troubleshooting

- **Porta 5432 ocupada:** por isso o compose mapeia o Postgres para `5434` no host (container continua na `5432` interna). Se `5434` também estiver ocupada, troque o mapeamento em `docker-compose.yml` e ajuste `DATABASE_URL` no `.env` do backend.
- **Porta 3000/3001 ocupada:** ajuste `PORT` no `.env` correspondente (backend ou frontend).
- **Backend não conecta no banco:** confirme que o container está saudável com `docker compose ps` (deve aparecer `healthy`) antes de rodar `npx prisma migrate deploy`.

## Testes automatizados

**Backend (Jest + Supertest).** Smoke test sobe a app exportada por `Backend/server.js` em porta efêmera (`listen(0)`) — nunca usa a `3333` do backend de desenvolvimento.

```bash
cd Backend
npm test                # jest (global setup aplica migrations e limpa o banco de teste)
npm run test:coverage
npm run test:db:setup   # manual: prisma migrate deploy + TRUNCATE no banco de teste
npm run test:db:teardown
```

**Banco de teste (container descartável).** Porta `5435` confirmada livre no momento da criação (`docker ps` + `lsof -nP -iTCP -sTCP:LISTEN`); a `5434` continua sendo o banco de desenvolvimento e não é reutilizada. O container persiste entre sessões para evitar reaplicar migrations a cada run: só cai quando você mandar.

```bash
docker run --rm -d --name <projeto>_test_db \
  -e POSTGRES_USER=testuser -e POSTGRES_PASSWORD=testpass \
  -e POSTGRES_DB=<projeto>_test -p 5435:5432 postgres:17-alpine

docker rm -f <projeto>_test_db   # derrubar (o --rm já o remove)
```

`DATABASE_URL_TEST` fica no `Backend/.env` (não versionado); o `.env.example` só traz o formato, sem valor real.

**Frontend / E2E.** O runner do `react-scripts` (Jest 27) não foi alterado: novos `src/**/*.test.js` continuam sendo detectados. Playwright vive na raiz do projeto (cobre o sistema inteiro e não interfere no CRA), com `baseURL` em `http://localhost:3002` — o container Nginx de produção, que já precisa estar no ar.

```bash
npm run test:e2e        # playwright test
```

Nota de ambiente: o cache global de browsers não é gravável no sandbox, então o Chromium é instalado em `.playwright-browsers/` na raiz e o `playwright.config.js` aponta para lá quando a pasta existe (`PLAYWRIGHT_BROWSERS_PATH=$PWD/.playwright-browsers npx playwright install chromium-headless-shell`).
