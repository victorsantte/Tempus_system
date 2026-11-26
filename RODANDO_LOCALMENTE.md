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
